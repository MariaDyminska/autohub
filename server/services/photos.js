import { db } from '../db/store.js';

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
  'User-Agent': 'AutoHubCoursework/1.0 (https://github.com/; student coursework project) node-fetch',
  'Api-User-Agent': 'AutoHubCoursework/1.0 (student coursework project)',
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

/**
 * Оцінка придатності фото з Commons для конкретного авто.
 * +4 колір у назві файлу; +3/+2 рік випуску поруч з роком авто; +1 вид спереду;
 * −10 «погані» слова; −2 вид ззаду; −3 рік далекий від року авто.
 */
export function scoreImage(image, car) {
  const t = image.title.toLowerCase();
  let score = 0;
  if (BAD_RE.test(t)) score -= 10;
  if (/\b(rear|back|heck|arrière)\b/.test(t)) score -= 2;
  if (/\b(front|vorne|avant|fl|3\/4)\b/.test(t)) score += 1;
  const color = COLOR_EN[car.color];
  if (color && (t.includes(color) || (color === 'grey' && t.includes('gray')))) score += 4;
  const years = (t.match(/\b(19[89]\d|20[0-3]\d)\b/g) || []).map(Number);
  if (years.length) {
    const d = Math.min(...years.map((y) => Math.abs(y - car.year)));
    score += d <= 1 ? 3 : d <= 3 ? 2 : d > 8 ? -3 : 0;
  }
  return score;
}

/**
 * Посилання на зменшену копію файлу Commons стандартної ширини (500, 960…).
 * Будуємо самі: API віддає готові мініатюри лише для перших 50 файлів запиту.
 */
/**
 * Прибирає з посилань на upload.wikimedia.org параметри запиту (?utm_source=… тощо).
 * Commons API почав додавати їх до адрес файлів; якщо з такої адреси будувати мініатюру,
 * «хвіст» потрапляє всередину шляху (…jpg?utm_…/960px-…) і фото не відкривається.
 */
export function cleanWikimediaUrl(url) {
  const u = String(url || '');
  return /^https:\/\/upload\.wikimedia\.org\//.test(u) ? u.replace(/\?[^/]*/g, '') : u;
}

export function commonsThumb(url, width) {
  const m = /^(https:\/\/upload\.wikimedia\.org\/wikipedia\/commons)\/([0-9a-f]\/[0-9a-f]{2})\/([^/]+)$/.exec(cleanWikimediaUrl(url));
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
        const original = cleanWikimediaUrl(info.url);
        const ready = cleanWikimediaUrl(info.thumburl);
        const url = commonsThumb(original, 960) || ready || original;
        const thumb = commonsThumb(original, 500) || (ready || original).replace(/\/960px-([^/]+)$/, '/500px-$1');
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
export async function resolveCarPhotos({ fetchImpl = globalThis.fetch, only = null, exclude = [], force = false } = {}) {
  const brands = db.brands.all();
  const targets = db.cars.all().filter((c) => (only ? only.includes(c.id) : force || !c.photos?.length));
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
  let failures = 0;
  let modelsDone = 0;
  for (const cars of groups.values()) {
    const brand = brands.find((b) => b.id === cars[0].brandId);
    const model = brand?.models.find((m) => m.id === cars[0].modelId);
    modelsDone += 1;
    if (!brand || !model) continue;
    const name = SEARCH_NAME[`${brand.name} ${model.name}`] || `${brand.name} ${model.name}`;
    let pool = [];
    try {
      const seen = new Set();
      const add = (list) => { for (const img of list) if (!seen.has(img.url) && !excluded.has(img.url)) { seen.add(img.url); pool.push(img); } };
      add(await searchCommons(`intitle:"${name}"`, { fetchImpl, limit: 120 }));
      if (pool.length < cars.length * 2 + 4) add(await searchCommons(`"${name}"`, { fetchImpl, limit: 120 }));
    } catch (err) {
      failures += 1;
      if (failures >= 3 && done === 0) throw err; // мережа недоступна — не перебираємо решту
      continue;
    }
    pool = pool.filter((img) => scoreImage(img, {}) > -5); // салон, деталі, макети тощо
    if (!pool.length) continue;

    const reuse = new Map(); // скільки разів фото вже було головним (коли унікальні закінчились)
    cars.forEach((car, n) => {
      const ranked = pool
        .map((img, i) => ({ img, score: scoreImage(img, car) - i * 0.01 }))
        .sort((a, b) => b.score - a.score)
        .map((x) => x.img);
      let main = ranked.find((img) => !usedMain.has(img.url));
      if (!main) main = [...ranked].sort((a, b) => (reuse.get(a.url) || 0) - (reuse.get(b.url) || 0))[0];
      usedMain.add(main.url);
      reuse.set(main.url, (reuse.get(main.url) || 0) + 1);
      // решта галереї — з різних місць рейтингу, щоб галереї однакових моделей теж відрізнялися
      const rest = ranked.filter((img) => img.url !== main.url);
      const offset = rest.length > 6 ? (n * 3) % (rest.length - 3) : 0;
      const gallery = [main, ...rest.slice(offset, offset + GALLERY_SIZE - 1)];
      db.cars.update(car.id, { photos: gallery.map(({ url, thumb, source, title }) => ({ url, thumb, source, title })) });
      done += 1;
    });
    if (loud && (modelsDone % 6 === 0 || modelsDone === groups.size)) console.log(`  фото оголошень: ${done}/${targets.length} (моделей ${modelsDone}/${groups.size})`);
  }
  if (done) console.log(`Фото оголошень підібрано з Wikimedia Commons: ${done}`);
  return done;
}

/** Скільки оголошень і моделей ще без фото. */
export function missingPhotos() {
  const cars = db.cars.all().filter((c) => !c.photos?.length).length;
  const models = db.brands.all().reduce((n, b) => n + b.models.filter((m) => !m.photoUrl).length, 0);
  return { cars, models };
}

/**
 * Фонове завантаження фото: перший прохід одразу, потім догрузка тих, що не вдалися
 * (наприклад, через 429), кожні 3 хвилини, поки всі не матимуть фото (не більше 10 спроб).
 */
export function startPhotoLoader({ interval = 3 * 60 * 1000, maxRounds = 10 } = {}) {
  let round = 0;
  const pass = async () => {
    round += 1;
    try {
      await resolveModelPhotos();
      await resolveCarPhotos();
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
