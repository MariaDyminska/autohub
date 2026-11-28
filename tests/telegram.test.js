import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'autohub-tg-'));
process.env.DATA_DIR = dir;
process.env.DATABASE_URL = '';
const { db } = await import('../server/db/store.js');
const { seedDatabase } = await import('../server/db/seed.js');
const { createApp } = await import('../server/index.js');
const tg = await import('../server/services/telegram.js');
const { parseQuery, matchCars } = await import('../server/services/textSearch.js');

/** Імітація Telegram Bot API: запам'ятовує всі виклики. */
const calls = [];
const fakeFetch = async (url, init) => {
  const method = url.split('/').pop();
  const body = init?.body ? JSON.parse(init.body) : {};
  calls.push({ method, body });
  const result = method === 'getMe' ? { id: 1, username: 'autohub_test_bot' } : method === 'getUpdates' ? [] : { message_id: calls.length };
  return { status: 200, json: async () => ({ ok: true, result }) };
};
const sent = (chatId) => calls.filter((c) => ['sendMessage', 'sendPhoto'].includes(c.method) && c.body.chat_id === chatId).map((c) => c.body.text || c.body.caption);
const msg = (chatId, text) => ({ update_id: Date.now(), message: { chat: { id: chatId }, from: { username: 'tester' }, text } });

let server;
let base;
const bot = new tg.TelegramBot({ token: 'TEST', siteUrl: 'https://autohub.example.com', fetchImpl: fakeFetch, log: { log() {}, warn() {}, error() {} } });

before(async () => {
  seedDatabase();
  bot.username = (await bot.api('getMe')).username;
  tg.setBot(bot);
  server = createApp().listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}/api`;
});
after(async () => {
  server?.close();
  tg.setBot(null);
  await db.close();
  fs.rmSync(dir, { recursive: true, force: true });
});

const call = async (method, url, body, token) => {
  const res = await fetch(base + url, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: res.status, data: res.status === 204 ? null : await res.json() };
};

test('розбір запиту природною мовою', () => {
  const brands = db.brands.all();
  const f = parseQuery('кросовер тойота на автоматі до 35 тис не старше 2020', brands);
  assert.equal(f.bodyType, 'suv');
  assert.equal(f.transmission, 'automatic');
  assert.equal(f.priceMax, 35000);
  assert.equal(f.yearMin, 2020);
  assert.deepEqual(f.brandIds, [brands.find((b) => b.name === 'Toyota').id]);
  assert.equal(parseQuery('шкода октавія до 25k', brands).priceMax, 25000);
  assert.ok(parseQuery('шкода октавія', brands).modelIds?.length === 1);
  const cars = [{ brandId: 'a', price: 100, year: 2021, isNew: true }, { brandId: 'b', price: 300, year: 2015, isNew: false }];
  assert.equal(matchCars(cars, { priceMax: 200 }).length, 1);
  assert.equal(matchCars(cars, { condition: 'used' })[0].brandId, 'b');
});

test('прив\'язка акаунта через посилання з кабінету і сповіщення про замовлення', async () => {
  const login = await call('POST', '/auth/login', { email: 'user@autohub.ua', password: 'user123' });
  const token = login.data.token;
  const manager = await call('POST', '/auth/login', { email: 'manager@autohub.ua', password: 'admin123' });

  const status = await call('GET', '/telegram/status');
  assert.deepEqual(status.data, { enabled: true, botUsername: 'autohub_test_bot' });

  // клієнт отримує посилання і «натискає» Start у боті
  const link = await call('POST', '/telegram/link', null, token);
  const code = link.data.url.split('start=')[1];
  assert.match(link.data.url, /^https:\/\/t\.me\/autohub_test_bot\?start=[0-9a-f]{24}$/);
  await bot.handleUpdate(msg(111, `/start ${code}`));
  assert.match(sent(111).at(-1), /акаунт AutoHub підключено/);
  assert.equal((await call('GET', '/auth/me', null, token)).data.user.telegramLinked, true);
  // повторне використання коду не працює
  await bot.handleUpdate(msg(999, `/start ${code}`));
  assert.match(sent(999).at(-1), /недійсне/);

  // менеджер теж підключається
  const mlink = await call('POST', '/telegram/link', null, manager.data.token);
  await bot.handleUpdate(msg(222, `/start ${mlink.data.url.split('start=')[1]}`));

  // замовлення → повідомлення клієнту й менеджеру
  const car = db.cars.findOne((c) => c.status === 'available' && !db.orders.findOne((o) => o.carId === c.id));
  const order = await call('POST', '/orders', { carId: car.id, payment: 'cash', accessoryIds: [] }, token);
  assert.equal(order.status, 201);
  await new Promise((r) => setTimeout(r, 50));
  assert.ok(sent(111).some((t) => t.includes(order.data.number) && t.includes('прийнято')));
  assert.ok(sent(222).some((t) => t.includes('Нове замовлення') && t.includes(order.data.number)));

  // менеджер підтверджує → клієнт бачить статус
  await call('PATCH', `/admin/orders/${order.data.id}/status`, { status: 'confirmed' }, manager.data.token);
  await new Promise((r) => setTimeout(r, 50));
  assert.ok(sent(111).some((t) => t.includes(order.data.number) && t.includes('підтверджено')));

  // /my показує активне замовлення
  await bot.handleUpdate(msg(111, '/my'));
  assert.match(sent(111).at(-1), new RegExp(order.data.number));
});

test('пошук у боті надсилає картки авто з кнопкою на сайт', async () => {
  const before = calls.length;
  await bot.handleUpdate(msg(333, 'кросовер до 40 тис'));
  const replies = calls.slice(before).filter((c) => c.body.chat_id === 333);
  assert.match(replies[0].body.text, /кросовер · до \$40 000/);
  assert.ok(replies.length >= 2);
  const card = replies[1];
  assert.match(card.body.reply_markup.inline_keyboard[0][0].url, /^https:\/\/autohub\.example\.com\/cars\//);
  await bot.handleUpdate(msg(333, 'ммм'));
  assert.match(sent(333).at(-1), /Не зрозумів/);
});

test('нагадування про тест-драйв за добу надсилається один раз', async () => {
  const user = db.users.findOne((u) => u.email === 'user@autohub.ua');
  const car = db.cars.findOne((c) => c.status === 'available');
  const now = new Date();
  const start = new Date(now.getTime() + 5 * 3600000);
  const pad = (n) => String(n).padStart(2, '0');
  const t = db.testDrives.insert({
    carId: car.id,
    userId: user.id,
    date: `${start.getFullYear()}-${pad(start.getMonth() + 1)}-${pad(start.getDate())}`,
    time: `${pad(start.getHours())}:00`,
    status: 'booked',
  });
  const first = await tg.sendTestDriveReminders(now);
  assert.ok(first >= 1);
  assert.ok(sent(111).some((m) => m.includes('Нагадування') && m.includes(t.time)));
  assert.equal(await tg.sendTestDriveReminders(now), 0);
});
