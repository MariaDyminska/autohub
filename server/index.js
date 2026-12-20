import express from 'express';
import cors from 'cors';
import fs from 'node:fs';
import path from 'node:path';
import { config } from './config.js';
import { db } from './db/store.js';
import { seedDatabase } from './db/seed.js';
import authRoutes from './routes/auth.js';
import brandRoutes from './routes/brands.js';
import carRoutes from './routes/cars.js';
import testDriveRoutes from './routes/testDrives.js';
import creditRoutes from './routes/credit.js';
import tradeInRoutes from './routes/tradeIn.js';
import orderRoutes from './routes/orders.js';
import adminRoutes from './routes/admin.js';
import telegramRoutes from './routes/telegram.js';
import imageRoutes from './routes/images.js';
import { TelegramBot, setBot, startReminders } from './services/telegram.js';
import { HttpError } from './utils/http.js';
import { startPhotoLoader, missingPhotos } from './services/photos.js';
import { fixVins } from './db/fixVins.js';
import { fileURLToPath } from 'node:url';

export function createApp() {
  const app = express();
  app.use(cors());
  app.use(express.json({ limit: '1mb' }));

  // REST API
  // photosLeft — скільки оголошень ще чекають на підбір фото (видно хід оновлення після деплою)
  app.get('/api/health', (_req, res) => res.json({ status: 'ok', storage: db.kind, photosLeft: missingPhotos().cars, time: new Date().toISOString() }));
  app.use('/api/auth', authRoutes);
  app.use('/api/brands', brandRoutes);
  app.use('/api/cars', carRoutes);
  app.use('/api/test-drives', testDriveRoutes);
  app.use('/api/credit', creditRoutes);
  app.use('/api/trade-in', tradeInRoutes);
  app.use('/api/orders', orderRoutes);
  app.use('/api/admin', adminRoutes);
  app.use('/api/telegram', telegramRoutes);
  app.use('/api/img', imageRoutes);
  app.use('/api', (_req, _res, next) => next(new HttpError(404, 'Маршрут API не знайдено')));

  // Зібраний фронтенд (React SPA)
  if (fs.existsSync(config.distDir)) {
    app.use(express.static(config.distDir));
    app.get('*', (_req, res) => res.sendFile(path.join(config.distDir, 'index.html')));
  }

  // Загальний обробник помилок
  app.use((err, _req, res, _next) => {
    const status = err.status || 500;
    if (status === 500) console.error(err);
    res.status(status).json({
      message: status === 500 ? 'Внутрішня помилка сервера' : err.message,
      errors: err.details || undefined,
    });
  });
  return app;
}

const isMain = !!process.argv[1] && path.resolve(process.argv[1]).toLowerCase() === fileURLToPath(import.meta.url).toLowerCase();
if (isMain) {
  await db.init();
  console.log(`Сховище даних: ${db.label}`);
  if (db.isEmpty()) {
    seedDatabase();
    await db.flush();
    console.log('Створено демонстраційні дані');
  }
  // одноразове оновлення: VIN демо-авто з попередніх версій отримують код року й контрольну цифру (ISO 3779)
  if (!db.settings.get().vinChecksumFixed) {
    const fixed = fixVins();
    db.settings.set({ ...db.settings.get(), vinChecksumFixed: true });
    await db.flush();
    if (fixed) console.log(`VIN оновлено за ISO 3779: ${fixed}`);
  }
  startPhotoLoader();
  if (config.telegramToken) {
    const bot = new TelegramBot({ token: config.telegramToken, siteUrl: config.siteUrl });
    bot
      .start()
      .then(() => {
        setBot(bot);
        startReminders();
      })
      .catch((err) => console.warn('Telegram-бот не запустився:', err.message, '— перевірте TELEGRAM_BOT_TOKEN'));
  }
  createApp().listen(config.port, () => {
    console.log(`AutoHub запущено: http://localhost:${config.port}`);
    if (!fs.existsSync(config.distDir)) console.log('Фронтенд ще не зібрано: виконайте npm run build або npm run dev');
  });
}
