import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// Реляційна схема на SQLite: таблиці, зовнішні ключі, повторне завантаження з файлу БД
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'autohub-sqlite-'));
process.env.DATA_DIR = dir;
process.env.DATABASE_URL = '';
const { db, createDb } = await import('../server/db/store.js');
const { seedDatabase } = await import('../server/db/seed.js');
// у Node.js без node:sqlite тест пропускається (система працює на JSON-файлах)
const sqlite = await import('node:sqlite').catch(() => null);
const DatabaseSync = sqlite?.DatabaseSync;

after(() => fs.rmSync(dir, { recursive: true, force: true }));

test('SQLite: реляційні таблиці, зовнішні ключі та відновлення даних з файлу', { skip: !DatabaseSync && 'node:sqlite недоступний' }, async () => {
  await db.init();
  assert.equal(db.kind, 'sqlite');
  seedDatabase();
  const brand = db.brands.all()[0];
  db.brands.update(brand.id, { models: [...brand.models, { id: 'm-test', name: 'Test', bodyType: 'sedan', basePrice: 1000, power: 100 }] });
  await db.close();

  const raw = new DatabaseSync(path.join(dir, 'autohub.db'));
  raw.exec('PRAGMA foreign_keys = ON');
  const tables = raw.prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name").all().map((r) => r.name);
  assert.deepEqual(tables, ['accessories', 'brands', 'cars', 'credit_programs', 'models', 'orders', 'settings', 'test_drives', 'users', 'valuations']);
  assert.equal(raw.prepare('SELECT count(*) AS c FROM models').get().c, 37);
  assert.equal(raw.prepare('PRAGMA foreign_key_check').all().length, 0);
  // зовнішній ключ не дає додати авто неіснуючої марки
  assert.throws(() => raw.prepare("INSERT INTO cars (id, brand_id, model_id, year, fuel, transmission, price) VALUES ('x', 'nope', 'nope', 2020, 'petrol', 'manual', 1000)").run(), /FOREIGN KEY/);
  // обмеження CHECK
  assert.throws(() => raw.prepare("UPDATE cars SET status = 'lost' WHERE rowid = 1").run(), /CHECK/);
  const joined = raw.prepare('SELECT b.name AS brand, m.name AS model, count(c.id) AS cars FROM cars c JOIN models m ON m.id = c.model_id JOIN brands b ON b.id = c.brand_id GROUP BY b.name, m.name ORDER BY cars DESC LIMIT 1').get();
  assert.ok(joined.cars >= 1);
  raw.close();

  const db2 = createDb({ dataDir: dir });
  await db2.init();
  assert.equal(db2.cars.all().length, db.cars.all().length);
  assert.equal(db2.brands.getById(brand.id).models.at(-1).id, 'm-test');
  const order = db2.orders.all().find((o) => o.payment === 'credit');
  assert.equal(typeof order.credit.monthly, 'number');
  assert.ok(Array.isArray(order.history));
  assert.equal(typeof db2.users.all()[0].blocked, 'boolean');
  assert.match(db2.testDrives.all()[0].date, /^\d{4}-\d{2}-\d{2}$/);
  assert.ok(db2.settings.get().usdRate > 0);
  await db2.close();
});
