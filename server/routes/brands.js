import { Router } from 'express';
import { db } from '../db/store.js';
import { getSettings } from '../services/catalog.js';
import { OPTION_LABELS } from '../services/defaultSettings.js';

const router = Router();

// GET /api/brands — довідник марок і моделей
router.get('/', (_req, res) => {
  res.json([...db.brands.all()].sort((a, b) => a.name.localeCompare(b.name)));
});

// GET /api/brands/meta — довідкові дані для форм
router.get('/meta', (_req, res) => {
  const s = getSettings();
  res.json({
    options: OPTION_LABELS,
    usdRate: s.usdRate,
    tradeInCoef: s.tradeInCoef,
    accessories: db.accessories.find((a) => a.active),
  });
});

export default router;
