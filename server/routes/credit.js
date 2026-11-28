import { Router } from 'express';
import { db } from '../db/store.js';
import { HttpError } from '../utils/http.js';
import { compareCredits, calculateCredit, paymentSchedule } from '../services/credit.js';

const router = Router();

export function parseCreditParams(body) {
  const price = Number(body.price);
  const downPayment = Number(body.downPayment);
  const term = Number(body.term);
  const errors = {};
  if (!Number.isFinite(price) || price < 1000 || price > 1000000) errors.price = 'Вартість — від 1 000 до 1 000 000 $';
  if (!Number.isFinite(downPayment) || downPayment < 0 || downPayment >= price) errors.downPayment = 'Перший внесок має бути менший за вартість';
  if (!Number.isInteger(term) || term < 6 || term > 96) errors.term = 'Строк — від 6 до 96 місяців';
  if (Object.keys(errors).length) throw new HttpError(400, 'Перевірте параметри кредиту', errors);
  return { price, downPayment, term };
}

// GET /api/credit/programs — кредитні програми банків-партнерів
router.get('/programs', (_req, res) => {
  res.json(db.creditPrograms.find((p) => p.active));
});

// POST /api/credit/compare — порівняння програм для заданих умов
router.post('/compare', (req, res) => {
  const params = parseCreditParams(req.body);
  res.json({ params, offers: compareCredits(db.creditPrograms.all(), params) });
});

// POST /api/credit/schedule — графік платежів обраної програми
router.post('/schedule', (req, res) => {
  const params = parseCreditParams(req.body);
  const program = db.creditPrograms.getById(req.body.programId);
  if (!program) throw new HttpError(404, 'Програму не знайдено');
  const offer = calculateCredit(program, params);
  res.json({ offer, schedule: paymentSchedule(offer.principal, program.rate, params.term) });
});

export default router;
