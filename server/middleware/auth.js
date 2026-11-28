import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { db } from '../db/store.js';
import { HttpError } from '../utils/http.js';

export function signToken(user) {
  return jwt.sign({ sub: user.id, role: user.role }, config.jwtSecret, { expiresIn: config.jwtExpiresIn });
}

export function publicUser(user) {
  if (!user) return null;
  const { passwordHash, telegramChatId, telegramLinkCode, telegramLinkExpires, ...rest } = user;
  return { ...rest, telegramLinked: !!telegramChatId };
}

/** Зчитує JWT із заголовка Authorization. Не вимагає входу. */
export function optionalAuth(req, _res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (token) {
    try {
      const payload = jwt.verify(token, config.jwtSecret);
      const user = db.users.getById(payload.sub);
      if (user && !user.blocked) req.user = user;
    } catch {
      // недійсний токен ігноруємо — користувач вважається гостем
    }
  }
  next();
}

export function requireAuth(req, res, next) {
  optionalAuth(req, res, () => {
    if (!req.user) return next(new HttpError(401, 'Потрібно увійти в систему'));
    next();
  });
}

export function requireAdmin(req, res, next) {
  requireAuth(req, res, (err) => {
    if (err) return next(err);
    if (req.user.role !== 'admin') return next(new HttpError(403, 'Доступ лише для адміністратора'));
    next();
  });
}
