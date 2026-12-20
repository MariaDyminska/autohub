import { db } from '../db/store.js';
import { evaluateVehicle } from './valuation.js';
import { getSettings } from './catalog.js';
import { normalizeVin, withCheckDigit } from './vin.js';

/**
 * Фото моделей авто.
 * Для кожної моделі в довіднику зберігається назва статті Вікіпедії (поле wiki).
 * Під час запуску сервер один раз запитує головне зображення статті через
 * Wikipedia REST API і зберігає посилання на нього в БД (photoUrl, photoThumb).
 * Фото розміщені на Wikimedia Commons під вільними ліцензіями (CC BY-SA тощо).
 * Менеджер може замінити фото моделі на власне в панелі «Марки та моделі».
 * Якщо фото немає (немає інтернету), клієнт показує векторну ілюстрацію.
 */

const API = 'https://en.wikipedia.org/api/rest_v1/page/summary/';
// Wikimedia вимагає User-Agent з назвою застосунку і контактом
const HEADERS = {
  // за правилами Wikimedia (User-Agent policy) — назва застосунку й контакт; без нього запити з хмарних серверів відхиляються
  'User-Agent': 'AutoHub/1.0 (https://github.com/MariaDyminska/autohub; student coursework)',
  'Api-User-Agent': 'AutoHub/1.0 (https://github.com/MariaDyminska/autohub; student coursework)',
  Accept: 'application/json',
};

/** Назви статей, які не збігаються з «Марка_Модель». */
const WIKI_OVERRIDES = {
  'Mazda Mazda 3': 'Mazda3',
  'Mazda 3': 'Mazda3',
  'Mazda Mazda 6': 'Mazda6',
  'Mazda 6': 'Mazda6',
  'Renault Logan': 'Dacia_Logan',
  'Renault Duster': 'Dacia_Duster',
  'Renault Megane': 'Renault_Mégane',
};

/** Стаття Вікіпедії для моделі: поле wiki або «Марка_Модель» (працює і для старих даних). */
export function wikiTitle(brandName, model) {
  if (model?.wiki) return model.wiki;
  if (!brandName || !model?.name) return '';
  const key = `${brandName} ${model.name}`;
  const title = WIKI_OVERRIDES[key] || WIKI_OVERRIDES[model.name] || key;
  return title.replace(/\s+/g, '_');
}

/** Посилання на зменшену копію зображення потрібної ширини (стандартні розміри Wikimedia). */
export function thumbUrl(summary, width) {
  const original = summary.originalimage;
  const thumb = summary.thumbnail;
  if (!original?.source) return thumb?.source || '';
  if (!thumb?.source || original.width <= width) return original.source;
  return thumb.source.replace(/\/\d+px-([^/]+)$/, `/${width}px-$1`);
}

/** Перетворює відповідь Wikipedia REST API на поля фото моделі. */
export function photoFromSummary(summary) {
  if (!summary?.originalimage?.source && !summary?.thumbnail?.source) return null;
  return {
    photoUrl: thumbUrl(summary, 960),
    photoThumb: thumbUrl(summary, 500),
    photoSource: summary.content_urls?.desktop?.page || '',
  };
}

// ---------------------------------------------------------------- ввічливі запити до Wikimedia
// Wikimedia відповідає 429 (Too Many Requests), якщо запитів забагато.
// Тому запити йдуть по одному з паузою, а після 429/503 — повтор із очікуванням (Retry-After).
const GAP_MS = 1500;
const RETRIES = 4;
let queue = Promise.resolve();
let lastAt = 0;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** fetch з чергою, паузою між запитами та повтором після 429. Для тестових fetch паузи немає. */
export async function politeFetch(url, options, fetchImpl = globalThis.fetch) {
  const real = fetchImpl === globalThis.fetch;
  const run = async () => {
    for (let attempt = 0; ; attempt += 1) {
      if (real) {
        const wait = lastAt + GAP_MS - Date.now();
        if (wait > 0) await sleep(wait);
        lastAt = Date.now();
      }
      const res = await fetchImpl(url, options);
      if ((res.status !== 429 && res.status !== 503) || attempt >= RETRIES) return res;
      const retryAfter = Number(res.headers?.get?.('retry-after')) || 0;
      if (real) await sleep(Math.max(retryAfter * 1000, 5000 * 2 ** attempt));
    }
  };
  const result = queue.then(run, run);
  queue = result.catch(() => {});
  return result;
}

async function fetchSummary(title, fetchImpl) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 120000);
  try {
    const res = await politeFetch(API + encodeURIComponent(title), { headers: HEADERS, signal: controller.signal }, fetchImpl);
    if (!res.ok) throw new Error(`HTTP ${res.status} для «${title}»`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Знаходить фото для моделей, у яких його ще немає.
 * Якщо перший запит не вдався через мережу — решту не робимо (немає інтернету).
 */
export async function resolveModelPhotos({ fetchImpl = globalThis.fetch } = {}) {
  let found = 0;
  let failed = 0;
  let firstError = '';
  for (const brand of db.brands.all()) {
    let changed = false;
    const models = [];
    for (const model of brand.models) {
      const title = wikiTitle(brand.name, model);
      if (model.photoUrl || !title) {
        models.push(model);
        continue;
      }
      let photo = null;
      try {
        photo = photoFromSummary(await fetchSummary(title, fetchImpl));
      } catch (err) {
        failed += 1;
        firstError ||= err.name === 'AbortError' ? 'немає відповіді за 8 с' : err.cause?.code || err.message;
        // Мережа недоступна взагалі — решту моделей не перебираємо
        if (failed >= 3 && found === 0) break;
      }
      if (photo) {
        models.push({ ...model, wiki: title, ...photo });
        changed = true;
        found += 1;
      } else {
        models.push(model);
      }
    }
    if (changed) db.brands.update(brand.id, { models: [...models, ...brand.models.slice(models.length)] });
    if (failed >= 3 && found === 0) break;
  }
  if (found) console.log(`Фото моделей завантажено з Вікіпедії: ${found}`);
  if (failed) console.warn(`Фото не отримано для ${failed} моделей (${firstError}). У браузері фото завантажаться напряму з Вікіпедії.`);
  return found;
}

// ---------------------------------------------------------------- фото кожного оголошення

const COMMONS_API = 'https://commons.wikimedia.org/w/api.php';
const GALLERY_SIZE = 4;

/** Колір авто (українською) → англійське слово для пошуку й оцінювання назви файлу. */
export const COLOR_EN = {
  Білий: 'white', Чорний: 'black', Сірий: 'grey', Сріблястий: 'silver', Синій: 'blue', Блакитний: 'blue',
  Червоний: 'red', Зелений: 'green', Бежевий: 'beige', Коричневий: 'brown', Жовтий: 'yellow',
  Помаранчевий: 'orange', Фіолетовий: 'purple', Бордовий: 'red',
};

/** Пошукова назва моделі на Commons (де назва моделі не містить марку або пишеться разом). */
const SEARCH_NAME = { 'Mazda 3': 'Mazda3', 'Mazda 6': 'Mazda6' };

// Слова в назві файлу, що вказують на непридатне фото (салон, деталь, макет, аварія тощо)
const BAD_WORDS = ['interior', 'cockpit', 'dashboard', 'engine', 'motor', 'badge', 'logo', 'emblem', 'wheel', 'rim', 'seat',
  'trunk', 'boot', 'steering', 'detail', 'lamp', 'light', 'grille', 'crash', 'accident', 'wreck', 'damaged', 'police',
  'polizei', 'taxi', 'rally', 'race', 'racing', 'concept', 'prototype', 'toy', 'model car', 'lego', 'diecast', 'drawing',
  'sketch', 'innen', 'heck', 'tacho', 'motorraum', 'kofferraum', 'armaturenbrett', 'ambulance', 'fire', 'convoy', 'parade'];
// цілі слова: «toy» не має збігатися з «Toyota», «rim» — з «Primera»
const BAD_RE = new RegExp(`(^|[^a-z])(${BAD_WORDS.map((w) => w.trim()).join('|')})([^a-z]|$)`);

// Слова кольору в назвах файлів Commons (англійська, німецька, французька, італійська, польська)
const PHOTO_COLORS = [
  ['Білий', ['white', 'weiß', 'weiss', 'blanc', 'blanche', 'bianco', 'bianca', 'biały', 'biala']],
  ['Чорний', ['black', 'schwarz', 'noir', 'noire', 'nero', 'nera', 'czarny']],
  ['Сріблястий', ['silver', 'silber', 'argent', 'argento', 'srebrny']],
  ['Сірий', ['grey', 'gray', 'grau', 'gris', 'grigio', 'szary', 'graphite', 'anthracite', 'gunmetal']],
  ['Синій', ['blue', 'blau', 'bleu', 'blu', 'niebieski', 'navy']],
  ['Червоний', ['red', 'rot', 'rouge', 'rosso', 'rossa', 'czerwony', 'maroon', 'burgundy']],
  ['Зелений', ['green', 'grün', 'gruen', 'vert', 'verte', 'verde', 'zielony']],
  ['Бежевий', ['beige', 'champagne']],
  ['Коричневий', ['brown', 'braun', 'marron', 'bronze']],
  ['Жовтий', ['yellow', 'gelb', 'jaune', 'giallo', 'żółty']],
  ['Помаранчевий', ['orange']],
];
const L = 'a-zà-ÿßąćęłńóśźż';
const wordRe = (words) => new RegExp(`(^|[^${L}])(${words.join('|')})([^${L}]|$)`);
const COLOR_RES = PHOTO_COLORS.map(([ua, words]) => [ua, wordRe(words)]);

/** Колір авто на фото за назвою файлу; null — не вказано або кілька кольорів (двоколірне, кілька авто). */
export function photoColor(title) {
  const t = String(title).toLowerCase().replace(/[_]/g, ' ');
  const found = COLOR_RES.filter(([, re]) => re.test(t)).map(([ua]) => ua);
  return found.length === 1 ? found[0] : null;
}

/** Рік випуску авто з назви файлу (без дат зйомки на зразок 2019-03-12); null — не вказано. */
export function photoYear(title) {
  const t = String(title).replace(/[_]/g, ' ');
  const withoutDates = t.replace(/(19|20)\d\d[-.](0[1-9]|1[0-2])([-.]\d\d)?/g, ' ');
  const years = (withoutDates.match(/(^|[^0-9])(19[89]\d|20[0-3]\d)(?=[^0-9]|$)/g) || []).map((m) => Number(m.replace(/[^0-9]/g, '')));
  return years.length ? years[0] : null;
}

// Кузов за назвою файлу
const BODY_RES = [
  ['wagon', wordRe(['estate', 'wagon', 'kombi', 'combi', 'variant', 'touring', 'tourer', 'sportswagon', 'sports tourer', 'avant', 'break', 'turnier', 'sw', 'st', 'shooting brake', 'sportbrake'])],
  ['coupe', wordRe(['coupé', 'coupe', 'gran coupé', 'gran coupe'])],
  ['convertible', wordRe(['cabrio', 'cabriolet', 'convertible', 'roadster', 'spider', 'spyder'])],
  ['sedan', wordRe(['sedan', 'saloon', 'limousine', 'notchback', 'stufenheck'])],
  ['hatchback', wordRe(['hatchback', 'hatch', 'fließheck', 'gti', 'gtd'])],
  ['van', wordRe(['van', 'kastenwagen', 'minibus', 'panel van'])],
  ['pickup', wordRe(['pickup', 'pick-up'])],
];
export function photoBody(title) {
  const t = String(title).toLowerCase().replace(/[_]/g, ' ');
  const found = BODY_RES.filter(([, re]) => re.test(t)).map(([b]) => b);
  return found.length === 1 ? found[0] : found.length ? 'mixed' : null;
}

/**
 * Кузови, у яких випускається модель (для моделей з кількома варіантами):
 * кузов оголошення береться з фото. Перший — кузов «за замовчуванням»,
 * якщо на фото кузов не вказано.
 */
export const MODEL_BODIES = {
  'Toyota Corolla': ['sedan', 'hatchback', 'wagon'], 'Volkswagen Golf': ['hatchback', 'wagon'],
  'Volkswagen Passat': ['sedan', 'wagon'], 'Volkswagen Polo': ['hatchback', 'sedan'],
  'Skoda Octavia': ['sedan', 'wagon'], 'Skoda Superb': ['sedan', 'wagon'], 'Skoda Fabia': ['hatchback', 'wagon'],
  'BMW 3 Series': ['sedan', 'wagon'], 'BMW 5 Series': ['sedan', 'wagon'], 'Ford Focus': ['hatchback', 'wagon', 'sedan'],
  'Hyundai i30': ['hatchback', 'wagon'], 'Kia Ceed': ['hatchback', 'wagon'], 'Mazda 3': ['hatchback', 'sedan'],
  'Mazda 6': ['sedan', 'wagon'], 'Mercedes-Benz C-Class': ['sedan', 'wagon'], 'Mercedes-Benz E-Class': ['sedan', 'wagon'],
};

/**
 * Оцінка фото для конкретного авто; null — фото не підходить.
 * Відкидаються: «погані» слова (салон, деталі, макети), вид ззаду, інший кузов,
 * рік далі ніж на 3 роки (інше покоління), а в суворому режимі — інший колір.
 * adapt — режим демо-даних: колір і кузов оголошення беруться з фото, тож фото
 * з відомим кольором і роком мають перевагу.
 */
export function rateImage(image, car, { bodies = [car.bodyType], adapt = false } = {}) {
  const t = image.title.toLowerCase();
  if (BAD_RE.test(t)) return null;
  if (/(^|[^a-z])(rear|back|heck|arrière|hinten|posteriore)([^a-z]|$)/.test(t)) return null;
  const body = photoBody(image.title);
  if (body === 'mixed' || (body && !bodies.includes(body))) return null;
  const year = photoYear(image.title);
  if (year && car.year && Math.abs(year - car.year) > 3) return null;
  const color = photoColor(image.title);
  if (!adapt && color && color !== car.color) return null;
  let score = 0;
  if (color) score += color === car.color ? 6 : 3;
  else score -= adapt ? 4 : 1;
  if (year) score += Math.abs(year - car.year) <= 1 ? 4 : 2;
  else score -= 2;
  if (body) score += 1;
  // вид спереду — сильна перевага: вид ззаду не завжди позначений у назві файлу
  if (/(^|[^a-z])(front|vorne|avant|fl|3\/4|frontansicht|frontal|frontview|vista frontal|przód)([^a-z]|$)/.test(t)) score += 3;
  return score;
}

/** Сумісність зі старим кодом і тестами: число, де непридатне фото — −10. */
export function scoreImage(image, car) {
  const r = rateImage(image, { color: car.color, year: car.year, bodyType: car.bodyType }, { bodies: car.bodyType ? [car.bodyType] : BODY_RES.map(([b]) => b), adapt: true });
  return r === null ? -10 : r;
}

/**
 * Посилання на зменшену копію файлу Commons стандартної ширини (500, 960…).
 * Будуємо самі: API віддає готові мініатюри лише для перших 50 файлів запиту.
 */
export function commonsThumb(url, width) {
  const m = /^(https:\/\/upload\.wikimedia\.org\/wikipedia\/commons)\/([0-9a-f]\/[0-9a-f]{2})\/([^/]+)$/.exec(url || '');
  return m ? `${m[1]}/thumb/${m[2]}/${m[3]}/${width}px-${m[3]}` : '';
}

/** Пошук фото на Wikimedia Commons: лише растрові горизонтальні фото від 1000 пікселів. */
export async function searchCommons(query, { fetchImpl = globalThis.fetch, limit = 40 } = {}) {
  const params = new URLSearchParams({
    action: 'query', format: 'json', generator: 'search', gsrnamespace: '6', gsrlimit: String(limit),
    gsrsearch: `filetype:bitmap ${query}`, prop: 'imageinfo', iiprop: 'url|size|mime',
  });
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 120000);
  try {
    const res = await politeFetch(`${COMMONS_API}?${params}`, { headers: HEADERS, signal: controller.signal }, fetchImpl);
    if (!res.ok) throw new Error(`HTTP ${res.status} (Commons)`);
    const data = await res.json();
    const pages = Object.values(data.query?.pages || {}).sort((a, b) => (a.index ?? 0) - (b.index ?? 0));
    return pages
      .map((p) => ({ title: p.title.replace(/^File:/, ''), info: p.imageinfo?.[0] }))
      .filter(({ info }) => info && /jpe?g|png|webp/.test(info.mime || '') && info.width >= 1000 && info.width > info.height * 1.15)
      .map(({ title, info }) => {
        const url = commonsThumb(info.url, 960) || info.thumburl || info.url;
        const thumb = commonsThumb(info.url, 500) || (info.thumburl || info.url).replace(/\/960px-([^/]+)$/, '/500px-$1');
        return { title, url, thumb, source: info.descriptionurl };
      });
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Підбирає кожному авто власну галерею (до 4 фото) з Commons.
 * На кожну модель — один запит (до 120 фото) і, якщо фото замало, ще один ширший.
 * Фото оцінюються для кожного авто окремо (колір, рік, ракурс), головне фото
 * не повторюється серед оголошень, тож однакові моделі мають різні фото.
 * options.only — лише вказані авто; options.exclude — посилання, які не можна брати (кнопка «Інші фото»).
 */
export const PHOTOS_VERSION = 4;

/**
 * Демо-дані: рік оголошення = рік авто на фото. Разом із роком узгоджуються
 * «нове / з пробігом», пробіг, ціна (тією самою моделлю оцінки, що й у демо-даних)
 * і VIN (код модельного року та контрольна цифра).
 */
function matchYear(car, photoY, brand, model, nowYear) {
  if (!photoY || photoY === car.year) return {};
  const patch = { year: photoY };
  const canBeNew = photoY >= nowYear - 1;
  if (car.isNew && !canBeNew) {
    Object.assign(patch, { isNew: false, condition: 'good', owners: 1, accidents: 'none' });
  }
  const isNew = patch.isNew ?? car.isNew;
  if (!isNew) {
    patch.mileage = Math.max(5, Math.round((nowYear - photoY) * 15 + ((car.mileage || 0) % 7)));
    const settings = getSettings();
    const input = { ...car, ...patch, owners: patch.owners || car.owners || 1 };
    const value = evaluateVehicle({ input, brand, model, settings }).value;
    patch.price = Math.round((value * 1.06) / 50) * 50;
    if (car.transmission === 'automatic' && car.isNew && !isNew) patch.transmission = 'automatic';
  }
  let vin = withCheckDigit(normalizeVin(car.vin), photoY);
  for (let n = 0; n < 30 && db.cars.findOne((c) => c.id !== car.id && normalizeVin(c.vin) === vin); n += 1) {
    vin = withCheckDigit(vin.slice(0, 16) + '0123456789ABCDEFGHJKLMNPRSTUVWXYZ'[n], photoY);
  }
  patch.vin = vin;
  return patch;
}
// слова для додаткових пошуків за кольором (у назві файлу)
const YEAR_SPAN = 12; // фото не старші за 12 років
const COLOR_QUERIES = ['white', 'black', 'silver', 'grey', 'blue', 'red', 'gray', 'green', 'beige', 'weiß', 'schwarz', 'rot', 'blau', 'silber', 'grau'];

/** Фото, які менеджер вказав сам (не з Wikimedia), автоматичний підбір не змінює. */
export function hasOwnPhotos(car) {
  return (car.photos || []).some((p) => p?.url && !/^https:\/\/upload\.wikimedia\.org\//.test(p.url));
}

/** Оголошення, яким ще треба підібрати фото за поточними правилами (PHOTOS_VERSION). */
export function needsPhotos(car) {
  return car.photosVersion !== PHOTOS_VERSION && !hasOwnPhotos(car);
}

export async function resolveCarPhotos({ fetchImpl = globalThis.fetch, only = null, exclude = [], force = false, adapt = !only } = {}) {
  const brands = db.brands.all();
  // спершу найновіші оголошення (вони на головній), щоб головна оновилася першою;
  // кожне авто позначається версією правил, тож після перезапуску підбір продовжується з місця зупинки
  const targets = db.cars.all()
    .filter((c) => (only ? only.includes(c.id) : force ? !hasOwnPhotos(c) : needsPhotos(c)))
    .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
  if (!targets.length) return 0;

  // фото, вже зайняті іншими оголошеннями (головні фото не повторюємо)
  const usedMain = new Set(db.cars.all().filter((c) => !targets.includes(c)).map((c) => c.photos?.[0]?.url).filter(Boolean));
  const excluded = new Set(exclude);

  // групуємо авто за моделлю: пул фото шукаємо один раз на модель
  const groups = new Map();
  for (const car of targets) {
    const key = `${car.brandId}|${car.modelId}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(car);
  }

  const loud = !only && targets.length > 20;
  if (loud) console.log(`Підбираю фото для ${targets.length} оголошень (${groups.size} моделей) з Wikimedia Commons…`);
  let done = 0;
  let without = 0;
  let failures = 0;
  let modelsDone = 0;
  for (const cars of groups.values()) {
    const brand = brands.find((b) => b.id === cars[0].brandId);
    const model = brand?.models.find((m) => m.id === cars[0].modelId);
    modelsDone += 1;
    if (!brand || !model) continue;
    const fullName = `${brand.name} ${model.name}`;
    const name = SEARCH_NAME[fullName] || fullName;
    const bodies = MODEL_BODIES[fullName] || [model.bodyType];
    let pool = [];
    try {
      const seen = new Set();
      const add = (list) => { for (const img of list) if (!seen.has(img.url) && !excluded.has(img.url)) { seen.add(img.url); pool.push(img); } };
      add(await searchCommons(`intitle:"${name}"`, { fetchImpl, limit: 300 }));
      // фото, де колір є в назві файлу; якщо їх замало — шукаємо окремо за кольорами
      // демо-оголошення будуються навколо фото: потрібні фото, де в назві є і рік, і колір
      const nowYear = new Date().getFullYear();
      const usable = () => pool.filter((img) => {
        const y = photoYear(img.title);
        return photoColor(img.title) && y && y >= nowYear - YEAR_SPAN && y <= nowYear
          && rateImage(img, { year: y, bodyType: model.bodyType, color: photoColor(img.title) }, { bodies, adapt: true }) !== null;
      }).length;
      const need = adapt ? cars.length * 1.3 : 4;
      for (const word of COLOR_QUERIES) {
        if (usable() >= need) break;
        add(await searchCommons(`intitle:"${name}" intitle:${word}`, { fetchImpl, limit: 60 }));
      }
      for (let y = nowYear; y >= nowYear - 8 && usable() < need; y -= 1) {
        add(await searchCommons(`intitle:"${name}" intitle:${y}`, { fetchImpl, limit: 60 }));
      }
    } catch (err) {
      failures += 1;
      if (failures >= 3 && done === 0) throw err; // мережа недоступна — не перебираємо решту
      continue;
    }

    const nowYear = new Date().getFullYear();
    cars.forEach((car, n) => {
      const flexible = adapt && car.status === 'available' && !db.orders.findOne((o) => o.carId === car.id);
      // демо-режим: рік оголошення підлаштовується під фото, тож рік фото порівнюємо з ним самим
      const ranked = pool
        .map((img) => {
          const y = photoYear(img.title);
          if (adapt) {
            if (!y || !photoColor(img.title) || y < nowYear - YEAR_SPAN || y > nowYear) return { img, score: null };
            // авто із замовленнями чи продані не змінюють рік і ціну — для них фото саме їхнього року
            if (!flexible && Math.abs(y - car.year) > 1) return { img, score: null };
            const s0 = rateImage(img, { ...car, year: y }, { bodies, adapt });
            // перевага фото, ближчих за роком і кольором до поточного опису (менше змін)
            return { img, score: s0 === null ? null : s0 - Math.abs(y - car.year) * 0.5 + (photoColor(img.title) === car.color ? 1 : 0) };
          }
          return { img, score: rateImage(img, car, { bodies, adapt }) };
        })
        .filter((x) => x.score !== null)
        .map((x, i) => ({ ...x, score: x.score - i * 0.001 }))
        .sort((a, b) => b.score - a.score)
        .map((x) => x.img);
      // головне фото — лише ще не використане іншим оголошенням
      const main = ranked.find((img) => !usedMain.has(img.url));
      if (!main) {
        // підходящого унікального фото немає — краще ілюстрація кузова, ніж чуже фото
        // (кнопка «Підібрати інші фото» в такому разі лишає поточні фото)
        if (!only) db.cars.update(car.id, { photos: [], photosVersion: PHOTOS_VERSION });
        without += 1;
        return;
      }
      usedMain.add(main.url);
      // у режимі демо-даних колір і кузов оголошення беруться з фото
      const patch = { photosVersion: PHOTOS_VERSION };
      const color = photoColor(main.title);
      if (adapt && color && color !== car.color) patch.color = color;
      if (flexible) Object.assign(patch, matchYear(car, photoYear(main.title), brand, model, nowYear));
      const body = photoBody(main.title);
      if (adapt && bodies.length > 1) patch.bodyType = body && bodies.includes(body) ? body : bodies[0];
      const final = { ...car, bodyType: car.bodyType || model.bodyType, ...patch };
      // галерея — лише фото того самого кольору, кузова й покоління
      const mainYear = final.year;
      const same = ranked.filter((img) => img.url !== main.url
        && photoColor(img.title) === final.color
        && (photoBody(img.title) || final.bodyType) === final.bodyType
        && Math.abs((photoYear(img.title) || mainYear) - mainYear) <= 2);
      const offset = same.length > GALLERY_SIZE + 2 ? (n * 2) % (same.length - GALLERY_SIZE + 1) : 0;
      const gallery = [main, ...same.slice(offset, offset + GALLERY_SIZE - 1)];
      patch.photos = gallery.map(({ url, thumb, source, title }) => ({ url, thumb, source, title }));
      db.cars.update(car.id, patch);
      done += 1;
    });
    if (loud && (modelsDone % 6 === 0 || modelsDone === groups.size)) console.log(`  фото оголошень: ${done}/${targets.length} (моделей ${modelsDone}/${groups.size})`);
  }
  if (done) console.log(`Фото оголошень підібрано з Wikimedia Commons: ${done}${without ? `; без відповідного фото (показується ілюстрація): ${without}` : ''}`);
  return done;
}

/** Скільки оголошень і моделей ще без фото. */
export function missingPhotos() {
  const cars = db.cars.all().filter(needsPhotos).length;
  const models = db.brands.all().reduce((n, b) => n + b.models.filter((m) => !m.photoUrl).length, 0);
  return { cars, models };
}

/**
 * Фонове завантаження фото: перший прохід одразу, потім догрузка тих, що не вдалися
 * (наприклад, через 429), кожні 3 хвилини, поки всі не матимуть фото (не більше 10 спроб).
 */
export function startPhotoLoader({ interval = 2 * 60 * 1000, maxRounds = 30 } = {}) {
  let round = 0;
  const pass = async () => {
    round += 1;
    try {
      // оголошення з фото за старими правилами (або без фото) переглядаються за поточними;
      // моделі, для яких Wikimedia не відповіла, підхоплює наступний прохід
      await resolveCarPhotos();
      await resolveModelPhotos();
    } catch (err) {
      console.warn('Фото не завантажено:', err.message);
    }
    const left = missingPhotos();
    if (!left.cars && !left.models) {
      if (round > 1) console.log('Фото завантажено для всіх моделей і оголошень');
      return;
    }
    if (round >= maxRounds) return;
    console.log(`Ще без фото: оголошень ${left.cars}, моделей ${left.models}. Повторна спроба через ${Math.round(interval / 60000)} хв`);
    setTimeout(pass, interval).unref?.();
  };
  pass();
}
