import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { config } from '../config.js';
import { MODELS, TABLES, column, dependentsOf, fromRow, migrationSql, schemaSql, selectSql, tableFor, toRow, upsertSql, insertManySql } from './schema.js';

/**
 * Шар зберігання даних AutoHub.
 *
 * Маршрути працюють з колекціями (users, brands, cars, ...) через однаковий
 * інтерфейс: all / find / findOne / getById / insert / update / remove.
 * Дані колекції тримаються в оперативній пам'яті (швидкі вибірки, фільтри,
 * сортування), а кожна зміна одразу записується в базу даних (write-through).
 *
 * Сховища (схема таблиць однакова — server/db/schema.js):
 *  1) PostgreSQL — якщо задано DATABASE_URL (хмарна БД Neon для Render);
 *  2) SQLite — за замовчуванням локально: файл server/data/autohub.db,
 *     який можна відкрити в DB Browser for SQLite;
 *  3) JSON-файли — резервний режим для Node.js без вбудованого модуля node:sqlite.
 */

export const COLLECTIONS = ['users', 'brands', 'cars', 'testDrives', 'orders', 'valuations', 'creditPrograms', 'accessories'];

// node:sqlite у Node 22–24 ще позначений як експериментальний: прибираємо зайве попередження
const defaultWarning = process.listeners('warning');
process.removeAllListeners('warning');
process.on('warning', (w) => {
  if (w.name === 'ExperimentalWarning' && /SQLite/i.test(w.message)) return;
  if (defaultWarning.length) defaultWarning.forEach((l) => l(w));
  else console.warn(w);
});

// ---------------------------------------------------------------- JSON-файли
class FileBackend {
  constructor(dir) {
    this.dir = dir;
    this.kind = 'json';
    this.label = `JSON-файли (${dir})`;
  }

  async init() {
    fs.mkdirSync(this.dir, { recursive: true });
  }

  file(name) {
    return path.join(this.dir, `${name}.json`);
  }

  read(name, fallback) {
    const file = this.file(name);
    if (!fs.existsSync(file)) return fallback;
    const raw = fs.readFileSync(file, 'utf8');
    return raw.trim() ? JSON.parse(raw) : fallback;
  }

  /** Атомарний запис: спочатку тимчасовий файл, потім перейменування. */
  write(name, value) {
    fs.mkdirSync(this.dir, { recursive: true });
    const tmp = `${this.file(name)}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(value, null, 2), 'utf8');
    fs.renameSync(tmp, this.file(name));
  }

  saveItem(collection) {
    this.write(collection.name, collection.items);
  }

  deleteItem(collection) {
    this.write(collection.name, collection.items);
  }

  saveCollection(collection) {
    this.write(collection.name, collection.items);
  }

  saveSettings(value) {
    this.write('settings', value);
  }

  async flush() {}

  async close() {}
}

// ---------------------------------------------------------------- SQL (SQLite / PostgreSQL)

/** Підключення до PostgreSQL: pg (сервер) або PGlite (вбудований PostgreSQL для автотестів). */
async function connectPostgres(url) {
  if (url.startsWith('pglite:')) {
    const { PGlite } = await import('@electric-sql/pglite');
    const dir = url.replace(/^pglite:(\/\/)?/, '');
    const pg = new PGlite(dir && dir !== 'memory' ? dir : undefined);
    return {
      query: (sql, params) => pg.query(sql, params),
      exec: (sql) => pg.exec(sql),
      transaction: (fn) => pg.transaction((tx) => fn((sql, params) => tx.query(sql, params))),
      close: () => pg.close(),
    };
  }
  const { default: pgLib } = await import('pg');
  // Neon додає до рядка підключення channel_binding=require — драйверу pg цей параметр не потрібен
  const clean = new URL(url);
  clean.searchParams.delete('channel_binding');
  const pool = new pgLib.Pool({ connectionString: clean.toString(), max: 5 });
  return {
    query: (sql, params) => pool.query(sql, params),
    exec: (sql) => pool.query(sql),
    async transaction(fn) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const result = await fn((sql, params) => client.query(sql, params));
        await client.query('COMMIT');
        return result;
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      } finally {
        client.release();
      }
    },
    close: () => pool.end(),
  };
}

/** Підключення до файлу SQLite через вбудований модуль Node.js node:sqlite. */
function connectSqlite(file, DatabaseSync) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec('PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL;');
  const run = (sql, params = []) => db.prepare(sql).run(...params);
  return {
    query: (sql, params = []) => ({ rows: db.prepare(sql).all(...params) }),
    exec: (sql) => db.exec(sql),
    transaction(fn) {
      db.exec('BEGIN');
      try {
        const r = fn((sql, params) => run(sql, params));
        db.exec('COMMIT');
        return r;
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      }
    },
    close: () => db.close(),
  };
}

class SqlBackend {
  constructor({ dialect, url, file, DatabaseSync }) {
    this.dialect = dialect; // 'postgres' | 'sqlite'
    this.kind = dialect;
    this.url = url;
    this.file = file;
    this.DatabaseSync = DatabaseSync;
    this.label = dialect === 'sqlite' ? `SQLite (${file})` : 'PostgreSQL';
    this.queue = Promise.resolve();
    this.cache = new Map();
    this.settingsValue = {};
  }

  async init() {
    if (this.dialect === 'sqlite') return this.initSqlite();
    this.conn = await connectPostgres(this.url);
    await this.conn.exec(schemaSql(this.dialect));
    for (const sql of migrationSql(this.dialect)) await this.conn.exec(sql);
    return this.loadAll((sql) => Promise.resolve(this.conn.query(sql)).then((r) => r.rows));
  }

  /** SQLite працює синхронно, тому може підключатися «на вимогу» (зокрема в автотестах). */
  initSqlite() {
    if (this.conn) this.conn.close();
    this.conn = connectSqlite(this.file, this.DatabaseSync);
    this.conn.exec(schemaSql('sqlite'));
    const existing = Object.fromEntries(TABLES.map((t) => [t.name, new Set(this.conn.query(`PRAGMA table_info(${t.name})`).rows.map((r) => r.name))]));
    for (const sql of migrationSql('sqlite', existing)) this.conn.exec(sql);
    this.loadAllSync((sql) => this.conn.query(sql).rows);
  }

  ensure() {
    if (!this.conn && this.dialect === 'sqlite') this.initSqlite();
  }

  loadAllSync(q) {
    this.fill(q(selectSql(MODELS, this.dialect, ' ORDER BY brand_id, position')), (name) => q(selectSql(tableFor(name), this.dialect, ' ORDER BY created_at, id')), q("SELECT value FROM settings WHERE key = 'app'"));
  }

  async loadAll(q) {
    const models = await q(selectSql(MODELS, this.dialect, ' ORDER BY brand_id, position'));
    const rows = {};
    for (const name of COLLECTIONS) rows[name] = await q(selectSql(tableFor(name), this.dialect, ' ORDER BY created_at, id'));
    this.fill(models, (name) => rows[name], await q("SELECT value FROM settings WHERE key = 'app'"));
  }

  /** Заповнює кеш колекцій з рядків таблиць; моделі вкладаються в марки. */
  fill(modelRows, rowsOf, settingsRows) {
    const models = modelRows.map((r) => {
      const { brandId, position, ...model } = fromRow(MODELS, r);
      return { brandId, model };
    });
    for (const name of COLLECTIONS) {
      const table = tableFor(name);
      let items = rowsOf(name).map((r) => fromRow(table, r));
      if (name === 'brands') items = items.map((b) => ({ ...b, models: models.filter((m) => m.brandId === b.id).map((m) => m.model) }));
      this.cache.set(name, items);
    }
    const v = settingsRows[0]?.value;
    this.settingsValue = typeof v === 'string' ? JSON.parse(v) : v || {};
  }

  read(name, fallback) {
    this.ensure();
    if (name === 'settings') return this.settingsValue;
    return this.cache.get(name) ?? fallback;
  }

  p(i) {
    return this.dialect === 'sqlite' ? '?' : `$${i}`;
  }

  /**
   * Виконує набір SQL-операцій в одній транзакції.
   * SQLite — одразу (синхронно); PostgreSQL — через чергу, щоб зберегти порядок змін.
   */
  run(statements) {
    this.ensure();
    if (this.dialect === 'sqlite') {
      this.conn.transaction((exec) => statements.forEach(([sql, params]) => exec(sql, params)));
      return;
    }
    this.queue = this.queue
      .then(() => this.conn.transaction(async (exec) => {
        for (const [sql, params] of statements) await exec(sql, params);
      }))
      .catch((err) => console.error('Помилка запису в PostgreSQL:', err.message));
  }

  /** Оператори запису одного об'єкта (для марки — ще й її моделей). */
  itemStatements(table, item) {
    const statements = [[upsertSql(table, this.dialect), toRow(table, item, this.dialect)]];
    if (table.name === 'brands') {
      // марка → видалення моделей, яких більше немає → вставка/оновлення решти моделей
      const models = item.models || [];
      const ids = models.map((m) => m.id);
      const keep = ids.length ? ` AND id NOT IN (${ids.map((_, i) => this.p(i + 2)).join(', ')})` : '';
      statements.push([`DELETE FROM models WHERE brand_id = ${this.p(1)}${keep}`, [item.id, ...ids]]);
      models.forEach((m, position) => {
        statements.push([upsertSql(MODELS, this.dialect), toRow(MODELS, { ...m, brandId: item.id, position }, this.dialect)]);
      });
    }
    return statements;
  }

  saveItem(collection, item) {
    this.run(this.itemStatements(tableFor(collection.name), structuredClone(item)));
  }

  deleteItem(collection, id) {
    this.run([[`DELETE FROM ${tableFor(collection.name).name} WHERE id = ${this.p(1)}`, [id]]]);
  }

  /** Повна заміна колекції (демо-дані): спершу видаляються залежні таблиці, потім сама таблиця. */
  saveCollection(collection) {
    const table = tableFor(collection.name);
    const statements = [...dependentsOf(table.name), table.name].map((t) => [`DELETE FROM ${t}`, []]);
    const items = structuredClone(collection.items);
    if (table.name === 'brands') {
      for (const item of items) statements.push(...this.itemStatements(table, item).filter(([sql]) => !sql.startsWith('DELETE')));
    } else {
      // пакетами по BATCH рядків — один INSERT на пакет
      const BATCH = 200;
      for (let i = 0; i < items.length; i += BATCH) {
        const chunk = items.slice(i, i + BATCH);
        statements.push([insertManySql(table, chunk.length, this.dialect), chunk.flatMap((item) => toRow(table, item, this.dialect))]);
      }
    }
    this.run(statements);
  }

  saveSettings(value) {
    this.settingsValue = value;
    const cast = this.dialect === 'sqlite' ? '?' : '$1::jsonb';
    this.run([[`INSERT INTO settings (key, value) VALUES ('app', ${cast}) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`, [JSON.stringify(value)]]]);
  }

  async flush() {
    await this.queue;
  }

  async close() {
    await this.flush();
    await this.conn?.close();
  }
}

// ---------------------------------------------------------------- Колекції
class Collection {
  constructor(name, backend) {
    this.name = name;
    this.backend = backend;
    this.items = null;
  }

  load() {
    if (!this.items) this.items = this.backend.read(this.name, []);
    return this.items;
  }

  all() {
    return this.load();
  }

  find(predicate) {
    return this.load().filter(predicate);
  }

  findOne(predicate) {
    return this.load().find(predicate) || null;
  }

  getById(id) {
    return this.findOne((item) => item.id === id);
  }

  insert(data) {
    const now = new Date().toISOString();
    const item = { id: crypto.randomUUID(), createdAt: now, updatedAt: now, ...data };
    this.backend.saveItem(this, item);
    this.load().push(item);
    return item;
  }

  update(id, patch) {
    const items = this.load();
    const index = items.findIndex((item) => item.id === id);
    if (index === -1) return null;
    const next = { ...items[index], ...patch, id, updatedAt: new Date().toISOString() };
    this.backend.saveItem(this, next);
    items[index] = next;
    return next;
  }

  remove(id) {
    const items = this.load();
    const index = items.findIndex((item) => item.id === id);
    if (index === -1) return false;
    this.backend.deleteItem(this, id);
    items.splice(index, 1);
    return true;
  }

  replaceAll(items) {
    this.items = items;
    this.backend.saveCollection(this);
  }
}

/** Налаштування системи зберігаються як один об'єкт. */
class SettingsStore {
  constructor(backend) {
    this.backend = backend;
    this.value = null;
  }

  get() {
    if (!this.value) this.value = this.backend.read('settings', {});
    return this.value;
  }

  set(value) {
    this.value = value;
    this.backend.saveSettings(value);
    return value;
  }
}

/** Вбудований SQLite Node.js (22.5+); у старших версіях — null і резервний JSON-режим. */
async function loadSqlite() {
  try {
    const mod = await import('node:sqlite');
    return mod.DatabaseSync;
  } catch {
    return null;
  }
}
const DatabaseSync = await loadSqlite();

export function createDb({ databaseUrl = config.databaseUrl, dataDir = config.dataDir, storage = config.storage } = {}) {
  let backend;
  if (databaseUrl) backend = new SqlBackend({ dialect: 'postgres', url: databaseUrl });
  else if (storage !== 'json' && DatabaseSync) backend = new SqlBackend({ dialect: 'sqlite', file: path.join(dataDir, 'autohub.db'), DatabaseSync });
  else backend = new FileBackend(dataDir);

  const db = {
    kind: backend.kind,
    label: backend.label,
    settings: new SettingsStore(backend),
    /** Підключення до сховища, створення таблиць і завантаження даних у пам'ять. */
    async init() {
      await backend.init();
      for (const name of COLLECTIONS) db[name].items = null;
      db.settings.value = null;
    },
    isEmpty() {
      return db.users.all().length === 0;
    },
    /** Очікує, доки всі зміни будуть записані (актуально для PostgreSQL). */
    flush: () => backend.flush(),
    close: () => backend.close(),
  };
  for (const name of COLLECTIONS) db[name] = new Collection(name, backend);
  return db;
}

export const db = createDb();
export { TABLES, column };
