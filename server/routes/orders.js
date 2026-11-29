import { Router } from 'express';
import { db } from '../db/store.js';
import { HttpError } from '../utils/http.js';
import { requireAuth } from '../middleware/auth.js';
import { notify } from '../services/telegram.js';
import { enrichCar, getSettings } from '../services/catalog.js';
import { calculateCredit } from '../services/credit.js';
import { CAR_STATUS_FOR_ORDER, canTransition, nextOrderNumber, orderTotals } from '../services/orders.js';
import { round } from '../services/valuation.js';
import { ENOT_GIFT, enotCode, isValidEnotCode } from '../services/rewards.js';
import { consentFields, gaveConsent } from '../services/consent.js';

const router = Router();
const ACTIVE = ['new', 'confirmed', 'paid'];

export function enrichOrder(order) {
  const car = db.cars.getById(order.carId);
  const user = db.users.getById(order.userId);
  return {
    ...order,
    car: car ? enrichCar(car) : null,
    client: user ? { id: user.id, name: user.name, email: user.email, phone: user.phone } : null,
  };
}

/**
 * Зміна статусу замовлення з перевіркою переходу та синхронізацією статусу авто.
 * При підтвердженні одного замовлення інші нові замовлення на це авто скасовуються.
 */
export function changeOrderStatus(order, status, userId, note) {
  if (!canTransition(order.status, status)) throw new HttpError(409, 'Такий перехід статусу неможливий');
  const car = db.cars.getById(order.carId);
  if (status === 'confirmed' && car.status !== 'available') throw new HttpError(409, 'Авто вже зарезервоване іншим замовленням');

  const now = new Date();
  const patch = { status, history: [...order.history, { status, at: now.toISOString(), by: userId, note: note || null }] };
  if (status === 'confirmed') {
    patch.reservedUntil = new Date(now.getTime() + getSettings().reservationDays * 86400000).toISOString();
  }
  if (status === 'completed') patch.completedAt = now.toISOString();
  const updated = db.orders.update(order.id, patch);
  notify.orderStatus(updated, status, note);

  const carStatus = CAR_STATUS_FOR_ORDER[status];
  if (carStatus && !(status === 'cancelled' && order.status === 'new')) db.cars.update(car.id, { status: carStatus });
  if (status === 'completed') db.cars.update(car.id, { soldAt: now.toISOString(), soldTo: order.userId });
  if (status === 'confirmed') {
    for (const other of db.orders.find((o) => o.carId === car.id && o.id !== order.id && o.status === 'new')) {
      changeOrderStatus(other, 'cancelled', userId, 'Авто зарезервовано за іншим замовленням');
    }
  }
  return updated;
}

/** Будує замовлення з даних форми: обладнання, trade-in, спосіб оплати, кредит. */
export function buildOrder(body, user) {
  const car = db.cars.getById(body.carId);
  if (!car || car.status !== 'available') throw new HttpError(404, 'Авто недоступне для замовлення');
  if (db.orders.findOne((o) => o.carId === car.id && o.userId === user.id && ACTIVE.includes(o.status))) {
    throw new HttpError(409, 'Ви вже оформили замовлення на це авто');
  }

  const ids = Array.isArray(body.accessoryIds) ? body.accessoryIds : [];
  const accessories = db.accessories.find((a) => ids.includes(a.id) && a.active).map(({ id, name, price }) => ({ id, name, price }));

  // промокод Єнота: подарунок за всі наліпки, один раз на користувача
  let promoCode = null;
  if (body.promoCode) {
    if (!isValidEnotCode(body.promoCode, user.id)) throw new HttpError(400, 'Промокод недійсний', { promoCode: 'Такого промокоду немає або він належить іншому користувачу' });
    if (db.orders.findOne((o) => o.userId === user.id && o.promoCode && o.status !== 'cancelled')) {
      throw new HttpError(409, 'Подарунок Єнота вже використано', { promoCode: 'Цей промокод уже застосовано в іншому замовленні' });
    }
    promoCode = enotCode(user.id);
    accessories.push({ id: ENOT_GIFT.id, name: ENOT_GIFT.name, price: ENOT_GIFT.price });
  }

  let tradeIn = null;
  if (body.tradeInId) {
    const v = db.valuations.getById(body.tradeInId);
    if (!v || v.userId !== user.id) throw new HttpError(400, 'Оцінку trade-in не знайдено');
    if (db.orders.findOne((o) => o.tradeIn?.valuationId === v.id && ACTIVE.includes(o.status))) {
      throw new HttpError(409, 'Це авто вже використано для trade-in в іншому замовленні');
    }
    tradeIn = { valuationId: v.id, title: `${v.title} ${v.input.year}`, value: v.result.offer };
  }

  const totals = orderTotals({ carPrice: car.price, accessories, tradeInValue: tradeIn?.value || 0 });
  const payment = body.payment === 'credit' ? 'credit' : 'cash';
  let credit = null;
  if (payment === 'credit') {
    const program = db.creditPrograms.getById(body.credit?.programId);
    if (!program || !program.active) throw new HttpError(400, 'Оберіть кредитну програму', { programId: 'Оберіть програму' });
    const downPayment = Number(body.credit.downPayment) || 0;
    const term = Number(body.credit.term);
    if (downPayment < 0 || downPayment >= totals.toPay) throw new HttpError(400, 'Некоректний перший внесок', { downPayment: 'Внесок має бути менший за суму до сплати' });
    const offer = calculateCredit(program, { price: totals.toPay, downPayment, term });
    if (!offer.eligible) throw new HttpError(400, `Умови не підходять програмі: ${offer.reasons.join(', ')}`);
    credit = offer;
  }

  return {
    carId: car.id,
    userId: user.id,
    accessories,
    tradeIn,
    payment,
    credit,
    ...totals,
    toPayUah: round(totals.toPay * getSettings().usdRate),
    comment: String(body.comment || '').trim().slice(0, 500),
    ...(promoCode ? { promoCode } : {}),
  };
}

// POST /api/orders/preview — розрахунок замовлення без збереження
router.post('/preview', requireAuth, (req, res) => {
  res.json(buildOrder(req.body, req.user));
});

// POST /api/orders — оформлення замовлення
router.post('/', requireAuth, (req, res) => {
  // акаунти, створені до появи згоди, підтверджують її під час першого замовлення
  if (!req.user.consentAt) {
    if (!gaveConsent(req.body)) throw new HttpError(400, 'Потрібна згода на обробку персональних даних', { consent: 'Підтвердіть згоду, щоб оформити замовлення' });
    db.users.update(req.user.id, consentFields());
  }
  const data = buildOrder(req.body, req.user);
  const now = new Date().toISOString();
  const order = db.orders.insert({
    ...data,
    number: nextOrderNumber(db.orders.all()),
    status: 'new',
    history: [{ status: 'new', at: now, by: req.user.id }],
  });
  notify.orderCreated(order);
  res.status(201).json(enrichOrder(order));
});

// GET /api/orders/reward — персональний промокод Єнота (відкривається на сторінці наліпок)
router.get('/reward', requireAuth, (req, res) => {
  const used = Boolean(db.orders.findOne((o) => o.userId === req.user.id && o.promoCode && o.status !== 'cancelled'));
  res.json({ code: enotCode(req.user.id), gift: ENOT_GIFT, used });
});

// GET /api/orders/my — замовлення клієнта
router.get('/my', requireAuth, (req, res) => {
  res.json(db.orders.find((o) => o.userId === req.user.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map(enrichOrder));
});

// GET /api/orders/:id — деталі (клієнт або менеджер)
router.get('/:id', requireAuth, (req, res) => {
  const o = db.orders.getById(req.params.id);
  if (!o || (o.userId !== req.user.id && req.user.role !== 'admin')) throw new HttpError(404, 'Замовлення не знайдено');
  res.json(enrichOrder(o));
});

// PATCH /api/orders/:id/cancel — клієнт скасовує замовлення до оплати
router.patch('/:id/cancel', requireAuth, (req, res) => {
  const o = db.orders.getById(req.params.id);
  if (!o || o.userId !== req.user.id) throw new HttpError(404, 'Замовлення не знайдено');
  if (!['new', 'confirmed'].includes(o.status)) throw new HttpError(409, 'Оплачене замовлення скасовує лише менеджер');
  const updated = changeOrderStatus(o, 'cancelled', req.user.id, 'Скасовано клієнтом');
  notify.orderCancelledByClient(updated);
  res.json(enrichOrder(updated));
});

export default router;
