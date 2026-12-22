import { test } from 'node:test';
import assert from 'node:assert/strict';
import { physicalWear, correction, evaluateVehicle, median } from '../server/services/valuation.js';
import { annuityPayment, calculateCredit, paymentSchedule, checkEligibility } from '../server/services/credit.js';
import { availableSlots, validateBooking, bookingDays } from '../server/services/testDrive.js';
import { orderTotals, canTransition, nextOrderNumber } from '../server/services/orders.js';
import { isValidVin } from '../server/services/vin.js';
import { findSimilar } from '../server/services/similar.js';
import { DEFAULT_SETTINGS as S } from '../server/services/defaultSettings.js';

const brand = { marketCoef: 1 };
const model = { basePrice: 30000 };
const base = { year: 2020, mileage: 100, condition: 'good', accidents: 'none', owners: 2, fuel: 'petrol', transmission: 'automatic', options: [] };
const NOW = new Date(2025, 0, 15, 10, 0); // 15.01.2025, середа, 10:00

// ---------- Модель trade-in ----------
test('знос нового авто дорівнює 0', () => {
  assert.equal(physicalWear(0, 0, S).wear, 0);
});

test('знос зростає з віком і пробігом та не перевищує 100 %', () => {
  const a = physicalWear(3, 60, S).wear;
  const b = physicalWear(6, 120, S).wear;
  assert.ok(b > a);
  assert.ok(physicalWear(60, 1500, S).wear < 100);
});

test('Ω = A·T + B·L для T = 5, L = 100', () => {
  const { omega, wear } = physicalWear(5, 100, S);
  assert.equal(omega, 0.7);
  assert.equal(wear, 50.34); // 100·(1 − e^−0.7)
});

test('сумарне коригування обмежується межами', () => {
  const bad = correction({ ...base, condition: 'poor', accidents: 'major', owners: 5, fuel: 'gas', transmission: 'manual' }, S);
  assert.equal(bad.total, S.correctionMin);
});

test('оцінка без аналогів дорівнює витратному підходу', () => {
  const r = evaluateVehicle({ input: base, brand, model, settings: S, now: NOW });
  assert.equal(r.breakdown.analogsUsed, false);
  assert.ok(Math.abs(r.value - r.breakdown.costValue) <= 10);
  assert.ok(r.min < r.value && r.value < r.max);
});

test('аналоги враховуються з вагою w', () => {
  const analogs = [1, 2, 3].map((i) => ({ id: String(i), year: 2020, mileage: 100, price: 20000 }));
  const r = evaluateVehicle({ input: base, brand, model, analogs, settings: S, now: NOW });
  assert.equal(r.breakdown.analogsUsed, true);
  const expected = 0.7 * r.breakdown.costValue + 0.3 * r.breakdown.marketValue;
  assert.ok(Math.abs(r.value - expected) <= 10);
});

test('медіана', () => {
  assert.equal(median([5, 1, 3]), 3);
  assert.equal(median([4, 1, 3, 2]), 2.5);
  assert.equal(median([]), null);
});

// ---------- Кредит ----------
test('ануїтетний платіж: 10 000 $ під 12 % на 12 міс. = 888,49 $', () => {
  assert.equal(Math.round(annuityPayment(10000, 12, 12) * 100) / 100, 888.49);
});

test('розстрочка 0 %: платіж = сума / строк', () => {
  assert.equal(annuityPayment(12000, 0, 12), 1000);
});

test('графік платежів погашає кредит повністю', () => {
  const rows = paymentSchedule(10000, 12, 12);
  assert.equal(rows.length, 12);
  assert.equal(rows.at(-1).balance, 0);
  const body = rows.reduce((s, r) => s + r.principal, 0);
  assert.ok(Math.abs(body - 10000) < 0.05);
});

test('перевірка умов програми', () => {
  const p = { minDownPct: 30, maxTermMonths: 60, minAmount: 5000 };
  assert.deepEqual(checkEligibility(p, { price: 20000, downPayment: 6000, term: 60 }), []);
  assert.equal(checkEligibility(p, { price: 20000, downPayment: 1000, term: 84 }).length, 2);
});

test('переплата = платежі + комісія − сума кредиту', () => {
  const c = calculateCredit({ id: 'x', bank: 'B', name: 'N', rate: 12, minDownPct: 0, maxTermMonths: 60, commissionPct: 1, minAmount: 0 }, { price: 11000, downPayment: 1000, term: 12 });
  assert.equal(c.principal, 10000);
  assert.ok(Math.abs(c.overpayment - (888.49 * 12 + 100 - 10000)) < 0.1);
});

// ---------- Тест-драйви ----------
test('минулі слоти недоступні, майбутні — доступні', () => {
  const slots = availableSlots({ carId: 'c1', dateKey: '2025-01-15', bookings: [], settings: S, now: NOW });
  assert.equal(slots.find((s) => s.time === '09:00').available, false);
  assert.equal(slots.find((s) => s.time === '11:00').available, true);
});

test('зайнятий слот не можна забронювати повторно', () => {
  const bookings = [{ carId: 'c1', userId: 'u2', date: '2025-01-16', time: '12:00', status: 'booked' }];
  const err = validateBooking({ carId: 'c1', dateKey: '2025-01-16', time: '12:00', userId: 'u1', bookings, settings: S, now: NOW });
  assert.match(err, /зайнятий/);
  assert.equal(validateBooking({ carId: 'c2', dateKey: '2025-01-16', time: '12:00', userId: 'u1', bookings, settings: S, now: NOW }), null);
});

test('неділя — вихідний, обмеження кількості активних записів', () => {
  assert.ok(!bookingDays(S, NOW).includes('2025-01-19'));
  const bookings = [
    { carId: 'a', userId: 'u1', date: '2025-01-16', time: '10:00', status: 'booked' },
    { carId: 'b', userId: 'u1', date: '2025-01-17', time: '10:00', status: 'booked' },
  ];
  assert.match(validateBooking({ carId: 'c', dateKey: '2025-01-18', time: '10:00', userId: 'u1', bookings, settings: S, now: NOW }), /не більше/);
});

// ---------- Замовлення ----------
test('підсумок замовлення з обладнанням і trade-in', () => {
  const t = orderTotals({ carPrice: 30000, accessories: [{ price: 650 }, { price: 450 }], tradeInValue: 8000 });
  assert.deepEqual(t, { carPrice: 30000, accessoriesTotal: 1100, total: 31100, tradeIn: 8000, toPay: 23100 });
});

test('trade-in не перевищує суму покупки', () => {
  assert.equal(orderTotals({ carPrice: 5000, tradeInValue: 9000 }).toPay, 0);
});

test('скінченний автомат статусів замовлення', () => {
  assert.ok(canTransition('new', 'confirmed'));
  assert.ok(!canTransition('new', 'completed'));
  assert.ok(!canTransition('completed', 'cancelled'));
});

test('нумерація замовлень', () => {
  assert.equal(nextOrderNumber([{ number: 'ЗМ-2025-00007' }], NOW), 'ЗМ-2025-00008');
});

// ---------- Допоміжні ----------
test('перевірка VIN', () => {
  assert.ok(isValidVin('WVWZZZ1KZAW000001'));
  assert.ok(!isValidVin('WVWZZZ1KZAW00000I'));
  assert.ok(!isValidVin('SHORT'));
});

test('k-NN повертає найближче авто першим', () => {
  const t = { id: 't', year: 2020, mileage: 50, price: 20000, bodyType: 'suv', brandId: 'b' };
  const list = [
    { id: '1', year: 2012, mileage: 200, price: 8000, bodyType: 'sedan', brandId: 'x' },
    { id: '2', year: 2020, mileage: 55, price: 20500, bodyType: 'suv', brandId: 'b' },
  ];
  assert.equal(findSimilar(t, list, 1)[0].id, '2');
});

// ---------------------------------------------------------------- Порівняння авто
import { compareCars, normalize, CRITERIA } from '../server/services/compare.js';
import { photoFromSummary } from '../server/services/photos.js';

test('порівняння: нормування критеріїв і сума ваг', () => {
  assert.deepEqual(normalize([10, 20, 30], 'max'), [0, 0.5, 1]);
  assert.deepEqual(normalize([10, 20, 30], 'min'), [1, 0.5, 0]);
  assert.deepEqual(normalize([5, 5], 'min'), [1, 1]);
  const sum = CRITERIA.reduce((s, k) => s + k.weight, 0);
  assert.ok(Math.abs(sum - 1) < 1e-9);
});

test('порівняння: краще за всіма критеріями авто отримує 100 балів і рекомендацію', () => {
  const base = { isNew: false, owners: 2, accidents: 'minor', power: 150, year: 2018, mileage: 120, price: 20000 };
  const good = { ...base, id: 'a', price: 15000, power: 200, year: 2021, mileage: 40, owners: 1, accidents: 'none' };
  const bad = { ...base, id: 'b' };
  const r = compareCars([bad, good], []);
  assert.equal(r.recommended, 1);
  assert.equal(r.totals[1], 100);
  assert.equal(r.totals[0], 0);
  assert.ok(r.criteria.find((k) => k.key === 'price').best[1]);
});

test('фото моделі: мініатюри стандартних розмірів з відповіді Wikipedia', () => {
  const summary = {
    thumbnail: { source: 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Car.jpg/320px-Car.jpg', width: 320 },
    originalimage: { source: 'https://upload.wikimedia.org/wikipedia/commons/a/ab/Car.jpg', width: 4000 },
    content_urls: { desktop: { page: 'https://en.wikipedia.org/wiki/Car' } },
  };
  const p = photoFromSummary(summary);
  assert.equal(p.photoUrl, 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Car.jpg/960px-Car.jpg');
  assert.equal(p.photoThumb, 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Car.jpg/500px-Car.jpg');
  // Мале оригінальне зображення не збільшуємо
  const small = photoFromSummary({ ...summary, originalimage: { ...summary.originalimage, width: 400 } });
  assert.equal(small.photoUrl, summary.originalimage.source);
  assert.equal(photoFromSummary({}), null);
});

test('фото моделі: назва статті Вікіпедії для старих даних без поля wiki', async () => {
  const { wikiTitle } = await import('../server/services/photos.js');
  assert.equal(wikiTitle('Volkswagen', { name: 'Tiguan' }), 'Volkswagen_Tiguan');
  assert.equal(wikiTitle('Land Rover', { name: 'Range Rover Sport' }), 'Land_Rover_Range_Rover_Sport');
  assert.equal(wikiTitle('Mazda', { name: 'Mazda 3' }), 'Mazda3');
  assert.equal(wikiTitle('Skoda', { name: 'Octavia', wiki: 'Škoda_Octavia' }), 'Škoda_Octavia');
});

test('VIN: контрольна цифра й код року за ISO 3779', async () => {
  const { checkVin, vinCheckDigit, withCheckDigit, yearCode } = await import('../server/services/vin.js');
  assert.equal(vinCheckDigit('1M8GDM9AXKP042788'), 'X'); // приклад зі стандарту 49 CFR 565
  assert.equal(checkVin('1M8GDM9AXKP042788').ok, true);
  assert.equal(checkVin('1M8GDM9A1KP042788').checkDigit, false); // змінена контрольна цифра
  assert.equal(checkVin('1M8GDM9AXKP04278O').format, false); // літера O заборонена
  assert.equal(yearCode(2010), 'A');
  assert.equal(yearCode(2026), 'T');
  const vin = withCheckDigit('WBA00000000000001', 2021);
  assert.deepEqual([checkVin(vin, 2021).ok, checkVin(vin, 2019).yearMatch], [true, false]);
  assert.equal(checkVin(vin).manufacturer, 'BMW (Німеччина)');
});

test('підбір авто: зважена сума, жорсткі умови, послаблення й різноманітність', async () => {
  const { recommendCars, weightsFor, normalizeAnswers } = await import('../server/services/recommend.js');
  const sum = (w) => Object.values(w).reduce((s, v) => s + v, 0);
  for (const p of ['price', 'economy', 'comfort', 'fresh']) assert.ok(Math.abs(sum(weightsFor(p)) - 1) < 1e-9, 'сума ваг = 1');
  assert.ok(weightsFor('price').price > weightsFor('fresh').price, 'пріоритет «ціна» збільшує вагу ціни');
  assert.equal(normalizeAnswers({ purpose: 'xxx', budget: 123 }).purpose, 'city', 'невідомі відповіді → за замовчуванням');

  let n = 0;
  const car = (over) => ({ id: `c${n += 1}`, modelId: `m${n}`, status: 'available', isNew: false, price: 20000, year: 2020, mileage: 60000, power: 150, fuel: 'petrol', transmission: 'automatic', bodyType: 'sedan', owners: 1, accidents: 'none', ...over });
  const cars = [
    car({ bodyType: 'minivan', price: 24000 }),
    car({ bodyType: 'suv', price: 23000 }),
    car({ bodyType: 'coupe', price: 22000 }),
    car({ bodyType: 'hatchback', price: 15000 }),
    car({ bodyType: 'wagon', price: 18000 }),
    car({ bodyType: 'suv', price: 50000 }), // поза бюджетом
    car({ bodyType: 'minivan', price: 21000, status: 'reserved' }), // не в наявності
  ];
  const fam = recommendCars(cars, { purpose: 'family', budget: 25000, people: 'big', priority: 'comfort' });
  assert.equal(fam.total, 3, 'бюджет, наявність і місткість для 5+ людей відсіюють решту');
  assert.ok(fam.items.every((i) => ['minivan', 'suv', 'wagon'].includes(i.car.bodyType)), 'для 5+ людей — лише місткі кузови');
  const city = recommendCars(cars, { purpose: 'city', budget: 25000, people: 'solo', priority: 'comfort' });
  assert.equal(city.items[0].car.bodyType, 'hatchback', 'для міста й 1–2 людей перший — хетчбек');
  assert.ok(fam.items.every((i) => i.score >= 0 && i.score <= 100 && i.reasons.length === 3));

  // електро немає → умову «пальне» послаблено, і клієнт про це дізнається
  const ev = recommendCars(cars, { fuel: 'electric', budget: 25000 });
  assert.deepEqual(ev.relaxed, ['тип пального']);
  assert.ok(ev.items.length >= 3);

  // не більше двох авто однієї моделі
  const same = Array.from({ length: 5 }, (_, i) => car({ modelId: 'same', price: 10000 + i }));
  const r = recommendCars([...same, car({ price: 9000 })], { budget: 0 });
  assert.equal(r.items.filter((i) => i.car.modelId === 'same').length, 2);
});
