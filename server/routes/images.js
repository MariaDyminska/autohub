import { Router } from 'express';

/**
 * GET /api/img?u=<посилання на upload.wikimedia.org>
 * Фото з Wikimedia Commons браузер отримує через сервер AutoHub, а не напряму:
 * коли сторінка каталогу просить 20–30 фото одночасно, Wikimedia частину запитів
 * відхиляє (429), і замість фото з'являлася ілюстрація. Сервер завантажує фото
 * по кілька штук, повторює запит після відмови й тримає завантажені в пам'яті,
 * а браузер кешує їх на тиждень.
 * Дозволені лише адреси upload.wikimedia.org (сервер не завантажує довільні посилання).
 */
const router = Router();

const ALLOWED = /^https:\/\/upload\.wikimedia\.org\/wikipedia\/commons\/(thumb\/)?[0-9a-f]\/[0-9a-f]{2}\/[^?#\s]+$/;
const HEADERS = {
  'User-Agent': 'AutoHub/1.0 (https://github.com/MariaDyminska/autohub; student coursework; image cache)',
  Accept: 'image/webp,image/jpeg,image/png,image/*',
};
export const isAllowedImage = (url) => ALLOWED.test(String(url || ''));
const MAX_CACHE_BYTES = 64 * 1024 * 1024; // не більше 64 МБ фото в пам'яті
const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
const PARALLEL = 3;
const RETRY_DELAYS = [1000, 3000, 7000];

const cache = new Map(); // url → { body, type } (порядок Map = давність використання)
let cacheBytes = 0;
const pending = new Map(); // url → Promise (однакові запити не дублюються)
let active = 0;
const waiting = [];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// відмови Wikimedia пишемо в лог не частіше ніж раз на хвилину (видно в Logs на Render)
let lastLog = 0;
let failed = 0;
function logFailure(status) {
  failed += 1;
  if (Date.now() - lastLog < 60000) return;
  lastLog = Date.now();
  console.warn(`Фото з Wikimedia: відмова HTTP ${status} (за хвилину відмов: ${failed})`);
  failed = 0;
}

async function slot(fn) {
  if (active >= PARALLEL) await new Promise((r) => waiting.push(r));
  active += 1;
  try {
    return await fn();
  } finally {
    active -= 1;
    waiting.shift()?.();
  }
}

function remember(url, item) {
  cache.set(url, item);
  cacheBytes += item.body.length;
  for (const [key, old] of cache) {
    if (cacheBytes <= MAX_CACHE_BYTES) break;
    cache.delete(key);
    cacheBytes -= old.body.length;
  }
}

/** Завантажує фото з Wikimedia: по кілька одночасно, з повтором після 429/503. */
export async function loadImage(url, fetchImpl = globalThis.fetch) {
  const hit = cache.get(url);
  if (hit) {
    cache.delete(url); // переносимо в кінець — нещодавно використане
    cache.set(url, hit);
    return hit;
  }
  if (pending.has(url)) return pending.get(url);
  const job = slot(async () => {
    for (let attempt = 0; ; attempt += 1) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 20000);
      try {
        const res = await fetchImpl(url, { headers: HEADERS, signal: controller.signal });
        if (res.ok) {
          const type = res.headers.get('content-type') || 'image/jpeg';
          if (!type.startsWith('image/')) throw Object.assign(new Error('не зображення'), { status: 502 });
          const body = Buffer.from(await res.arrayBuffer());
          if (body.length > MAX_IMAGE_BYTES) throw Object.assign(new Error('завелике зображення'), { status: 502 });
          const item = { body, type };
          remember(url, item);
          return item;
        }
        logFailure(res.status);
        const retry = (res.status === 429 || res.status >= 500) && attempt < RETRY_DELAYS.length;
        if (!retry) throw Object.assign(new Error(`Wikimedia: HTTP ${res.status}`), { status: res.status === 404 ? 404 : 502 });
      } catch (err) {
        if (err.status || attempt >= RETRY_DELAYS.length) throw Object.assign(err, { status: err.status || 502 });
      } finally {
        clearTimeout(timer);
      }
      await sleep(RETRY_DELAYS[attempt]);
    }
  });
  pending.set(url, job);
  try {
    return await job;
  } finally {
    pending.delete(url);
  }
}

router.get('/', async (req, res) => {
  const url = String(req.query.u || '');
  if (!isAllowedImage(url)) return res.status(400).json({ message: 'Дозволені лише фото з upload.wikimedia.org' });
  try {
    const { body, type } = await loadImage(url);
    res.set({ 'Content-Type': type, 'Cache-Control': 'public, max-age=604800, immutable', 'X-Content-Type-Options': 'nosniff' });
    res.send(body);
  } catch (err) {
    res.set('Cache-Control', 'no-store');
    res.status(err.status || 502).json({ message: 'Фото тимчасово недоступне' });
  }
});

export default router;
