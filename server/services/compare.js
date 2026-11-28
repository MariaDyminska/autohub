import { compareCredits } from './credit.js';
import { round } from './valuation.js';

/**
 * Порівняння авто (від 2 до 3) і вибір оптимального варіанта
 * методом зваженої суми нормованих критеріїв.
 *
 * Для кожного критерію k і авто i значення x_ik нормуються на [0; 1]:
 *   s_ik = (x_ik − min_k) / (max_k − min_k)   — якщо більше значення краще;
 *   s_ik = (max_k − x_ik) / (max_k − min_k)   — якщо краще менше значення;
 *   s_ik = 1, якщо в усіх авто значення однакові.
 * Інтегральна оцінка: S_i = 100 · Σ w_k · s_ik, де Σ w_k = 1.
 * Рекомендується авто з найбільшою S_i.
 */

const ACCIDENT_RANK = { none: 0, minor: 1, major: 2 };

export const CRITERIA = [
  { key: 'price', label: 'Ціна', better: 'min', weight: 0.3, value: (c) => c.price },
  { key: 'year', label: 'Рік випуску', better: 'max', weight: 0.15, value: (c) => c.year },
  { key: 'mileage', label: 'Пробіг, тис. км', better: 'min', weight: 0.15, value: (c) => c.mileage },
  { key: 'power', label: 'Потужність, к.с.', better: 'max', weight: 0.1, value: (c) => c.power },
  { key: 'pricePerHp', label: 'Ціна за 1 к.с., $', better: 'min', weight: 0.1, value: (c) => round(c.price / c.power, 1) },
  { key: 'owners', label: 'Кількість власників', better: 'min', weight: 0.1, value: (c) => (c.isNew ? 0 : c.owners) },
  { key: 'accidents', label: 'Історія ДТП', better: 'min', weight: 0.1, value: (c) => (c.isNew ? 0 : ACCIDENT_RANK[c.accidents] ?? 0) },
];

/** Нормована оцінка критерію для кожного авто (0…1). */
export function normalize(values, better) {
  const min = Math.min(...values);
  const max = Math.max(...values);
  if (max === min) return values.map(() => 1);
  return values.map((v) => (better === 'max' ? (v - min) / (max - min) : (max - v) / (max - min)));
}

/**
 * cars — збагачені авто; programs — кредитні програми.
 * Повертає значення критеріїв, найкращі значення, інтегральні оцінки та рекомендацію.
 */
export function compareCars(cars, programs, { downPct = 30, term = 48 } = {}) {
  const criteria = CRITERIA.map((k) => {
    const values = cars.map(k.value);
    const scores = normalize(values, k.better);
    const bestValue = k.better === 'max' ? Math.max(...values) : Math.min(...values);
    return {
      key: k.key,
      label: k.label,
      better: k.better,
      weight: k.weight,
      values,
      scores: scores.map((s) => round(s, 3)),
      best: values.map((v) => v === bestValue && new Set(values).size > 1),
    };
  });

  const totals = cars.map((_, i) => round(100 * criteria.reduce((sum, k) => sum + k.weight * k.scores[i], 0), 1));
  const maxTotal = Math.max(...totals);

  // Найвигідніший кредит для кожного авто (внесок 30 %, 48 міс.) — довідково, у ваги не входить
  const credit = cars.map((c) => {
    const downPayment = Math.round((c.price * downPct) / 100);
    const best = compareCredits(programs, { price: c.price, downPayment, term }).find((o) => o.eligible);
    return best ? { bank: best.bank, rate: best.rate, monthly: best.monthly, overpayment: best.overpayment } : null;
  });

  return {
    criteria,
    totals,
    recommended: totals.indexOf(maxTotal),
    credit,
    creditParams: { downPct, term },
  };
}
