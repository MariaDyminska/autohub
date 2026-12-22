/**
 * Підбір авто за відповідями клієнта («Підбір авто»).
 *
 * 1. Жорсткі умови відсіюють авто, що не підходять: бюджет (з допуском 5 %),
 *    стан (нове / з пробігом), коробка передач, тип пального, а для 5+ людей —
 *    місткий кузов. Якщо після цього лишається менше трьох авто, умови послаблюються
 *    по черзі (пальне, коробка, бюджет + 15 %, місткість), і клієнт бачить, що саме послаблено.
 * 2. Кожне авто отримує оцінку методом зваженої суми:
 *    S = 100 · Σ wₖ · sₖ,  sₖ ∈ [0; 1],  Σ wₖ = 1,
 *    де sₖ — часткові оцінки: відповідність кузова меті й кількості пасажирів,
 *    ціна, свіжість (рік і пробіг), потужність, економічність, історія авто.
 *    Числові критерії нормуються серед кандидатів (як у порівнянні авто).
 *    Ваги залежать від того, що клієнт назвав найважливішим.
 * 3. У видачі не більше двох авто однієї моделі, щоб клієнт побачив різні варіанти.
 */

export const QUESTIONS = {
  purpose: ['city', 'family', 'travel', 'economy', 'emotion'],
  budget: [10000, 15000, 25000, 40000, 60000, 0], // 0 — без обмежень
  condition: ['new', 'used', 'any'],
  transmission: ['automatic', 'manual', 'any'],
  fuel: ['petrol', 'diesel', 'hybrid', 'electric', 'any'],
  people: ['solo', 'small', 'big'],
  priority: ['price', 'economy', 'comfort', 'fresh'],
};

/** Наскільки тип кузова відповідає меті (0…1). */
const BODY_FIT = {
  city: { hatchback: 1, sedan: 0.8, coupe: 0.6, suv: 0.5, wagon: 0.5, minivan: 0.2, pickup: 0.1 },
  family: { minivan: 1, suv: 0.9, wagon: 0.9, sedan: 0.6, hatchback: 0.4, pickup: 0.4, coupe: 0.1 },
  travel: { suv: 1, pickup: 0.9, wagon: 0.8, minivan: 0.6, sedan: 0.4, hatchback: 0.3, coupe: 0.3 },
  economy: { hatchback: 1, sedan: 0.9, wagon: 0.7, suv: 0.4, minivan: 0.4, coupe: 0.3, pickup: 0.2 },
  emotion: { coupe: 1, sedan: 0.7, suv: 0.6, hatchback: 0.5, pickup: 0.4, wagon: 0.3, minivan: 0.1 },
};

/** Місткість кузова для кількох пасажирів (0…1): для 5+ людей важлива, для 1–2 — ні. */
const ROOM = { minivan: 1, suv: 0.9, wagon: 0.8, pickup: 0.6, sedan: 0.6, hatchback: 0.4, coupe: 0.1 };

/** Економічність за типом пального (0…1). */
const FUEL_ECONOMY = { electric: 1, hybrid: 0.9, diesel: 0.7, gas: 0.7, petrol: 0.5 };

const BASE_WEIGHTS = { body: 0.35, price: 0.2, fresh: 0.15, power: 0.1, economy: 0.1, history: 0.1 };
const PRIORITY_BONUS = {
  price: { price: 0.15 },
  economy: { economy: 0.15 },
  comfort: { power: 0.1, body: 0.05 },
  fresh: { fresh: 0.15 },
};

export const LABELS = {
  purpose: { city: 'для міста', family: 'для сім’ї', travel: 'для подорожей і бездоріжжя', economy: 'економне на щодень', emotion: 'для задоволення від їзди' },
  condition: { new: 'нове', used: 'з пробігом' },
  transmission: { automatic: 'автомат', manual: 'механіка' },
  fuel: { petrol: 'бензин', diesel: 'дизель', hybrid: 'гібрид', electric: 'електро' },
  people: { solo: '1–2 людини', small: '3–4 людини', big: '5 і більше людей' },
  priority: { price: 'найнижча ціна', economy: 'економія пального', comfort: 'комфорт і потужність', fresh: 'свіжий рік і малий пробіг' },
};

/** Перевіряє відповіді й підставляє значення за замовчуванням. */
export function normalizeAnswers(raw = {}) {
  const pick = (key, fallback) => (QUESTIONS[key].includes(raw[key]) ? raw[key] : fallback);
  const budget = Number(raw.budget);
  return {
    purpose: pick('purpose', 'city'),
    budget: QUESTIONS.budget.includes(budget) ? budget : 0,
    condition: pick('condition', 'any'),
    transmission: pick('transmission', 'any'),
    fuel: pick('fuel', 'any'),
    people: pick('people', 'small'),
    priority: pick('priority', 'price'),
  };
}

/** Ваги критеріїв з урахуванням пріоритету клієнта; сума завжди 1. */
export function weightsFor(priority) {
  const w = { ...BASE_WEIGHTS };
  for (const [k, add] of Object.entries(PRIORITY_BONUS[priority] || {})) w[k] += add;
  const sum = Object.values(w).reduce((s, v) => s + v, 0);
  for (const k of Object.keys(w)) w[k] /= sum;
  return w;
}

function passes(car, a, { fuel = true, transmission = true, room = true, budgetFactor = 1.05 } = {}) {
  // для 5 і більше людей потрібен місткий кузов (мінівен, позашляховик, універсал, пікап, седан)
  if (room && a.people === 'big' && (ROOM[car.bodyType] ?? 0.5) < 0.6) return false;
  if (a.budget && car.price > a.budget * budgetFactor) return false;
  if (a.condition === 'new' && !car.isNew) return false;
  if (a.condition === 'used' && car.isNew) return false;
  if (transmission && a.transmission !== 'any' && car.transmission !== a.transmission) return false;
  if (fuel && a.fuel !== 'any' && car.fuel !== a.fuel) return false;
  return true;
}

/** Відбір кандидатів із поступовим послабленням умов, якщо збігів замало. */
export function selectCandidates(cars, a, min = 3) {
  const steps = [
    { opts: {}, relaxed: [] },
    { opts: { fuel: false }, relaxed: ['тип пального'] },
    { opts: { fuel: false, transmission: false }, relaxed: ['тип пального', 'коробку передач'] },
    { opts: { fuel: false, transmission: false, budgetFactor: 1.15 }, relaxed: ['тип пального', 'коробку передач', 'бюджет (+15 %)'] },
    { opts: { fuel: false, transmission: false, budgetFactor: 1.15, room: false }, relaxed: ['тип пального', 'коробку передач', 'бюджет (+15 %)', 'місткість кузова'] },
  ];
  for (const step of steps) {
    const found = cars.filter((c) => passes(c, a, step.opts));
    // послаблюємо лише ті умови, які клієнт справді задав
    const asked = { 'тип пального': a.fuel !== 'any', 'коробку передач': a.transmission !== 'any', 'бюджет (+15 %)': !!a.budget, 'місткість кузова': a.people === 'big' };
    const relaxed = step.relaxed.filter((r) => asked[r]);
    if (found.length >= min || step === steps[steps.length - 1]) return { candidates: found, relaxed };
  }
  return { candidates: [], relaxed: [] };
}

const norm = (v, min, max, higherBetter = true) => {
  if (max === min) return 1;
  const s = (v - min) / (max - min);
  return higherBetter ? s : 1 - s;
};
const range = (list, f) => list.reduce(([lo, hi], x) => [Math.min(lo, f(x)), Math.max(hi, f(x))], [Infinity, -Infinity]);

/** Часткові оцінки авто sₖ ∈ [0; 1]. */
export function partialScores(car, a, ranges) {
  const fit = BODY_FIT[a.purpose][car.bodyType] ?? 0.5;
  const room = ROOM[car.bodyType] ?? 0.5;
  const body = a.people === 'big' ? 0.5 * fit + 0.5 * room : a.people === 'small' ? 0.8 * fit + 0.2 * room : fit;
  const accidentsPenalty = { none: 0, minor: 0.3, major: 0.7 }[car.accidents] ?? 0;
  return {
    body,
    price: norm(car.price, ...ranges.price, false),
    fresh: 0.5 * norm(car.year, ...ranges.year) + 0.5 * norm(car.mileage, ...ranges.mileage, false),
    power: norm(car.power, ...ranges.power),
    economy: FUEL_ECONOMY[car.fuel] ?? 0.5,
    history: car.isNew ? 1 : Math.max(0, 1 - 0.15 * Math.max(0, (car.owners || 1) - 1) - accidentsPenalty),
  };
}

const REASON = {
  body: (car, a) => `кузов підходить ${LABELS.purpose[a.purpose]}`,
  price: () => 'вигідна ціна серед варіантів',
  fresh: (car) => (car.isNew ? 'нове авто' : `свіжий рік і невеликий пробіг`),
  power: (car) => `потужність ${car.power} к. с.`,
  economy: (car) => `економне пальне: ${LABELS.fuel[car.fuel] || car.fuel}`,
  history: (car) => (car.isNew ? 'без історії власників' : 'чиста історія: мало власників, без серйозних ДТП'),
};

/** Головна функція: відповіді → найкращі авто з відсотком відповідності й поясненням. */
export function recommendCars(cars, rawAnswers, limit = 6) {
  const a = normalizeAnswers(rawAnswers);
  const available = cars.filter((c) => c.status === 'available');
  const { candidates, relaxed } = selectCandidates(available, a);
  const w = weightsFor(a.priority);
  const ranges = {
    price: range(candidates, (c) => c.price),
    year: range(candidates, (c) => c.year),
    mileage: range(candidates, (c) => c.mileage),
    power: range(candidates, (c) => c.power),
  };
  const scored = candidates
    .map((car) => {
      const s = partialScores(car, a, ranges);
      const score = Math.round(100 * Object.keys(w).reduce((sum, k) => sum + w[k] * s[k], 0));
      const reasons = Object.keys(w)
        .map((k) => ({ k, v: w[k] * s[k] }))
        .sort((x, y) => y.v - x.v)
        .slice(0, 3)
        .map(({ k }) => REASON[k](car, a));
      return { car, score, reasons };
    })
    .sort((x, y) => y.score - x.score || x.car.price - y.car.price);

  const perModel = new Map();
  const items = [];
  for (const it of scored) {
    const n = perModel.get(it.car.modelId) || 0;
    if (n >= 2) continue;
    perModel.set(it.car.modelId, n + 1);
    items.push(it);
    if (items.length >= limit) break;
  }
  return { answers: a, weights: w, relaxed, total: candidates.length, items };
}

/** Короткий опис запиту людською мовою: «для сім’ї · до $25 000 · автомат». */
export function describeAnswers(a) {
  const parts = [LABELS.purpose[a.purpose]];
  parts.push(a.budget ? `до $${a.budget.toLocaleString('uk-UA').replace(/\s/g, ' ')}` : 'бюджет без обмежень');
  if (a.condition !== 'any') parts.push(LABELS.condition[a.condition]);
  if (a.transmission !== 'any') parts.push(LABELS.transmission[a.transmission]);
  if (a.fuel !== 'any') parts.push(LABELS.fuel[a.fuel]);
  parts.push(LABELS.people[a.people]);
  parts.push(`головне — ${LABELS.priority[a.priority]}`);
  return parts.join(' · ');
}
