import crypto from 'node:crypto';
import { config } from '../config.js';

/**
 * Винагорода Єнота за всі наліпки — персональний промокод на подарунок до замовлення.
 * Код = «ENOT-» + перші 8 символів HMAC-SHA256(секрет, id користувача) у base32.
 * Сервер нічого не зберігає: перевірка — повторне обчислення HMAC для того самого користувача,
 * тож код не можна вигадати чи використати з чужого акаунта. Повторне використання
 * перевіряється за замовленнями (активне або виконане замовлення з цим кодом).
 */
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export const ENOT_GIFT = { id: 'gift-enot', name: 'Подарунок від Єнота: килимки салону та багажника', price: 0, value: 90 };

export function enotCode(userId) {
  const digest = crypto.createHmac('sha256', config.jwtSecret).update(`enot:${userId}`).digest();
  let code = '';
  for (let i = 0; i < 8; i += 1) code += ALPHABET[digest[i] % ALPHABET.length];
  return `ENOT-${code}`;
}

export function isValidEnotCode(code, userId) {
  const expected = enotCode(userId);
  const given = String(code || '').trim().toUpperCase();
  return given.length === expected.length && crypto.timingSafeEqual(Buffer.from(given), Buffer.from(expected));
}
