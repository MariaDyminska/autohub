/**
 * Розбір пошукового запиту природною мовою (для Telegram-бота).
 * Приклад: «кросовер тойота на автоматі до 35 тис не старше 2020» →
 *   { brandIds: [Toyota], bodyType: 'suv', transmission: 'automatic', priceMax: 35000, yearMin: 2020 }
 *
 * Алгоритм:
 *  1) нормалізація: нижній регістр, «ё/ї/є» не змінюються, числа з пробілами («30 000») склеюються;
 *  2) числа з множниками «тис», «k», «к» переводяться в долари;
 *  3) пошук ключових слів за словниками синонімів (тип кузова, пальне, КПП, стан);
 *  4) числа: після «до / дешевше» — максимальна ціна, після «від» — мінімальна;
 *     число 1990–2035 — рік («від 2020», «не старше 2020», «2020+»);
 *  5) марки й моделі — за назвою та українськими варіантами написання.
 */

const BRAND_ALIASES = {
  Toyota: ['toyota', 'тойота', 'тайота'],
  Volkswagen: ['volkswagen', 'vw', 'фольксваген', 'фольц', 'фольксваґен'],
  Skoda: ['skoda', 'škoda', 'шкода'],
  BMW: ['bmw', 'бмв', 'бмв'],
  'Mercedes-Benz': ['mercedes', 'мерседес', 'мерс'],
  Hyundai: ['hyundai', 'хюндай', 'хендай', 'хундай'],
  Kia: ['kia', 'кіа', 'кия'],
  Ford: ['ford', 'форд'],
  Nissan: ['nissan', 'ніссан', 'нісан'],
  Mazda: ['mazda', 'мазда'],
  Renault: ['renault', 'рено'],
};

/** Українське написання моделей → латинське (замінюється під час нормалізації). */
const MODEL_ALIASES = {
  королла: 'corolla', короллу: 'corolla', камрі: 'camry', рав4: 'rav4', прадо: 'land cruiser prado',
  гольф: 'golf', пассат: 'passat', пасат: 'passat', тігуан: 'tiguan', тiгуан: 'tiguan', поло: 'polo',
  октавія: 'octavia', октавию: 'octavia', октавіа: 'octavia', суперб: 'superb', кодіак: 'kodiaq', фабія: 'fabia',
  туксон: 'tucson', туссан: 'tucson', елантра: 'elantra', 'санта фе': 'santa fe', спортейдж: 'sportage',
  сід: 'ceed', соренто: 'sorento', фокус: 'focus', куга: 'kuga', мустанг: 'mustang', ліф: 'leaf', ліфа: 'leaf',
  кашкай: 'qashqai', 'ікс трейл': 'x-trail', іксрейл: 'x-trail', кліо: 'clio', каптур: 'captur', аркана: 'arkana',
  'ікс5': 'x5', х5: 'x5',
};

const DICTIONARY = [
  ['bodyType', 'suv', ['кросовер', 'кроссовер', 'позашляховик', 'джип', 'suv']],
  ['bodyType', 'sedan', ['седан']],
  ['bodyType', 'hatchback', ['хетчбек', 'хечбек', 'хетчбэк', 'хетч']],
  ['bodyType', 'wagon', ['універсал', 'унiверсал', 'універсали']],
  ['bodyType', 'coupe', ['купе', 'спорткар']],
  ['fuel', 'electric', ['електро', 'електромобіль', 'електричн', 'електрокар']],
  ['fuel', 'hybrid', ['гібрид']],
  ['fuel', 'diesel', ['дизель', 'дизел']],
  ['fuel', 'petrol', ['бензин']],
  ['fuel', 'gas', ['газ']],
  ['transmission', 'automatic', ['автомат', 'акпп', 'автоматі', 'автоматичн']],
  ['transmission', 'manual', ['механік', 'механіці', 'механіка', 'мкпп', 'ручн']],
  ['condition', 'new', ['нов', 'новий', 'нова', 'нове', 'нові', 'салонн']],
  ['condition', 'used', ['вжива', 'вживан', 'б/у', 'бу', 'з пробігом', 'пробіг']],
];

/** Нормалізує текст: «30 000» → «30000», «35к» → «35 тис». */
export function normalize(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[$₴]/g, ' ')
    .replace(/(\d)[\s ](?=\d{3}\b)/g, '$1')
    .replace(/(\d+(?:[.,]\d+)?)\s*(тис\.?|тисяч\w*|k|к)(?![а-яіїєґa-z])/g, (_, n) => ` ${Math.round(parseFloat(n.replace(',', '.')) * 1000)} `)
    .replace(/\s+/g, ' ')
    .trim()
    .replace(new RegExp(`(^|\\s)(${Object.keys(MODEL_ALIASES).sort((a, b) => b.length - a.length).join('|')})(?=\\s|$)`, 'g'), (_, sp, w) => sp + MODEL_ALIASES[w]);
}

/** brands — довідник марок з моделями (для пошуку за назвою). */
export function parseQuery(text, brands = []) {
  const q = normalize(text);
  const words = q.split(/[\s,.;!?]+/).filter(Boolean);
  const result = {};

  // марки та моделі
  const brandIds = [];
  const modelIds = [];
  for (const brand of brands) {
    const aliases = BRAND_ALIASES[brand.name] || [brand.name.toLowerCase()];
    if (aliases.some((a) => words.some((w) => w.startsWith(a)) || q.includes(a))) brandIds.push(brand.id);
    for (const model of brand.models) {
      const name = model.name.toLowerCase();
      const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      // назви з однієї цифри («3», «6») — лише разом з маркою: «мазда 3»
      if (name.length < 2) {
        if (aliases.some((a) => new RegExp(`(^|\\s)${a}\\s+${escaped}(\\s|$)`).test(q))) modelIds.push(model.id);
        continue;
      }
      if (new RegExp(`(^|\\s)${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(\\s|$)`).test(q)) modelIds.push(model.id);
    }
  }
  if (brandIds.length) result.brandIds = brandIds;
  if (modelIds.length) result.modelIds = modelIds;

  // словник ознак
  for (const [field, value, synonyms] of DICTIONARY) {
    if (result[field]) continue;
    if (synonyms.some((s) => (s.includes(' ') ? q.includes(s) : words.some((w) => w.startsWith(s))))) result[field] = value;
  }

  // числа: ціна та рік
  const tokens = q.split(' ');
  tokens.forEach((token, i) => {
    const n = Number(token.replace(/\+$/, ''));
    if (!Number.isFinite(n) || n <= 0) return;
    const prev = tokens[i - 1] || '';
    const prev2 = tokens[i - 2] || '';
    const isYear = Number.isInteger(n) && n >= 1990 && n <= 2035;
    if (isYear && (prev === 'від' || prev === 'з' || prev2 === 'не' || prev === 'старше' || token.endsWith('+') || prev === 'після' || !['до', 'дешевше'].includes(prev))) {
      result.yearMin = n;
    } else if (['до', 'дешевше', 'максимум', 'бюджет'].includes(prev) || prev2 === 'до') {
      result.priceMax = n;
    } else if (['від', 'дорожче'].includes(prev)) {
      result.priceMin = n;
    } else if (n >= 1000 && !result.priceMax) {
      result.priceMax = n;
    }
  });
  return result;
}

/** Застосовує розібраний запит до списку авто. */
export function matchCars(cars, f) {
  return cars.filter(
    (c) =>
      (!f.brandIds || f.brandIds.includes(c.brandId)) &&
      (!f.modelIds || f.modelIds.includes(c.modelId)) &&
      (!f.bodyType || c.bodyType === f.bodyType) &&
      (!f.fuel || c.fuel === f.fuel) &&
      (!f.transmission || c.transmission === f.transmission) &&
      (!f.condition || (f.condition === 'new' ? c.isNew : !c.isNew)) &&
      (!f.priceMax || c.price <= f.priceMax) &&
      (!f.priceMin || c.price >= f.priceMin) &&
      (!f.yearMin || c.year >= f.yearMin),
  );
}

const LABELS = {
  bodyType: { suv: 'кросовер', sedan: 'седан', hatchback: 'хетчбек', wagon: 'універсал', coupe: 'купе' },
  fuel: { petrol: 'бензин', diesel: 'дизель', gas: 'газ/бензин', hybrid: 'гібрид', electric: 'електро' },
  transmission: { automatic: 'автомат', manual: 'механіка' },
  condition: { new: 'нові', used: 'з пробігом' },
};

/** Людський опис розпізнаних умов: «кросовер · автомат · до $35 000». */
export function describeQuery(f, brands = []) {
  const parts = [];
  if (f.brandIds) parts.push(brands.filter((b) => f.brandIds.includes(b.id)).map((b) => b.name).join(', '));
  if (f.modelIds) {
    const names = brands.flatMap((b) => b.models.filter((m) => f.modelIds.includes(m.id)).map((m) => m.name));
    parts.push(names.join(', '));
  }
  for (const key of ['bodyType', 'fuel', 'transmission', 'condition']) if (f[key]) parts.push(LABELS[key][f[key]]);
  if (f.priceMin) parts.push(`від $${f.priceMin.toLocaleString('uk-UA')}`);
  if (f.priceMax) parts.push(`до $${f.priceMax.toLocaleString('uk-UA')}`);
  if (f.yearMin) parts.push(`від ${f.yearMin} р.`);
  return parts.join(' · ').replace(/[\u00a0\u202f]/g, ' ');
}
