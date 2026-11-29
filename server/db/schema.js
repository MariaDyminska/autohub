/**
 * Реляційна схема бази даних PostgreSQL системи AutoHub.
 *
 * Кожна колекція застосунку зберігається в окремій таблиці з типізованими колонками,
 * первинними й зовнішніми ключами та обмеженнями CHECK. Моделі авто винесено
 * в окрему таблицю models (зв'язок 1:N з brands). Вкладені знімки, які не мають
 * змінюватися разом із довідниками (склад обладнання і умови кредиту в замовленні,
 * історія статусів, параметри оцінки), зберігаються в колонках типу JSONB.
 * Колонка extra (JSONB) зберігає поля, яких немає в схемі, щоб нові властивості
 * не губилися до оновлення схеми.
 *
 * Опис колонки: [поле в застосунку, SQL-тип і обмеження (PostgreSQL)].
 * Для SQLite типи автоматично зводяться до TEXT / INTEGER / REAL (функція typeFor).
 */

const BODY = "'sedan','suv','hatchback','wagon','coupe'";
const FUEL = "'petrol','diesel','gas','hybrid','electric'";

export const TABLES = [
  {
    name: 'brands',
    collection: 'brands',
    columns: [
      ['id', 'TEXT PRIMARY KEY'],
      ['name', 'TEXT NOT NULL UNIQUE'],
      ['country', 'TEXT'],
      ['marketCoef', 'DOUBLE PRECISION NOT NULL DEFAULT 1 CHECK (market_coef > 0)'],
      ['createdAt', 'TIMESTAMPTZ NOT NULL DEFAULT now()'],
      ['updatedAt', 'TIMESTAMPTZ NOT NULL DEFAULT now()'],
    ],
  },
  {
    // моделі в застосунку зберігаються масивом brand.models
    name: 'models',
    columns: [
      ['id', 'TEXT PRIMARY KEY'],
      ['brandId', 'TEXT NOT NULL REFERENCES brands(id) ON DELETE CASCADE'],
      ['position', 'INTEGER NOT NULL DEFAULT 0'],
      ['name', 'TEXT NOT NULL'],
      ['bodyType', `TEXT NOT NULL CHECK (body_type IN (${BODY}))`],
      ['basePrice', 'INTEGER NOT NULL CHECK (base_price > 0)'],
      ['power', 'INTEGER'],
      ['wiki', 'TEXT'],
      ['photoUrl', 'TEXT'],
      ['photoThumb', 'TEXT'],
      ['photoSource', 'TEXT'],
    ],
    indexes: ['CREATE INDEX IF NOT EXISTS models_brand_idx ON models(brand_id)'],
  },
  {
    name: 'users',
    collection: 'users',
    columns: [
      ['id', 'TEXT PRIMARY KEY'],
      ['name', 'TEXT NOT NULL'],
      ['email', 'TEXT NOT NULL UNIQUE'],
      ['phone', 'TEXT'],
      ['role', "TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user','admin'))"],
      ['blocked', 'BOOLEAN NOT NULL DEFAULT false'],
      ['passwordHash', 'TEXT NOT NULL'],
      ['telegramChatId', 'BIGINT UNIQUE'],
      ['telegramUsername', 'TEXT'],
      ['telegramLinkCode', 'TEXT UNIQUE'],
      ['telegramLinkExpires', 'TIMESTAMPTZ'],
      // згода на обробку персональних даних (Закон України «Про захист персональних даних», ст. 11)
      ['consentAt', 'TIMESTAMPTZ'],
      ['consentVersion', 'TEXT'],
      ['createdAt', 'TIMESTAMPTZ NOT NULL DEFAULT now()'],
      ['updatedAt', 'TIMESTAMPTZ NOT NULL DEFAULT now()'],
    ],
  },
  {
    name: 'credit_programs',
    collection: 'creditPrograms',
    columns: [
      ['id', 'TEXT PRIMARY KEY'],
      ['bank', 'TEXT NOT NULL'],
      ['name', 'TEXT NOT NULL'],
      ['rate', 'DOUBLE PRECISION NOT NULL CHECK (rate >= 0)'],
      ['minDownPct', 'DOUBLE PRECISION NOT NULL DEFAULT 0'],
      ['maxTermMonths', 'INTEGER NOT NULL CHECK (max_term_months > 0)'],
      ['commissionPct', 'DOUBLE PRECISION NOT NULL DEFAULT 0'],
      ['minAmount', 'INTEGER NOT NULL DEFAULT 0'],
      ['active', 'BOOLEAN NOT NULL DEFAULT true'],
      ['createdAt', 'TIMESTAMPTZ NOT NULL DEFAULT now()'],
      ['updatedAt', 'TIMESTAMPTZ NOT NULL DEFAULT now()'],
    ],
  },
  {
    name: 'accessories',
    collection: 'accessories',
    columns: [
      ['id', 'TEXT PRIMARY KEY'],
      ['name', 'TEXT NOT NULL'],
      ['price', 'INTEGER NOT NULL CHECK (price >= 0)'],
      ['category', 'TEXT'],
      ['active', 'BOOLEAN NOT NULL DEFAULT true'],
      ['createdAt', 'TIMESTAMPTZ NOT NULL DEFAULT now()'],
      ['updatedAt', 'TIMESTAMPTZ NOT NULL DEFAULT now()'],
    ],
  },
  {
    name: 'cars',
    collection: 'cars',
    columns: [
      ['id', 'TEXT PRIMARY KEY'],
      ['brandId', 'TEXT NOT NULL REFERENCES brands(id)'],
      ['modelId', 'TEXT NOT NULL REFERENCES models(id)'],
      ['isNew', 'BOOLEAN NOT NULL DEFAULT false'],
      ['trim', 'TEXT'],
      ['year', 'INTEGER NOT NULL CHECK (year BETWEEN 1950 AND 2100)'],
      ['mileage', 'DOUBLE PRECISION NOT NULL DEFAULT 0 CHECK (mileage >= 0)'],
      ['fuel', `TEXT NOT NULL CHECK (fuel IN (${FUEL}))`],
      ['engine', 'DOUBLE PRECISION'],
      ['power', 'INTEGER'],
      ['transmission', "TEXT NOT NULL CHECK (transmission IN ('automatic','manual'))"],
      ['color', 'TEXT'],
      ['condition', 'TEXT'],
      ['accidents', 'TEXT'],
      ['owners', 'INTEGER NOT NULL DEFAULT 0'],
      ['options', "JSONB NOT NULL DEFAULT '[]'"],
      ['vin', 'TEXT'],
      ['price', 'INTEGER NOT NULL CHECK (price > 0)'],
      ['description', 'TEXT'],
      ['status', "TEXT NOT NULL DEFAULT 'available' CHECK (status IN ('available','reserved','sold'))"],
      ['views', 'INTEGER NOT NULL DEFAULT 0'],
      ['photos', "JSONB NOT NULL DEFAULT '[]'"],
      ['soldAt', 'TIMESTAMPTZ'],
      ['soldTo', 'TEXT REFERENCES users(id)'],
      ['createdAt', 'TIMESTAMPTZ NOT NULL DEFAULT now()'],
      ['updatedAt', 'TIMESTAMPTZ NOT NULL DEFAULT now()'],
    ],
    indexes: [
      'CREATE INDEX IF NOT EXISTS cars_brand_idx ON cars(brand_id)',
      'CREATE INDEX IF NOT EXISTS cars_model_idx ON cars(model_id)',
      'CREATE INDEX IF NOT EXISTS cars_status_price_idx ON cars(status, price)',
    ],
  },
  {
    name: 'orders',
    collection: 'orders',
    columns: [
      ['id', 'TEXT PRIMARY KEY'],
      ['number', 'TEXT NOT NULL UNIQUE'],
      ['carId', 'TEXT NOT NULL REFERENCES cars(id)'],
      ['userId', 'TEXT NOT NULL REFERENCES users(id)'],
      ['status', "TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new','confirmed','paid','completed','cancelled'))"],
      ['payment', "TEXT NOT NULL CHECK (payment IN ('cash','credit'))"],
      ['carPrice', 'DOUBLE PRECISION NOT NULL'],
      ['accessories', "JSONB NOT NULL DEFAULT '[]'"],
      ['accessoriesTotal', 'DOUBLE PRECISION NOT NULL DEFAULT 0'],
      ['tradeIn', 'DOUBLE PRECISION NOT NULL DEFAULT 0'],
      ['credit', 'JSONB'],
      ['total', 'DOUBLE PRECISION NOT NULL'],
      ['toPay', 'DOUBLE PRECISION NOT NULL'],
      ['toPayUah', 'DOUBLE PRECISION'],
      ['comment', 'TEXT'],
      ['history', "JSONB NOT NULL DEFAULT '[]'"],
      ['reservedUntil', 'TIMESTAMPTZ'],
      ['completedAt', 'TIMESTAMPTZ'],
      ['createdAt', 'TIMESTAMPTZ NOT NULL DEFAULT now()'],
      ['updatedAt', 'TIMESTAMPTZ NOT NULL DEFAULT now()'],
    ],
    indexes: [
      'CREATE INDEX IF NOT EXISTS orders_user_idx ON orders(user_id)',
      'CREATE INDEX IF NOT EXISTS orders_car_idx ON orders(car_id)',
      'CREATE INDEX IF NOT EXISTS orders_status_idx ON orders(status)',
    ],
  },
  {
    name: 'test_drives',
    collection: 'testDrives',
    columns: [
      ['id', 'TEXT PRIMARY KEY'],
      ['carId', 'TEXT NOT NULL REFERENCES cars(id) ON DELETE CASCADE'],
      ['userId', 'TEXT NOT NULL REFERENCES users(id)'],
      ['date', 'DATE NOT NULL'],
      ['time', "TEXT NOT NULL CHECK (time LIKE '__:__')"],
      ['comment', 'TEXT'],
      ['status', "TEXT NOT NULL DEFAULT 'booked' CHECK (status IN ('booked','completed','cancelled','noshow'))"],
      ['remindedAt', 'TIMESTAMPTZ'],
      ['createdAt', 'TIMESTAMPTZ NOT NULL DEFAULT now()'],
      ['updatedAt', 'TIMESTAMPTZ NOT NULL DEFAULT now()'],
    ],
    indexes: [
      'CREATE INDEX IF NOT EXISTS test_drives_car_date_idx ON test_drives(car_id, date)',
      'CREATE INDEX IF NOT EXISTS test_drives_user_idx ON test_drives(user_id)',
    ],
  },
  {
    name: 'valuations',
    collection: 'valuations',
    columns: [
      ['id', 'TEXT PRIMARY KEY'],
      ['userId', 'TEXT REFERENCES users(id)'],
      ['title', 'TEXT'],
      ['bodyType', 'TEXT'],
      ['input', "JSONB NOT NULL DEFAULT '{}'"],
      ['result', "JSONB NOT NULL DEFAULT '{}'"],
      ['createdAt', 'TIMESTAMPTZ NOT NULL DEFAULT now()'],
      ['updatedAt', 'TIMESTAMPTZ NOT NULL DEFAULT now()'],
    ],
    indexes: ['CREATE INDEX IF NOT EXISTS valuations_user_idx ON valuations(user_id)'],
  },
];

/** camelCase → snake_case: brandId → brand_id */
export const column = (field) => field.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);

/** Вид перетворення значення за SQL-типом колонки. */
export function kindOf(type) {
  if (type.startsWith('JSONB')) return 'json';
  if (type.startsWith('TIMESTAMPTZ')) return 'ts';
  if (type.startsWith('DATE')) return 'date';
  if (type.startsWith('BIGINT')) return 'big';
  if (type.startsWith('BOOLEAN')) return 'bool';
  return '';
}

/**
 * Тип колонки для конкретної СУБД. PostgreSQL — як у схемі.
 * SQLite не має JSONB, TIMESTAMPTZ, DATE, BOOLEAN: JSON і дати зберігаються текстом
 * (ISO 8601), логічні значення — цілими 0/1; обмеження CHECK, ключі й індекси ті самі.
 */
export function typeFor(type, dialect) {
  if (dialect !== 'sqlite') return type;
  return type
    .replace(/^JSONB/, 'TEXT')
    .replace(/^TIMESTAMPTZ/, 'TEXT')
    .replace(/^DATE\b/, 'TEXT')
    .replace(/^BIGINT/, 'INTEGER')
    .replace(/^DOUBLE PRECISION/, 'REAL')
    .replace(/^BOOLEAN NOT NULL DEFAULT (true|false)/, (_, b) => `INTEGER NOT NULL DEFAULT ${b === 'true' ? 1 : 0}`)
    .replace(/^BOOLEAN/, 'INTEGER')
    .replace(/DEFAULT now\(\)/, 'DEFAULT CURRENT_TIMESTAMP');
}

/** DDL усієї схеми (таблиці в порядку залежностей + таблиця налаштувань). */
export function schemaSql(dialect = 'postgres') {
  const json = dialect === 'sqlite' ? 'TEXT' : 'JSONB';
  const parts = TABLES.map((t) => {
    const cols = t.columns.map(([field, type]) => `  ${column(field)} ${typeFor(type, dialect)}`);
    cols.push(`  extra ${json} NOT NULL DEFAULT '{}'`);
    return [`CREATE TABLE IF NOT EXISTS ${t.name} (\n${cols.join(',\n')}\n);`, ...(t.indexes || []).map((i) => `${i};`)].join('\n');
  });
  parts.push(`CREATE TABLE IF NOT EXISTS settings (\n  key TEXT PRIMARY KEY,\n  value ${json} NOT NULL\n);`);
  return parts.join('\n\n');
}

/**
 * Міграція вже створеної бази: додає колонки, яких у таблицях ще немає
 * (CREATE TABLE IF NOT EXISTS не змінює існуючу таблицю). Додаються лише колонки,
 * що можуть бути порожніми (без NOT NULL / PRIMARY KEY / UNIQUE).
 * existing — { таблиця: Set(колонок) } для SQLite; для PostgreSQL — ADD COLUMN IF NOT EXISTS.
 */
export function migrationSql(dialect, existing = null) {
  const out = [];
  for (const t of TABLES) {
    for (const [field, type] of t.columns) {
      if (/NOT NULL|PRIMARY KEY|UNIQUE|REFERENCES/.test(type)) continue;
      const col = column(field);
      if (dialect === 'sqlite') {
        if (existing?.[t.name] && !existing[t.name].has(col)) out.push(`ALTER TABLE ${t.name} ADD COLUMN ${col} ${typeFor(type, dialect)}`);
      } else {
        out.push(`ALTER TABLE ${t.name} ADD COLUMN IF NOT EXISTS ${col} ${type}`);
      }
    }
  }
  return out;
}

export const tableFor = (collection) => TABLES.find((t) => t.collection === collection);
export const MODELS = TABLES.find((t) => t.name === 'models');

/** Таблиці, які посилаються на table (прямо чи опосередковано) — у порядку видалення. */
export function dependentsOf(tableName) {
  const result = [];
  const visit = (name) => {
    for (const t of TABLES) {
      if (t.name === name || result.includes(t.name)) continue;
      if (t.columns.some(([, type]) => type.includes(`REFERENCES ${name}(`))) {
        visit(t.name);
        if (!result.includes(t.name)) result.push(t.name);
      }
    }
  };
  visit(tableName);
  return result;
}

/** Значення DEFAULT з опису колонки: '[]', 'user', 0, true, now() → поточний час. */
function defaultValue(type) {
  const m = type.match(/DEFAULT\s+('(?:[^']*)'|[\w.()-]+)/);
  if (!m) return null;
  const d = m[1];
  if (d.startsWith("'")) {
    const text = d.slice(1, -1);
    return kindOf(type) === 'json' ? JSON.parse(text) : text;
  }
  if (d === 'now()') return new Date().toISOString();
  if (d === 'true' || d === 'false') return d === 'true';
  return Number(d);
}

/** Об'єкт застосунку → значення колонок (у порядку columns) + extra. */
export function toRow(table, item, dialect) {
  const known = new Set(table.columns.map(([f]) => f));
  const values = table.columns.map(([field, type]) => {
    const kind = kindOf(type);
    let v = item[field];
    if (v === undefined || v === null) {
      // для NOT NULL-колонок підставляємо значення DEFAULT зі схеми
      if (!/NOT NULL/.test(type)) return null;
      v = defaultValue(type);
      if (v === null) return null;
    }
    if (kind === 'json') return JSON.stringify(v);
    if (kind === 'date') return String(v).slice(0, 10);
    if (kind === 'bool') return dialect === 'sqlite' ? (v ? 1 : 0) : !!v;
    if (kind === 'ts' && v === '') return null;
    return v;
  });
  const extra = {};
  for (const [k, v] of Object.entries(item)) if (!known.has(k) && k !== 'models' && v !== undefined) extra[k] = v;
  values.push(JSON.stringify(extra));
  return values;
}

/** Рядок таблиці → об'єкт застосунку. */
export function fromRow(table, row) {
  const item = {};
  for (const [field, type] of table.columns) {
    let v = row[column(field)];
    if (v === null || v === undefined) continue; // відсутні значення не додаємо, як і в JSON-режимі
    const kind = kindOf(type);
    if (kind === 'ts') v = new Date(v).toISOString();
    else if (kind === 'big') v = Number(v);
    else if (kind === 'bool') v = v === true || v === 1 || v === '1' || v === 't';
    else if (kind === 'json' && typeof v === 'string') v = JSON.parse(v);
    else if (kind === 'date' && v instanceof Date) v = v.toISOString().slice(0, 10);
    item[field] = v;
  }
  const extra = typeof row.extra === 'string' ? JSON.parse(row.extra) : row.extra || {};
  return { ...extra, ...item };
}

/** SELECT усіх колонок; DATE у PostgreSQL зводиться до рядка 'YYYY-MM-DD' без зсуву часового поясу. */
export function selectSql(table, dialect, tail = '') {
  const cols = table.columns.map(([field, type]) =>
    kindOf(type) === 'date' && dialect !== 'sqlite' ? `to_char(${column(field)}, 'YYYY-MM-DD') AS ${column(field)}` : column(field),
  );
  cols.push('extra');
  return `SELECT ${cols.join(', ')} FROM ${table.name}${tail}`;
}

/** INSERT … ON CONFLICT (id) DO UPDATE для одного рядка. */
/**
 * Пакетна вставка кількох рядків одним запитом (заповнення демо-даними, 1000+ авто).
 * Один запит на ~200 рядків замість 200 окремих — до хмарної БД це в десятки разів швидше.
 */
export function insertManySql(table, rowCount, dialect) {
  const cols = [...table.columns.map(([f]) => column(f)), 'extra'];
  const rows = [];
  for (let r = 0; r < rowCount; r += 1) {
    const params = cols.map((c, i) => {
      if (dialect === 'sqlite') return '?';
      const n = r * cols.length + i + 1;
      const type = table.columns[i]?.[1] || 'JSONB';
      return kindOf(type) === 'json' || c === 'extra' ? `$${n}::jsonb` : `$${n}`;
    });
    rows.push(`(${params.join(', ')})`);
  }
  return `INSERT INTO ${table.name} (${cols.join(', ')}) VALUES ${rows.join(', ')}`;
}

export function upsertSql(table, dialect) {
  const cols = [...table.columns.map(([f]) => column(f)), 'extra'];
  const params = cols.map((c, i) => {
    if (dialect === 'sqlite') return '?';
    const type = table.columns[i]?.[1] || 'JSONB';
    return kindOf(type) === 'json' || c === 'extra' ? `$${i + 1}::jsonb` : `$${i + 1}`;
  });
  const updates = cols.filter((c) => c !== 'id' && c !== 'created_at').map((c) => `${c} = EXCLUDED.${c}`);
  return `INSERT INTO ${table.name} (${cols.join(', ')}) VALUES (${params.join(', ')}) ON CONFLICT (id) DO UPDATE SET ${updates.join(', ')}`;
}
