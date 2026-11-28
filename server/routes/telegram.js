import { Router } from 'express';
import { db } from '../db/store.js';
import { requireAuth } from '../middleware/auth.js';
import { HttpError } from '../utils/http.js';
import { createLinkCode, getBot } from '../services/telegram.js';

const router = Router();

// GET /api/telegram/status — чи працює бот і його ім'я
router.get('/status', (_req, res) => {
  const bot = getBot();
  res.json({ enabled: !!bot?.username, botUsername: bot?.username || null });
});

// POST /api/telegram/link — одноразове посилання для прив'язки акаунта (діє 15 хв)
router.post('/link', requireAuth, (req, res) => {
  const bot = getBot();
  if (!bot?.username) throw new HttpError(503, 'Telegram-бот не налаштовано на сервері');
  const code = createLinkCode(req.user.id);
  res.json({ url: `https://t.me/${bot.username}?start=${code}`, botUsername: bot.username });
});

// DELETE /api/telegram/link — відключити сповіщення
router.delete('/link', requireAuth, (req, res) => {
  db.users.update(req.user.id, { telegramChatId: null, telegramUsername: null, telegramLinkCode: null, telegramLinkExpires: null });
  res.status(204).end();
});

export default router;
