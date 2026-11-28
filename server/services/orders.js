import { round } from './valuation.js';

/**
 * Розрахунок підсумку замовлення:
 *   Сзаг   = Цавто + Σ Цобладн
 *   Сдо_спл = Сзаг − TradeIn
 * Для кредиту: перший внесок вноситься готівкою, решта — кредит.
 */
export function orderTotals({ carPrice, accessories = [], tradeInValue = 0 }) {
  const accessoriesTotal = accessories.reduce((s, a) => s + a.price, 0);
  const total = carPrice + accessoriesTotal;
  const tradeIn = Math.min(tradeInValue, total); // trade-in не може перевищувати суму покупки
  return {
    carPrice: round(carPrice),
    accessoriesTotal: round(accessoriesTotal),
    total: round(total),
    tradeIn: round(tradeIn),
    toPay: round(total - tradeIn),
  };
}

/** Номер замовлення: ЗМ-<рік>-<5 цифр>. */
export function nextOrderNumber(orders, now = new Date()) {
  const prefix = `ЗМ-${now.getFullYear()}-`;
  const max = orders
    .map((o) => o.number)
    .filter((n) => n && n.startsWith(prefix))
    .map((n) => Number(n.slice(prefix.length)))
    .reduce((a, b) => Math.max(a, b), 0);
  return `${prefix}${String(max + 1).padStart(5, '0')}`;
}

/**
 * Скінченний автомат статусів замовлення.
 *  new → confirmed → paid → completed
 *  new | confirmed | paid → cancelled
 */
export const ORDER_TRANSITIONS = {
  new: ['confirmed', 'cancelled'],
  confirmed: ['paid', 'cancelled'],
  paid: ['completed', 'cancelled'],
  completed: [],
  cancelled: [],
};

export function canTransition(from, to) {
  return (ORDER_TRANSITIONS[from] || []).includes(to);
}

/** Як змінюється статус авто разом зі статусом замовлення. */
export const CAR_STATUS_FOR_ORDER = {
  confirmed: 'reserved',
  paid: 'reserved',
  completed: 'sold',
  cancelled: 'available',
};
