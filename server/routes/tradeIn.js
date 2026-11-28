import { Router } from 'express';
import { db } from '../db/store.js';
import { HttpError } from '../utils/http.js';
import { validateVehicle } from '../utils/validate.js';
import { optionalAuth, requireAuth } from '../middleware/auth.js';
import { estimateTradeIn } from '../services/catalog.js';

const router = Router();

// POST /api/trade-in — оцінка авто клієнта (для авторизованого зберігається в історію)
router.post('/', optionalAuth, (req, res) => {
  const input = validateVehicle(req.body);
  const { result, brand, model } = estimateTradeIn(input);
  const payload = { input, result, title: `${brand.name} ${model.name}`, bodyType: model.bodyType };
  if (req.user && req.body.save !== false) {
    return res.status(201).json(db.valuations.insert({ userId: req.user.id, ...payload }));
  }
  res.json({ id: null, createdAt: new Date().toISOString(), ...payload });
});

// GET /api/trade-in/my — історія оцінок клієнта
router.get('/my', requireAuth, (req, res) => {
  res.json(db.valuations.find((v) => v.userId === req.user.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
});

// DELETE /api/trade-in/:id
router.delete('/:id', requireAuth, (req, res) => {
  const item = db.valuations.getById(req.params.id);
  if (!item || item.userId !== req.user.id) throw new HttpError(404, 'Оцінку не знайдено');
  if (db.orders.findOne((o) => o.tradeIn?.valuationId === item.id && o.status !== 'cancelled')) {
    throw new HttpError(409, 'Оцінку використано в замовленні');
  }
  db.valuations.remove(item.id);
  res.status(204).end();
});

export default router;
