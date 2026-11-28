import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Робочі години салону рахуються за київським часом
process.env.TZ = process.env.TZ || 'Europe/Kyiv';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/**
 * Змінні середовища з файлу .env у корені проєкту (якщо він є).
 * Наприклад: DATABASE_URL=postgresql://... — підключення до хмарної БД.
 * Значення, задані в самій системі (наприклад, на Render), мають пріоритет.
 */
function loadEnvFile(file) {
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (!m || line.trim().startsWith('#')) continue;
    const value = m[2].replace(/^(['"])(.*)\1$/, '$2');
    if (process.env[m[1]] === undefined) process.env[m[1]] = value;
  }
}
loadEnvFile(path.join(__dirname, '..', '.env'));

export const config = {
  port: Number(process.env.PORT) || 3001,
  jwtSecret: process.env.JWT_SECRET || 'autohub-dev-secret-change-me',
  jwtExpiresIn: '7d',
  databaseUrl: process.env.DATABASE_URL || '',
  // локальне сховище без DATABASE_URL: sqlite (за замовчуванням) або json
  storage: process.env.STORAGE || 'sqlite',
  telegramToken: process.env.TELEGRAM_BOT_TOKEN || '',
  // публічна адреса сайту для кнопок у Telegram (на Render задається автоматично)
  siteUrl: process.env.SITE_URL || process.env.RENDER_EXTERNAL_URL || '',
  dataDir: process.env.DATA_DIR || path.join(__dirname, 'data'),
  distDir: path.join(__dirname, '..', 'dist'),
};
