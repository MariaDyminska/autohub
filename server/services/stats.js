import { round } from './valuation.js';

const MONTHS = ['Січ', 'Лют', 'Бер', 'Кві', 'Тра', 'Чер', 'Лип', 'Сер', 'Вер', 'Жов', 'Лис', 'Гру'];

/** Агреговані показники роботи салону для панелі менеджера. */
export function buildStats({ users, cars, orders, testDrives, brands }, now = new Date()) {
  const brandName = Object.fromEntries(brands.map((b) => [b.id, b.name]));
  const modelName = Object.fromEntries(brands.flatMap((b) => b.models.map((m) => [m.id, `${b.name} ${m.name}`])));
  const carById = Object.fromEntries(cars.map((c) => [c.id, c]));
  const completed = orders.filter((o) => o.status === 'completed');

  // Продажі та виручка за останні 6 місяців
  const months = [];
  for (let i = 5; i >= 0; i -= 1) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    months.push({ key: `${d.getFullYear()}-${d.getMonth()}`, label: MONTHS[d.getMonth()], sales: 0, revenue: 0, testDrives: 0 });
  }
  const keyOf = (iso) => {
    const d = new Date(iso);
    return `${d.getFullYear()}-${d.getMonth()}`;
  };
  for (const o of completed) {
    const m = months.find((x) => x.key === keyOf(o.completedAt));
    if (m) {
      m.sales += 1;
      m.revenue += o.total;
    }
  }
  for (const t of testDrives) {
    const m = months.find((x) => x.key === keyOf(`${t.date}T12:00:00`));
    if (m && t.status !== 'cancelled') m.testDrives += 1;
  }

  // Продажі за марками
  const byBrand = {};
  for (const o of completed) {
    const name = brandName[carById[o.carId]?.brandId] || '—';
    byBrand[name] = (byBrand[name] || 0) + 1;
  }

  // Найпопулярніші моделі за кількістю тест-драйвів
  const byModel = {};
  for (const t of testDrives) {
    if (t.status === 'cancelled') continue;
    const name = modelName[carById[t.carId]?.modelId] || '—';
    byModel[name] = (byModel[name] || 0) + 1;
  }
  const top = (obj, n) => Object.entries(obj).map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value).slice(0, n);

  const todayKey = now.toISOString().slice(0, 10);
  const credit = completed.filter((o) => o.payment === 'credit').length;
  const doneDrives = testDrives.filter((t) => t.status === 'completed' || t.status === 'noshow');
  const noShow = doneDrives.filter((t) => t.status === 'noshow').length;

  return {
    totals: {
      clients: users.filter((u) => u.role === 'user').length,
      carsAvailable: cars.filter((c) => c.status === 'available').length,
      carsReserved: cars.filter((c) => c.status === 'reserved').length,
      stockValue: cars.filter((c) => c.status !== 'sold').reduce((s, c) => s + c.price, 0),
      ordersNew: orders.filter((o) => o.status === 'new').length,
      ordersInProgress: orders.filter((o) => ['confirmed', 'paid'].includes(o.status)).length,
      sold: completed.length,
      revenue: completed.reduce((s, o) => s + o.total, 0),
      avgCheck: completed.length ? round(completed.reduce((s, o) => s + o.total, 0) / completed.length) : 0,
      creditShare: completed.length ? round((credit / completed.length) * 100) : 0,
      testDrivesUpcoming: testDrives.filter((t) => t.status === 'booked' && t.date >= todayKey).length,
      testDrivesCompleted: doneDrives.length - noShow,
      noShowRate: doneDrives.length ? round((noShow / doneDrives.length) * 100) : 0,
    },
    monthly: months.map(({ key, ...rest }) => rest),
    salesByBrand: top(byBrand, 8),
    topModels: top(byModel, 6),
  };
}
