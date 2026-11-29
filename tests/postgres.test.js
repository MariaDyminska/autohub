import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// Повний цикл роботи з PostgreSQL на вбудованому рушії PGlite (справжній PostgreSQL у WebAssembly)
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'autohub-pg-'));
const url = `pglite://${dir}`;
process.env.DATABASE_URL = url;
const { db, createDb } = await import('../server/db/store.js');
const { seedDatabase } = await import('../server/db/seed.js');
const { createApp } = await import('../server/index.js');

after(() => fs.rmSync(dir, { recursive: true, force: true }));

test('PostgreSQL: демо-дані, запис через API і повторне завантаження з БД', async () => {
  await db.init();
  assert.equal(db.kind, 'postgres');
  assert.ok(db.isEmpty());
  seedDatabase();
  await db.flush();

  const server = createApp().listen(0);
  await new Promise((r) => server.once('listening', r));
  const base = `http://127.0.0.1:${server.address().port}/api`;
  const post = (u, body, token) =>
    fetch(base + u, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(body) });

  const health = await (await fetch(`${base}/health`)).json();
  assert.equal(health.storage, 'postgres');
  const reg = await post('/auth/register', { name: 'Петро Іваненко', email: 'petro@ex.ua', password: 'secret1', consent: true });
  assert.equal(reg.status, 201);
  const { token } = await reg.json();
  const car = db.cars.findOne((c) => c.status === 'available');
  const order = await post('/orders', { carId: car.id, payment: 'cash', accessoryIds: [] }, token);
  assert.equal(order.status, 201);
  const created = await order.json();
  server.close();

  const counts = { users: db.users.all().length, cars: db.cars.all().length, orders: db.orders.all().length };
  await db.close();

  // Нове підключення бачить усі зміни, записані попереднім процесом
  const db2 = createDb({ databaseUrl: url });
  await db2.init();
  assert.equal(db2.users.all().length, counts.users);
  assert.equal(db2.cars.all().length, counts.cars);
  assert.equal(db2.orders.all().length, counts.orders);
  assert.ok(db2.users.findOne((u) => u.email === 'petro@ex.ua'));
  const saved = db2.orders.getById(created.id);
  assert.equal(saved.number, created.number);
  assert.equal(saved.carId, car.id);
  assert.equal(saved.payment, 'cash');
  assert.ok(db2.settings.get().usdRate > 0);
  await db2.close();
});
