import { Router } from 'express';
import crypto from 'node:crypto';
import { db } from '../db/store.js';
import { HttpError } from '../utils/http.js';
import { validateCar } from '../utils/validate.js';
import { requireAdmin, publicUser } from '../middleware/auth.js';
import { enrichCar, getSettings } from '../services/catalog.js';
import { buildStats } from '../services/stats.js';
import { DEFAULT_SETTINGS } from '../services/defaultSettings.js';
import { enrichOrder, changeOrderStatus } from './orders.js';
import { enrichTestDrive } from './testDrives.js';
import { notify } from '../services/telegram.js';
import { resolveCarPhotos } from '../services/photos.js';

const router = Router();
router.use(requireAdmin);

// ---------- Статистика ----------
router.get('/stats', (_req, res) => {
  res.json(
    buildStats({
      users: db.users.all(),
      cars: db.cars.all(),
      orders: db.orders.all(),
      testDrives: db.testDrives.all(),
      brands: db.brands.all(),
    }),
  );
});

// ---------- Склад авто ----------
router.get('/cars', (req, res) => {
  const status = req.query.status;
  res.json(
    db.cars
      .find((c) => !status || c.status === status)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map(enrichCar),
  );
});

function assertVinFree(vin, exceptId) {
  if (db.cars.findOne((c) => c.vin === vin && c.id !== exceptId && c.status !== 'sold')) {
    throw new HttpError(409, 'Авто з таким VIN уже є на складі', { vin: 'VIN уже використано' });
  }
}

/**
 * Фото оголошення з форми менеджера: посилання по одному в рядку.
 * Для посилань, які вже були в галереї, зберігаються мініатюра й джерело.
 */
function photosFromForm(raw, current = []) {
  if (raw === undefined) return undefined;
  const lines = String(raw).split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const bad = lines.find((l) => !/^https?:\/\/\S+$/i.test(l));
  if (bad) throw new HttpError(400, 'Перевірте посилання на фото', { photoUrls: 'Кожен рядок має бути посиланням http(s)://…' });
  return lines.slice(0, 8).map((url) => current.find((p) => p.url === url) || { url, thumb: url, source: '' });
}

/** Підбір фото з Commons у фоні (якщо в оголошення немає власних фото). */
function autoPhotos(car) {
  if (!car.photos?.length) resolveCarPhotos({ only: [car.id] }).catch(() => {});
}

router.post('/cars', (req, res) => {
  const data = validateCar(req.body);
  assertVinFree(data.vin);
  const photos = photosFromForm(req.body.photoUrls) || [];
  const car = db.cars.insert({ ...data, photos, status: 'available', views: 0 });
  autoPhotos(car);
  res.status(201).json(enrichCar(car));
});

// POST /api/admin/cars/:id/photos/refresh — підібрати інші фото з Wikimedia Commons
router.post('/cars/:id/photos/refresh', async (req, res, next) => {
  try {
    const car = db.cars.getById(req.params.id);
    if (!car) throw new HttpError(404, 'Авто не знайдено');
    const found = await resolveCarPhotos({ only: [car.id], exclude: (car.photos || []).map((p) => p.url) });
    if (!found) throw new HttpError(404, 'Інших фото для цієї моделі не знайдено (або немає доступу до Wikimedia Commons)');
    res.json(enrichCar(db.cars.getById(car.id)));
  } catch (err) {
    next(err);
  }
});

router.put('/cars/:id', (req, res) => {
  const car = db.cars.getById(req.params.id);
  if (!car) throw new HttpError(404, 'Авто не знайдено');
  if (car.status === 'sold') throw new HttpError(409, 'Продане авто редагувати не можна');
  const data = validateCar(req.body);
  assertVinFree(data.vin, car.id);
  const photos = photosFromForm(req.body.photoUrls, car.photos);
  const updated = db.cars.update(car.id, photos === undefined ? data : { ...data, photos });
  autoPhotos(updated);
  res.json(enrichCar(updated));
});

router.delete('/cars/:id', (req, res) => {
  const car = db.cars.getById(req.params.id);
  if (!car) throw new HttpError(404, 'Авто не знайдено');
  if (db.orders.findOne((o) => o.carId === car.id)) throw new HttpError(409, 'На авто є замовлення — видалити не можна');
  // записи на тест-драйв видаляються разом з авто (у БД — ON DELETE CASCADE)
  for (const t of db.testDrives.find((x) => x.carId === car.id)) db.testDrives.remove(t.id);
  db.cars.remove(car.id);
  res.status(204).end();
});

// ---------- Замовлення ----------
router.get('/orders', (req, res) => {
  const status = req.query.status;
  res.json(
    db.orders
      .find((o) => !status || o.status === status)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map(enrichOrder),
  );
});

router.patch('/orders/:id/status', (req, res) => {
  const order = db.orders.getById(req.params.id);
  if (!order) throw new HttpError(404, 'Замовлення не знайдено');
  res.json(enrichOrder(changeOrderStatus(order, req.body.status, req.user.id, req.body.note)));
});

// ---------- Тест-драйви ----------
router.get('/test-drives', (req, res) => {
  const { date, status } = req.query;
  res.json(
    db.testDrives
      .find((t) => (!date || t.date === date) && (!status || t.status === status))
      .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`))
      .map(enrichTestDrive),
  );
});

router.patch('/test-drives/:id', (req, res) => {
  const t = db.testDrives.getById(req.params.id);
  if (!t) throw new HttpError(404, 'Запис не знайдено');
  if (t.status !== 'booked') throw new HttpError(409, 'Запис уже закрито');
  if (!['completed', 'cancelled', 'noshow'].includes(req.body.status)) throw new HttpError(400, 'Недопустимий статус');
  const updated = db.testDrives.update(t.id, { status: req.body.status });
  notify.testDriveStatus(updated, req.body.status);
  res.json(enrichTestDrive(updated));
});

// ---------- Кредитні програми ----------
function validateProgram(b) {
  const data = {
    bank: String(b.bank || '').trim(),
    name: String(b.name || '').trim(),
    rate: Number(b.rate),
    minDownPct: Number(b.minDownPct),
    maxTermMonths: Number(b.maxTermMonths),
    commissionPct: Number(b.commissionPct),
    minAmount: Number(b.minAmount),
    active: b.active !== false,
  };
  const errors = {};
  if (data.bank.length < 2) errors.bank = 'Вкажіть банк';
  if (!data.name) errors.name = 'Вкажіть назву програми';
  if (!(data.rate >= 0 && data.rate <= 60)) errors.rate = 'Ставка — від 0 до 60 %';
  if (!(data.minDownPct >= 0 && data.minDownPct < 100)) errors.minDownPct = 'Внесок — від 0 до 99 %';
  if (!(Number.isInteger(data.maxTermMonths) && data.maxTermMonths >= 6 && data.maxTermMonths <= 96)) errors.maxTermMonths = 'Строк — від 6 до 96 міс.';
  if (!(data.commissionPct >= 0 && data.commissionPct <= 10)) errors.commissionPct = 'Комісія — від 0 до 10 %';
  if (!(data.minAmount >= 0)) errors.minAmount = 'Некоректна мінімальна сума';
  if (Object.keys(errors).length) throw new HttpError(400, 'Перевірте дані програми', errors);
  return data;
}

router.get('/credit-programs', (_req, res) => res.json(db.creditPrograms.all()));
router.post('/credit-programs', (req, res) => res.status(201).json(db.creditPrograms.insert(validateProgram(req.body))));
router.put('/credit-programs/:id', (req, res) => {
  if (!db.creditPrograms.getById(req.params.id)) throw new HttpError(404, 'Програму не знайдено');
  res.json(db.creditPrograms.update(req.params.id, validateProgram(req.body)));
});

// ---------- Додаткове обладнання ----------
function validateAccessory(b) {
  const name = String(b.name || '').trim();
  const price = Number(b.price);
  const errors = {};
  if (name.length < 2) errors.name = 'Вкажіть назву';
  if (!(price > 0 && price <= 20000)) errors.price = 'Ціна — від 1 до 20 000 $';
  if (Object.keys(errors).length) throw new HttpError(400, 'Перевірте дані', errors);
  return { name, price: Math.round(price), category: String(b.category || 'Інше'), active: b.active !== false };
}

router.get('/accessories', (_req, res) => res.json(db.accessories.all()));
router.post('/accessories', (req, res) => res.status(201).json(db.accessories.insert(validateAccessory(req.body))));
router.put('/accessories/:id', (req, res) => {
  if (!db.accessories.getById(req.params.id)) throw new HttpError(404, 'Позицію не знайдено');
  res.json(db.accessories.update(req.params.id, validateAccessory(req.body)));
});

// ---------- Довідник марок і моделей ----------
function validateBrand(body) {
  const name = String(body.name || '').trim();
  const marketCoef = Number(body.marketCoef);
  const errors = {};
  if (name.length < 2) errors.name = 'Вкажіть назву марки';
  if (!Number.isFinite(marketCoef) || marketCoef < 0.5 || marketCoef > 1.5) errors.marketCoef = 'Коефіцієнт — від 0,5 до 1,5';
  if (Object.keys(errors).length) throw new HttpError(400, 'Перевірте дані марки', errors);
  return { name, country: String(body.country || '').trim(), marketCoef };
}

function validateModel(body) {
  const name = String(body.name || '').trim();
  const basePrice = Number(body.basePrice);
  const bodyTypes = ['sedan', 'hatchback', 'wagon', 'suv', 'coupe', 'minivan', 'pickup'];
  const errors = {};
  if (!name) errors.name = 'Вкажіть назву моделі';
  if (!Number.isFinite(basePrice) || basePrice < 3000 || basePrice > 500000) errors.basePrice = 'Ціна нового авто — від 3 000 до 500 000 $';
  if (!bodyTypes.includes(body.bodyType)) errors.bodyType = 'Оберіть тип кузова';
  const photoUrl = String(body.photoUrl || '').trim();
  if (photoUrl && !/^https?:\/\/\S+$/i.test(photoUrl)) errors.photoUrl = 'Посилання має починатися з http:// або https://';
  if (Object.keys(errors).length) throw new HttpError(400, 'Перевірте дані моделі', errors);
  return { name, basePrice: Math.round(basePrice), bodyType: body.bodyType, photoUrl };
}

router.post('/brands', (req, res) => {
  const data = validateBrand(req.body);
  if (db.brands.findOne((b) => b.name.toLowerCase() === data.name.toLowerCase())) throw new HttpError(409, 'Така марка вже існує');
  res.status(201).json(db.brands.insert({ ...data, models: [] }));
});

router.put('/brands/:id', (req, res) => {
  const brand = db.brands.getById(req.params.id);
  if (!brand) throw new HttpError(404, 'Марку не знайдено');
  res.json(db.brands.update(brand.id, validateBrand(req.body)));
});

router.delete('/brands/:id', (req, res) => {
  if (db.cars.findOne((c) => c.brandId === req.params.id)) throw new HttpError(409, 'Є авто цієї марки — видалити не можна');
  if (!db.brands.remove(req.params.id)) throw new HttpError(404, 'Марку не знайдено');
  res.status(204).end();
});

router.post('/brands/:id/models', (req, res) => {
  const brand = db.brands.getById(req.params.id);
  if (!brand) throw new HttpError(404, 'Марку не знайдено');
  const data = validateModel(req.body);
  const model = { id: crypto.randomUUID(), ...data, photoThumb: data.photoUrl, photoSource: '' };
  res.status(201).json(db.brands.update(brand.id, { models: [...brand.models, model] }));
});

router.put('/brands/:id/models/:modelId', (req, res) => {
  const brand = db.brands.getById(req.params.id);
  if (!brand) throw new HttpError(404, 'Марку не знайдено');
  const data = validateModel(req.body);
  const models = brand.models.map((m) => {
    if (m.id !== req.params.modelId) return m;
    // Нове посилання на фото задає менеджер: мініатюра — те саме зображення
    const photo = data.photoUrl === m.photoUrl ? {} : { photoThumb: data.photoUrl, photoSource: '' };
    return { ...m, ...data, ...photo };
  });
  res.json(db.brands.update(brand.id, { models }));
});

router.delete('/brands/:id/models/:modelId', (req, res) => {
  const brand = db.brands.getById(req.params.id);
  if (!brand) throw new HttpError(404, 'Марку не знайдено');
  if (db.cars.findOne((c) => c.modelId === req.params.modelId)) throw new HttpError(409, 'Є авто цієї моделі — видалити не можна');
  res.json(db.brands.update(brand.id, { models: brand.models.filter((m) => m.id !== req.params.modelId) }));
});

// ---------- Параметри системи ----------
router.get('/settings', (_req, res) => res.json(getSettings()));

router.put('/settings', (req, res) => {
  const current = getSettings();
  const next = { ...current };
  const numeric = ['wearA', 'wearB', 'minResidual', 'spread', 'analogWeight', 'minAnalogs', 'usdRate', 'optionsMax', 'correctionMin', 'correctionMax', 'analogYearRange', 'tradeInCoef', 'testDriveStartHour', 'testDriveEndHour', 'testDriveDaysAhead', 'testDriveMaxActive', 'reservationDays'];
  for (const key of numeric) {
    if (req.body[key] !== undefined) {
      const v = Number(req.body[key]);
      if (!Number.isFinite(v)) throw new HttpError(400, `Некоректне значення параметра ${key}`);
      next[key] = v;
    }
  }
  for (const group of ['conditionAdj', 'accidentAdj', 'ownersAdj', 'fuelAdj', 'transmissionAdj', 'optionsAdj']) {
    if (req.body[group] && typeof req.body[group] === 'object') {
      next[group] = { ...current[group] };
      for (const [k, v] of Object.entries(req.body[group])) {
        if (k in current[group] && Number.isFinite(Number(v))) next[group][k] = Number(v);
      }
    }
  }
  if (next.wearA < 0 || next.wearA > 0.5 || next.wearB < 0 || next.wearB > 0.05) throw new HttpError(400, 'Коефіцієнти A і B поза допустимими межами');
  if (next.analogWeight < 0 || next.analogWeight > 1) throw new HttpError(400, 'Вага аналогів — від 0 до 1');
  if (next.usdRate <= 0) throw new HttpError(400, 'Курс має бути додатним');
  if (next.tradeInCoef < 0.5 || next.tradeInCoef > 1) throw new HttpError(400, 'Коефіцієнт trade-in — від 0,5 до 1');
  if (next.testDriveStartHour < 6 || next.testDriveEndHour > 22 || next.testDriveStartHour >= next.testDriveEndHour) {
    throw new HttpError(400, 'Некоректні години роботи для тест-драйвів');
  }
  res.json(db.settings.set(next));
});

router.post('/settings/reset', (_req, res) => res.json(db.settings.set({ ...DEFAULT_SETTINGS })));

// ---------- Користувачі ----------
router.get('/users', (_req, res) => {
  const orders = db.orders.all();
  const drives = db.testDrives.all();
  res.json(
    db.users.all().map((u) => ({
      ...publicUser(u),
      ordersCount: orders.filter((o) => o.userId === u.id).length,
      testDrivesCount: drives.filter((t) => t.userId === u.id).length,
    })),
  );
});

router.patch('/users/:id', (req, res) => {
  const user = db.users.getById(req.params.id);
  if (!user) throw new HttpError(404, 'Користувача не знайдено');
  if (user.id === req.user.id) throw new HttpError(400, 'Не можна змінювати власну роль чи блокування');
  const patch = {};
  if (typeof req.body.blocked === 'boolean') patch.blocked = req.body.blocked;
  if (['user', 'admin'].includes(req.body.role)) patch.role = req.body.role;
  res.json(publicUser(db.users.update(user.id, patch)));
});

export default router;
