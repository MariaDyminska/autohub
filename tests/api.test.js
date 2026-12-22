import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// Тести API працюють на окремій тимчасовій копії даних
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'autohub-'));
process.env.DATA_DIR = dir;
process.env.DATABASE_URL = ''; // тести ніколи не чіпають справжню БД з .env
const { db } = await import('../server/db/store.js');
const { seedDatabase } = await import('../server/db/seed.js');
const { createApp } = await import('../server/index.js');

let server;
let base;
before(async () => {
  seedDatabase();
  server = createApp().listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}/api`;
});
after(async () => {
  server.close();
  await db.close(); // файл SQLite треба закрити, інакше Windows не дасть його видалити
  fs.rmSync(dir, { recursive: true, force: true });
});

async function call(method, url, body, token) {
  const res = await fetch(base + url, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = res.status === 204 ? null : await res.json();
  return { status: res.status, data };
}
const login = async (email, password) => (await call('POST', '/auth/login', { email, password })).data.token;

test('реєстрація: валідація і дублікат пошти', async () => {
  const bad = await call('POST', '/auth/register', { name: 'A', email: 'bad', password: '1' });
  assert.equal(bad.status, 400);
  assert.ok(bad.data.errors.email && bad.data.errors.password);
  const ok = await call('POST', '/auth/register', { name: 'Тест Тестович', email: 'test@ex.ua', password: 'secret1', consent: true });
  assert.equal(ok.status, 201);
  const dup = await call('POST', '/auth/register', { name: 'Тест', email: 'test@ex.ua', password: 'secret1', consent: true });
  assert.equal(dup.status, 409);
});

test('розмежування доступу: 401 без токена, 403 для клієнта в адмін-API', async () => {
  assert.equal((await call('GET', '/orders/my')).status, 401);
  const t = await login('user@autohub.ua', 'user123');
  assert.equal((await call('GET', '/admin/stats', null, t)).status, 403);
});

test('каталог: фільтр за станом і ціною, пагінація', async () => {
  const r = await call('GET', '/cars?condition=new&priceMax=30000&limit=5');
  assert.equal(r.status, 200);
  assert.ok(r.data.items.length <= 5);
  assert.ok(r.data.items.every((c) => c.isNew && c.price <= 30000));
});

test('повний сценарій: тест-драйв → trade-in → замовлення в кредит → видача авто', async () => {
  const client = await login('test@ex.ua', 'secret1');
  const other = await login('ihor@autohub.ua', 'user123');
  const manager = await login('manager@autohub.ua', 'admin123');
  const car = (await call('GET', '/cars?condition=new&sort=priceDesc&limit=1')).data.items[0];

  // Тест-драйв: перший вільний слот, повторне бронювання — конфлікт
  const { data: sl } = await call('GET', `/cars/${car.id}/slots?date=${(await call('GET', `/cars/${car.id}/slots`)).data.days[1]}`);
  const slot = sl.slots.find((s) => s.available);
  const td = await call('POST', '/test-drives', { carId: car.id, date: sl.date, time: slot.time }, client);
  assert.equal(td.status, 201);
  const clash = await call('POST', '/test-drives', { carId: car.id, date: sl.date, time: slot.time }, other);
  assert.equal(clash.status, 409);

  // Trade-in
  const brands = (await call('GET', '/brands')).data;
  const ti = await call('POST', '/trade-in', { brandId: brands[0].id, modelId: brands[0].models[0].id, year: 2016, mileage: 150, condition: 'good', accidents: 'none', fuel: 'petrol', transmission: 'manual', owners: 2, engine: 1.6, options: [] }, client);
  assert.equal(ti.status, 201);
  assert.ok(ti.data.result.offer > 0 && ti.data.result.offer < ti.data.result.value);

  // Замовлення в кредит з обладнанням і trade-in
  const meta = (await call('GET', '/brands/meta')).data;
  const programs = (await call('GET', '/credit/programs')).data;
  const program = programs.find((p) => p.rate > 0 && p.minDownPct <= 30);
  const preview = await call('POST', '/orders/preview', { carId: car.id, accessoryIds: [meta.accessories[0].id], tradeInId: ti.data.id }, client);
  assert.equal(preview.data.toPay, car.price + meta.accessories[0].price - ti.data.result.offer);
  const order = await call('POST', '/orders', {
    carId: car.id, accessoryIds: [meta.accessories[0].id], tradeInId: ti.data.id, payment: 'credit',
    credit: { programId: program.id, downPayment: Math.round(preview.data.toPay * 0.35), term: 48 },
  }, client);
  assert.equal(order.status, 201);
  assert.ok(order.data.credit.monthly > 0);
  // Конкурентне замовлення іншого клієнта на те саме авто
  const competing = await call('POST', '/orders', { carId: car.id, payment: 'cash' }, other);
  assert.equal(competing.status, 201);

  // Менеджер: підтвердження → авто в резерві, конкурентне замовлення скасовано
  assert.equal((await call('PATCH', `/admin/orders/${order.data.id}/status`, { status: 'completed' }, manager)).status, 409);
  await call('PATCH', `/admin/orders/${order.data.id}/status`, { status: 'confirmed' }, manager);
  assert.equal((await call('GET', `/cars/${car.id}`)).data.item.status, 'reserved');
  assert.equal((await call('GET', `/orders/${competing.data.id}`, null, other)).data.status, 'cancelled');
  await call('PATCH', `/admin/orders/${order.data.id}/status`, { status: 'paid' }, manager);
  const done = await call('PATCH', `/admin/orders/${order.data.id}/status`, { status: 'completed' }, manager);
  assert.equal(done.data.status, 'completed');
  // Продане авто зникає з каталогу
  assert.equal((await call('GET', `/cars/${car.id}`)).status, 404);
});

test('кредитний калькулятор: валідація параметрів', async () => {
  const r = await call('POST', '/credit/compare', { price: 20000, downPayment: 25000, term: 48 });
  assert.equal(r.status, 400);
  assert.ok(r.data.errors.downPayment);
});

test('промокод Єнота: персональний, перевіряється на сервері, лише один раз', async () => {
  const t = await login('maria@autohub.ua', 'user123');
  const other = await login('taras@autohub.ua', 'user123');
  const { data: reward } = await call('GET', '/orders/reward', null, t);
  assert.match(reward.code, /^ENOT-[A-Z2-9]{8}$/);
  const { data: otherReward } = await call('GET', '/orders/reward', null, other);
  assert.notEqual(reward.code, otherReward.code, 'у кожного свій код');

  const cars = db.cars.find((c) => c.status === 'available').slice(0, 2);
  // чужий і вигаданий код не приймаються
  assert.equal((await call('POST', '/orders/preview', { carId: cars[0].id, promoCode: otherReward.code }, t)).status, 400);
  assert.equal((await call('POST', '/orders/preview', { carId: cars[0].id, promoCode: 'ENOT-AAAAAAAA' }, t)).status, 400);
  // власний код додає подарунок за $0
  const ok = await call('POST', '/orders', { carId: cars[0].id, promoCode: reward.code.toLowerCase() }, t);
  assert.equal(ok.status, 201);
  assert.ok(ok.data.accessories.some((a) => a.id === 'gift-enot' && a.price === 0));
  assert.equal(ok.data.promoCode, reward.code);
  // повторно — ні
  const again = await call('POST', '/orders/preview', { carId: cars[1].id, promoCode: reward.code }, t);
  assert.equal(again.status, 409);
  assert.equal((await call('GET', '/orders/reward', null, t)).data.used, true);
});

test('згода на обробку персональних даних: обовʼязкова, з датою; видалення акаунта знеособлює дані', async () => {
  const no = await call('POST', '/auth/register', { name: 'Без Згоди', email: 'noconsent@ex.ua', password: 'secret1' });
  assert.equal(no.status, 400);
  assert.ok(no.data.errors.consent);
  const reg = await call('POST', '/auth/register', { name: 'Зі Згодою', email: 'consent@ex.ua', password: 'secret1', consent: true });
  assert.equal(reg.status, 201);
  assert.ok(reg.data.user.consentAt);
  assert.equal(reg.data.user.consentVersion, '2026-11');
  const token = reg.data.token;
  const del = await call('DELETE', '/auth/me', null, token);
  assert.equal(del.status, 204);
  const u = db.users.findOne((x) => x.id === reg.data.user.id);
  assert.equal(u.name, 'Видалений користувач');
  assert.equal(u.consentAt, null);
  assert.ok(u.email.endsWith('@autohub.invalid'));
  assert.equal((await call('POST', '/auth/login', { email: 'consent@ex.ua', password: 'secret1' })).status, 401);
});

test('POST /cars/recommend: підбір авто за відповідями', async () => {
  const { status, data } = await call('POST', '/cars/recommend', { purpose: 'family', budget: 40000, condition: 'any', transmission: 'automatic', fuel: 'any', people: 'big', priority: 'price' });
  assert.equal(status, 200);
  assert.ok(data.items.length > 0 && data.items.length <= 6);
  assert.ok(data.items.every((c) => c.price <= 40000 * 1.05 && c.status === 'available' && c.match >= 0 && c.match <= 100));
  assert.ok(data.items.every((c, i, a) => i === 0 || a[i - 1].match >= c.match), 'відсортовано за відповідністю');
  assert.match(data.understood, /для сім’ї/);
});
