import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import path from 'node:path';
import { db } from './store.js';
import { DEFAULT_SETTINGS } from '../services/defaultSettings.js';
import { evaluateVehicle, round } from '../services/valuation.js';
import { calculateCredit } from '../services/credit.js';
import { orderTotals } from '../services/orders.js';
import { daySlots, isWorkingDay, toDateKey } from '../services/testDrive.js';
import { fileURLToPath } from 'node:url';
import { withCheckDigit } from '../services/vin.js';

/** Детермінований генератор псевдовипадкових чисел — демо-дані завжди однакові. */
function mulberry32(seed) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const BRANDS = [
  ['Toyota', 'Японія', 1.08, [['Corolla', 'sedan', 26000, 132, 'Toyota_Corolla'], ['Camry', 'sedan', 36000, 207, 'Toyota_Camry'], ['RAV4', 'suv', 39000, 199, 'Toyota_RAV4'], ['Land Cruiser Prado', 'suv', 62000, 204, 'Toyota_Land_Cruiser_Prado']]],
  ['Volkswagen', 'Німеччина', 1.0, [['Golf', 'hatchback', 28000, 150, 'Volkswagen_Golf'], ['Passat', 'wagon', 36000, 190, 'Volkswagen_Passat'], ['Tiguan', 'suv', 41000, 190, 'Volkswagen_Tiguan'], ['Polo', 'sedan', 19000, 110, 'Volkswagen_Polo']]],
  ['Skoda', 'Чехія', 1.03, [['Octavia', 'wagon', 27000, 150, 'Škoda_Octavia'], ['Superb', 'sedan', 38000, 190, 'Škoda_Superb'], ['Kodiaq', 'suv', 43000, 190, 'Škoda_Kodiaq'], ['Fabia', 'hatchback', 18000, 95, 'Škoda_Fabia']]],
  ['Renault', 'Франція', 0.92, [['Clio', 'hatchback', 17000, 90, 'Renault_Clio'], ['Captur', 'suv', 22000, 130, 'Renault_Captur'], ['Arkana', 'suv', 25000, 140, 'Renault_Arkana']]],
  ['BMW', 'Німеччина', 0.97, [['3 Series', 'sedan', 49000, 184, 'BMW_3_Series'], ['5 Series', 'sedan', 62000, 252, 'BMW_5_Series'], ['X5', 'suv', 82000, 340, 'BMW_X5']]],
  ['Mercedes-Benz', 'Німеччина', 0.98, [['C-Class', 'sedan', 52000, 204, 'Mercedes-Benz_C-Class'], ['E-Class', 'sedan', 66000, 258, 'Mercedes-Benz_E-Class'], ['GLC', 'suv', 60000, 258, 'Mercedes-Benz_GLC']]],
  ['Hyundai', 'Південна Корея', 1.0, [['Tucson', 'suv', 33000, 180, 'Hyundai_Tucson'], ['Elantra', 'sedan', 23000, 147, 'Hyundai_Elantra'], ['Santa Fe', 'suv', 42000, 230, 'Hyundai_Santa_Fe']]],
  ['Kia', 'Південна Корея', 1.0, [['Sportage', 'suv', 33000, 180, 'Kia_Sportage'], ['Ceed', 'hatchback', 23000, 140, 'Kia_Ceed'], ['Sorento', 'suv', 43000, 230, 'Kia_Sorento']]],
  ['Ford', 'США', 0.94, [['Focus', 'hatchback', 24000, 125, 'Ford_Focus'], ['Kuga', 'suv', 33000, 150, 'Ford_Kuga'], ['Mustang', 'coupe', 52000, 450, 'Ford_Mustang']]],
  ['Nissan', 'Японія', 0.95, [['Leaf', 'hatchback', 33000, 150, 'Nissan_Leaf'], ['Qashqai', 'suv', 31000, 158, 'Nissan_Qashqai'], ['X-Trail', 'suv', 38000, 163, 'Nissan_X-Trail']]],
  ['Mazda', 'Японія', 1.04, [['3', 'hatchback', 26000, 150, 'Mazda3'], ['6', 'sedan', 32000, 194, 'Mazda6'], ['CX-5', 'suv', 36000, 194, 'Mazda_CX-5']]],
];

/** Розмір демо-бази: кількість авто (разом із проданими). Можна змінити: SEED_CARS=300 npm run seed */
export const SEED_CARS = Math.max(100, Number(process.env.SEED_CARS) || 1000);
const SOLD_CARS = Math.round(SEED_CARS * 0.06);

const FIRST_NAMES = ['Олександр', 'Дмитро', 'Максим', 'Богдан', 'Василь', 'Роман', 'Юрій', 'Остап', 'Володимир', 'Петро',
  'Ірина', 'Наталія', 'Оксана', 'Христина', 'Юлія', 'Катерина', 'Анна', 'Вікторія', 'Галина', 'Дарина'];
const LAST_NAMES = ['Ткачук', 'Савчук', 'Олійник', 'Поліщук', 'Бойко', 'Кузьменко', 'Мороз', 'Гаврилюк', 'Федорів', 'Стасюк',
  'Романюк', 'Пасічник', 'Дорошенко', 'Яремчук', 'Захарчук', 'Костенко', 'Левицький', 'Головко', 'Марченко', 'Вовк'];
const TRANSLIT = { а: 'a', б: 'b', в: 'v', г: 'h', ґ: 'g', д: 'd', е: 'e', є: 'ie', ж: 'zh', з: 'z', и: 'y', і: 'i', ї: 'i', й: 'i', к: 'k', л: 'l',
  м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'kh', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'shch', ь: '', ю: 'iu', я: 'ia' };
const translit = (t) => [...t.toLowerCase()].map((ch) => TRANSLIT[ch] ?? ch).join('');

const TRIMS = [['Base', 1.0], ['Comfort', 1.12], ['Premium', 1.27]];
const COLORS = ['Білий', 'Чорний', 'Сірий', 'Сріблястий', 'Синій', 'Червоний', 'Зелений', 'Бежевий'];
const OPTIONS = Object.keys(DEFAULT_SETTINGS.optionsAdj);
const VIN_CHARS = 'ABCDEFGHJKLMNPRSTUVWXYZ0123456789';

const PROGRAMS = [
  ['Карпатський Банк', 'Авто Стандарт', 14.9, 20, 84, 1.5, 3000],
  ['ЛьвівКредит Банк', 'Нове авто — легко', 11.5, 30, 60, 2.0, 5000],
  ['Західний Інвестбанк', 'Автокредит Преміум', 9.9, 40, 72, 2.5, 15000],
  ['АвтоФінанс', 'Мінімальний внесок', 18.5, 10, 60, 1.0, 2000],
  ['AutoHub', 'Розстрочка від салону 0 %', 0, 50, 12, 3.0, 2000],
];

const ACCESSORIES = [
  ['Комплект зимових шин на дисках', 650, 'Шини та диски'],
  ['Тонування скла', 180, 'Комфорт'],
  ['Охоронна система з автозапуском', 450, 'Безпека'],
  ['Захист картера', 150, 'Захист'],
  ['Керамічне покриття кузова', 700, 'Захист'],
  ['Гумові килимки салону та багажника', 90, 'Комфорт'],
  ['Відеореєстратор', 160, 'Безпека'],
  ['Фаркоп', 380, 'Комфорт'],
  ['Розширена гарантія +2 роки', 1200, 'Сервіс'],
  ['Пакет ТО на 3 роки', 950, 'Сервіс'],
];

const DESCRIPTIONS_NEW = [
  'Новий автомобіль з офіційною гарантією виробника. Повний пакет документів, можлива видача в день оплати.',
  'Авто зі складу салону, передпродажна підготовка виконана. Діє програма кредитування від банків-партнерів.',
];
const DESCRIPTIONS_USED = [
  'Перевірене авто з пробігом: діагностика на СТО салону, історія обслуговування підтверджена.',
  'Авто прийняте за програмою trade-in, юридично чисте. Гарантія салону 6 місяців на двигун і КПП.',
  'Один власник в Україні, сервісна книжка. Проведено передпродажну підготовку.',
];

function pick(rand, arr) {
  return arr[Math.floor(rand() * arr.length)];
}

/** WMI (код виробника, перші 3 символи VIN) для марок демо-бази. */
export const BRAND_WMI = {
  Toyota: 'JTD', Volkswagen: 'WVW', Skoda: 'TMB', Renault: 'VF1', BMW: 'WBA', 'Mercedes-Benz': 'WDD',
  Hyundai: 'KMH', Kia: 'KNA', Ford: 'WF0', Nissan: 'SJN', Mazda: 'JMZ',
};

/** Коректний VIN: WMI марки + випадкові символи + код модельного року + контрольна цифра. */
function makeVin(rand, brandName, year) {
  let s = BRAND_WMI[brandName] || 'WVW';
  while (s.length < 17) s += VIN_CHARS[Math.floor(rand() * VIN_CHARS.length)];
  return withCheckDigit(s, year);
}

export function seedDatabase() {
  const rand = mulberry32(20251124);
  const now = new Date();
  const daysAgo = (d) => new Date(now.getTime() - d * 86400000).toISOString();
  const settings = { ...DEFAULT_SETTINGS };
  db.settings.set(settings);

  // ---- Марки та моделі ----
  const brands = BRANDS.map(([name, country, marketCoef, models]) => ({
    id: crypto.randomUUID(),
    name,
    country,
    marketCoef,
    models: models.map(([m, bodyType, basePrice, power, wiki]) => ({ id: crypto.randomUUID(), name: m, bodyType, basePrice, power, wiki, photoUrl: '', photoThumb: '', photoSource: '' })),
    createdAt: daysAgo(220),
    updatedAt: daysAgo(220),
  }));
  db.brands.replaceAll(brands);

  // ---- Користувачі ----
  const people = [
    ['Менеджер салону', 'manager@autohub.ua', '+380 67 000 00 01', 'admin', 'admin123', 200],
    ['Олена Коваль', 'user@autohub.ua', '+380 67 123 45 67', 'user', 'user123', 170],
    ['Андрій Мельник', 'andriy@autohub.ua', '+380 93 765 43 21', 'user', 'user123', 160],
    ['Ігор Шевчук', 'ihor@autohub.ua', '+380 50 222 33 44', 'user', 'user123', 150],
    ['Марія Бондар', 'maria@autohub.ua', '+380 66 555 66 77', 'user', 'user123', 130],
    ['Тарас Гнатюк', 'taras@autohub.ua', '+380 97 111 22 33', 'user', 'user123', 110],
    ['Софія Лисенко', 'sofia@autohub.ua', '+380 63 444 55 66', 'user', 'user123', 90],
    ['Назар Кравець', 'nazar@autohub.ua', '+380 68 777 88 99', 'user', 'user123', 60],
  ];
  const hashes = {};
  const hash = (pass) => (hashes[pass] ||= bcrypt.hashSync(pass, 10));
  // додаткові клієнти — щоб продажі й тест-драйви 1000 авто розподілялися між реальною кількістю покупців
  const extraClients = Math.round(SEED_CARS / 25);
  for (let i = 0; i < extraClients; i += 1) {
    const first = FIRST_NAMES[i % FIRST_NAMES.length];
    const last = LAST_NAMES[(i * 7 + Math.floor(i / FIRST_NAMES.length)) % LAST_NAMES.length];
    const phone = `+380 ${pick(rand, ['50', '63', '66', '67', '68', '93', '97'])} ${String(100 + Math.floor(rand() * 900))} ${String(10 + Math.floor(rand() * 90))} ${String(10 + Math.floor(rand() * 90))}`;
    people.push([`${first} ${last}`, `${translit(first)}.${translit(last)}${i >= 20 ? i : ''}@example.com`, phone, 'user', 'user123', 20 + Math.floor(rand() * 300)]);
  }
  const users = people.map(([name, email, phone, role, pass, ago]) => ({
    id: crypto.randomUUID(),
    name,
    email,
    phone,
    role,
    blocked: false,
    passwordHash: hash(pass),
    consentAt: daysAgo(ago),
    consentVersion: '2026-11',
    createdAt: daysAgo(ago),
    updatedAt: daysAgo(ago),
  }));
  db.users.replaceAll(users);
  const manager = users[0];
  const clients = users.slice(1);

  // ---- Кредитні програми та обладнання ----
  db.creditPrograms.replaceAll(
    PROGRAMS.map(([bank, name, rate, minDownPct, maxTermMonths, commissionPct, minAmount]) => ({
      id: crypto.randomUUID(), bank, name, rate, minDownPct, maxTermMonths, commissionPct, minAmount, active: true, createdAt: daysAgo(200), updatedAt: daysAgo(200),
    })),
  );
  const accessories = ACCESSORIES.map(([name, price, category]) => ({ id: crypto.randomUUID(), name, price, category, active: true, createdAt: daysAgo(200), updatedAt: daysAgo(200) }));
  db.accessories.replaceAll(accessories);
  const programs = db.creditPrograms.all();

  // ---- Авто на складі ----
  const year = now.getFullYear();
  const cars = [];
  const vins = new Set();
  const uniqueVin = (brandName, carYear) => {
    let vin;
    do vin = makeVin(rand, brandName, carYear);
    while (vins.has(vin));
    vins.add(vin);
    return vin;
  };
  const makeCar = (isNew, createdDaysAgo) => {
    const brand = pick(rand, brands);
    const model = pick(rand, brand.models);
    const [trim, k] = pick(rand, TRIMS);
    const electric = model.name === 'Leaf';
    const fuel = electric ? 'electric' : pick(rand, brand.name === 'Toyota' ? ['petrol', 'hybrid', 'hybrid'] : ['petrol', 'petrol', 'diesel']);
    const carYear = isNew ? year - Math.floor(rand() * 2) : year - 2 - Math.floor(rand() * 8);
    const mileage = isNew ? 0 : Math.round((year - carYear) * (12 + rand() * 9));
    const base = {
      brandId: brand.id,
      modelId: model.id,
      isNew,
      trim,
      year: carYear,
      mileage,
      fuel,
      engine: electric ? 0 : pick(rand, [1.5, 1.6, 2.0, 2.0, 2.5]),
      power: Math.round(model.power * (0.9 + rand() * 0.25)),
      transmission: electric || isNew ? 'automatic' : pick(rand, ['automatic', 'automatic', 'manual']),
      color: pick(rand, COLORS),
      condition: isNew ? 'excellent' : pick(rand, ['excellent', 'good', 'good']),
      accidents: isNew ? 'none' : pick(rand, ['none', 'none', 'none', 'minor']),
      owners: isNew ? 0 : 1 + Math.floor(rand() * 2),
      options: isNew ? OPTIONS.filter((o, i) => i < (trim === 'Base' ? 1 : trim === 'Comfort' ? 3 : 6)) : OPTIONS.filter(() => rand() < 0.4),
    };
    const price = isNew
      ? Math.round((model.basePrice * k) / 100) * 100
      : Math.round((evaluateVehicle({ input: { ...base, owners: base.owners || 1 }, brand, model, settings }).value * (1.02 + rand() * 0.08)) / 50) * 50;
    const car = {
      id: crypto.randomUUID(),
      ...base,
      vin: uniqueVin(brand.name, carYear),
      price,
      description: pick(rand, isNew ? DESCRIPTIONS_NEW : DESCRIPTIONS_USED),
      status: 'available',
      views: Math.floor(rand() * 400),
      createdAt: daysAgo(createdDaysAgo),
      updatedAt: daysAgo(createdDaysAgo),
    };
    cars.push(car);
    return car;
  };
  // як на ринку: ~35 % нових, ~65 % з пробігом
  for (let i = 0; i < SEED_CARS - SOLD_CARS; i += 1) makeCar(rand() < 0.35, 1 + Math.floor(rand() * 150));

  // ---- Замовлення ----
  const orders = [];
  let orderNo = 0;
  const addOrder = (car, client, status, ageDays) => {
    const chosen = accessories.filter(() => rand() < 0.25).map(({ id, name, price }) => ({ id, name, price }));
    const totals = orderTotals({ carPrice: car.price, accessories: chosen });
    const useCredit = rand() < 0.45;
    let credit = null;
    if (useCredit) {
      const program = programs[Math.floor(rand() * 4)];
      const downPayment = round((totals.toPay * (program.minDownPct + 10)) / 100 / 100) * 100;
      credit = calculateCredit(program, { price: totals.toPay, downPayment, term: Math.min(program.maxTermMonths, pick(rand, [36, 48, 60])) });
    }
    const created = new Date(now.getTime() - ageDays * 86400000);
    orderNo += 1;
    const history = [{ status: 'new', at: created.toISOString(), by: client.id }];
    const step = (st, d) => history.push({ status: st, at: new Date(created.getTime() + d * 86400000).toISOString(), by: manager.id });
    const order = {
      id: crypto.randomUUID(),
      number: `ЗМ-${created.getFullYear()}-${String(orderNo).padStart(5, '0')}`,
      carId: car.id,
      userId: client.id,
      accessories: chosen,
      tradeIn: null,
      payment: useCredit ? 'credit' : 'cash',
      credit,
      ...totals,
      toPayUah: round(totals.toPay * settings.usdRate),
      comment: '',
      status,
      history,
      createdAt: created.toISOString(),
      updatedAt: created.toISOString(),
    };
    if (['confirmed', 'paid', 'completed'].includes(status)) {
      step('confirmed', 1);
      car.status = 'reserved';
      order.reservedUntil = new Date(created.getTime() + 6 * 86400000).toISOString();
    }
    if (['paid', 'completed'].includes(status)) step('paid', 2);
    if (status === 'completed') {
      step('completed', 3);
      order.completedAt = history[history.length - 1].at;
      Object.assign(car, { status: 'sold', soldAt: order.completedAt, soldTo: client.id });
    }
    orders.push(order);
  };

  // продажі за останні ~11 місяців, від давніших до свіжіших
  const soldAges = Array.from({ length: SOLD_CARS }, (_, i) => Math.round(330 - (i * 322) / SOLD_CARS));
  soldAges.forEach((age, i) => {
    const car = makeCar(i % 3 !== 0, age + 20);
    addOrder(car, clients[i % clients.length], 'completed', age);
  });
  const available = cars.filter((c) => c.status === 'available');
  addOrder(available[0], clients[0], 'paid', 4);
  addOrder(available[1], clients[1], 'confirmed', 2);
  addOrder(available[2], clients[2], 'new', 1);
  addOrder(available[3], clients[3], 'new', 0);
  addOrder(available[4], clients[4], 'cancelled', 20);
  orders.find((o) => o.status === 'cancelled').history.push({ status: 'cancelled', at: daysAgo(19), by: clients[4].id, note: 'Скасовано клієнтом' });
  available[4].status = 'available';
  orders.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  db.cars.replaceAll(cars);
  db.orders.replaceAll(orders);

  // ---- Тест-драйви (минулі та майбутні) ----
  const drives = [];
  const slots = daySlots(settings);
  const busy = new Set();
  for (let i = -150; i <= 10; i += 1) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i);
    const key = toDateKey(d);
    if (!isWorkingDay(key)) continue;
    const count = i < 0 ? (rand() < 0.5 ? 1 : 0) + (rand() < 0.3 ? 1 : 0) : rand() < 0.7 ? 2 : 1;
    for (let j = 0; j < count; j += 1) {
      const car = pick(rand, i < 0 ? cars : cars.filter((c) => c.status === 'available'));
      const time = pick(rand, slots);
      const sig = `${car.id}|${key}|${time}`;
      if (busy.has(sig)) continue;
      if (i === 0 && Number(time.slice(0, 2)) <= now.getHours()) continue;
      busy.add(sig);
      const past = i < 0;
      drives.push({
        id: crypto.randomUUID(),
        carId: car.id,
        userId: pick(rand, clients).id,
        date: key,
        time,
        comment: '',
        status: past ? pick(rand, ['completed', 'completed', 'completed', 'noshow', 'cancelled']) : 'booked',
        createdAt: new Date(d.getTime() - 3 * 86400000).toISOString(),
        updatedAt: new Date(d.getTime() - 3 * 86400000).toISOString(),
      });
    }
  }
  // У демо-клієнта не більше 2 активних записів
  let demoActive = 0;
  for (const t of drives) {
    if (t.userId === clients[0].id && t.status === 'booked') {
      demoActive += 1;
      if (demoActive > 1) t.userId = clients[5].id;
    }
  }
  db.testDrives.replaceAll(drives);

  // ---- Оцінки trade-in ----
  const valuations = [];
  for (let i = 0; i < 12; i += 1) {
    const brand = pick(rand, brands);
    const model = pick(rand, brand.models);
    const vYear = year - 3 - Math.floor(rand() * 9);
    const input = {
      brandId: brand.id, modelId: model.id, year: vYear, mileage: Math.round((year - vYear) * (13 + rand() * 8)),
      condition: pick(rand, ['excellent', 'good', 'satisfactory']), accidents: pick(rand, ['none', 'none', 'minor']),
      fuel: pick(rand, ['petrol', 'diesel']), transmission: pick(rand, ['automatic', 'manual']), owners: 1 + Math.floor(rand() * 3), engine: 1.6,
      options: OPTIONS.filter(() => rand() < 0.3),
    };
    const result = evaluateVehicle({ input, brand, model, settings });
    const offer = round((result.value * settings.tradeInCoef) / 10) * 10;
    const created = daysAgo(Math.floor(rand() * 60));
    valuations.push({
      id: crypto.randomUUID(),
      userId: i < 2 ? clients[0].id : pick(rand, clients).id,
      input,
      result: { ...result, tradeInCoef: settings.tradeInCoef, offer, offerUah: round(offer * settings.usdRate) },
      title: `${brand.name} ${model.name}`,
      bodyType: model.bodyType,
      createdAt: created,
      updatedAt: created,
    });
  }
  db.valuations.replaceAll(valuations);
}

// Запуск окремо: npm run seed — перезаписує всі колекції демонстраційними даними
const isMain = !!process.argv[1] && path.resolve(process.argv[1]).toLowerCase() === fileURLToPath(import.meta.url).toLowerCase();
if (isMain) {
  await db.init();
  seedDatabase();
  await db.close();
  console.log(`Демонстраційні дані створено: ${db.label}`);
}
