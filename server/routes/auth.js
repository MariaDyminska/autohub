import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { db } from '../db/store.js';
import { asyncHandler, HttpError } from '../utils/http.js';
import { validateRegistration } from '../utils/validate.js';
import { publicUser, requireAuth, signToken } from '../middleware/auth.js';
import { consentFields, gaveConsent } from '../services/consent.js';

const router = Router();

// POST /api/auth/register — реєстрація нового користувача
router.post(
  '/register',
  asyncHandler(async (req, res) => {
    const data = validateRegistration(req.body);
    if (!gaveConsent(req.body)) {
      throw new HttpError(400, 'Потрібна згода на обробку персональних даних', { consent: 'Без згоди ми не можемо створити обліковий запис' });
    }
    if (db.users.findOne((u) => u.email === data.email)) {
      throw new HttpError(409, 'Користувач з такою поштою вже існує', { email: 'Пошта вже зареєстрована' });
    }
    const passwordHash = await bcrypt.hash(data.password, 10);
    const user = db.users.insert({ name: data.name, email: data.email, phone: data.phone, passwordHash, role: 'user', blocked: false, ...consentFields() });
    res.status(201).json({ token: signToken(user), user: publicUser(user) });
  }),
);

// POST /api/auth/login — вхід
router.post(
  '/login',
  asyncHandler(async (req, res) => {
    const email = String(req.body.email || '').trim().toLowerCase();
    const user = db.users.findOne((u) => u.email === email);
    const ok = user && (await bcrypt.compare(String(req.body.password || ''), user.passwordHash));
    if (!ok) throw new HttpError(401, 'Невірна пошта або пароль');
    if (user.blocked) throw new HttpError(403, 'Обліковий запис заблоковано адміністратором');
    res.json({ token: signToken(user), user: publicUser(user) });
  }),
);

// GET /api/auth/me — поточний користувач
router.get('/me', requireAuth, (req, res) => {
  res.json({ user: publicUser(req.user) });
});

// PUT /api/auth/me — оновлення профілю
router.put('/me', requireAuth, (req, res) => {
  const name = String(req.body.name || '').trim();
  const phone = String(req.body.phone || '').trim();
  if (name.length < 2) throw new HttpError(400, 'Перевірте дані', { name: "Вкажіть ім'я" });
  const user = db.users.update(req.user.id, { name, phone });
  res.json({ user: publicUser(user) });
});

// DELETE /api/auth/me — видалення акаунта (відкликання згоди на обробку персональних даних).
// Історію замовлень зберігаємо для бухгалтерського обліку, але знеособлюємо особисті дані.
router.delete('/me', requireAuth, (req, res) => {
  const user = req.user;
  if (user.role === 'admin') throw new HttpError(409, 'Акаунт менеджера видаляє лише адміністратор');
  if (db.orders.findOne((o) => o.userId === user.id && ['new', 'confirmed', 'paid'].includes(o.status))) {
    throw new HttpError(409, 'Є незавершені замовлення. Скасуйте їх або дочекайтеся видачі авто, а потім видаліть акаунт');
  }
  const now = new Date().toISOString();
  for (const t of db.testDrives.find((d) => d.userId === user.id && d.status === 'booked')) {
    db.testDrives.update(t.id, { status: 'cancelled', updatedAt: now });
  }
  db.users.update(user.id, {
    name: 'Видалений користувач',
    email: `deleted-${user.id}@autohub.invalid`,
    phone: '',
    passwordHash: '!',
    blocked: true,
    telegramChatId: null,
    telegramUsername: null,
    telegramLinkCode: null,
    telegramLinkExpires: null,
    consentAt: null,
    consentVersion: null,
    deletedAt: now,
  });
  res.status(204).end();
});

export default router;
