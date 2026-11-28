-- Реляційна схема бази даних AutoHub (PostgreSQL).
-- Створюється автоматично під час першого запуску сервера (server/db/schema.js).
-- Для SQLite типи зводяться до TEXT / INTEGER / REAL, ключі й обмеження ті самі.

CREATE TABLE IF NOT EXISTS brands (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  country TEXT,
  market_coef DOUBLE PRECISION NOT NULL DEFAULT 1 CHECK (market_coef > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  extra JSONB NOT NULL DEFAULT '{}'
);

CREATE TABLE IF NOT EXISTS models (
  id TEXT PRIMARY KEY,
  brand_id TEXT NOT NULL REFERENCES brands(id) ON DELETE CASCADE,
  position INTEGER NOT NULL DEFAULT 0,
  name TEXT NOT NULL,
  body_type TEXT NOT NULL CHECK (body_type IN ('sedan','suv','hatchback','wagon','coupe')),
  base_price INTEGER NOT NULL CHECK (base_price > 0),
  power INTEGER,
  wiki TEXT,
  photo_url TEXT,
  photo_thumb TEXT,
  photo_source TEXT,
  extra JSONB NOT NULL DEFAULT '{}'
);
CREATE INDEX IF NOT EXISTS models_brand_idx ON models(brand_id);

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  phone TEXT,
  role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user','admin')),
  blocked BOOLEAN NOT NULL DEFAULT false,
  password_hash TEXT NOT NULL,
  telegram_chat_id BIGINT UNIQUE,
  telegram_username TEXT,
  telegram_link_code TEXT UNIQUE,
  telegram_link_expires TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  extra JSONB NOT NULL DEFAULT '{}'
);

CREATE TABLE IF NOT EXISTS credit_programs (
  id TEXT PRIMARY KEY,
  bank TEXT NOT NULL,
  name TEXT NOT NULL,
  rate DOUBLE PRECISION NOT NULL CHECK (rate >= 0),
  min_down_pct DOUBLE PRECISION NOT NULL DEFAULT 0,
  max_term_months INTEGER NOT NULL CHECK (max_term_months > 0),
  commission_pct DOUBLE PRECISION NOT NULL DEFAULT 0,
  min_amount INTEGER NOT NULL DEFAULT 0,
  active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  extra JSONB NOT NULL DEFAULT '{}'
);

CREATE TABLE IF NOT EXISTS accessories (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  price INTEGER NOT NULL CHECK (price >= 0),
  category TEXT,
  active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  extra JSONB NOT NULL DEFAULT '{}'
);

CREATE TABLE IF NOT EXISTS cars (
  id TEXT PRIMARY KEY,
  brand_id TEXT NOT NULL REFERENCES brands(id),
  model_id TEXT NOT NULL REFERENCES models(id),
  is_new BOOLEAN NOT NULL DEFAULT false,
  trim TEXT,
  year INTEGER NOT NULL CHECK (year BETWEEN 1950 AND 2100),
  mileage DOUBLE PRECISION NOT NULL DEFAULT 0 CHECK (mileage >= 0),
  fuel TEXT NOT NULL CHECK (fuel IN ('petrol','diesel','gas','hybrid','electric')),
  engine DOUBLE PRECISION,
  power INTEGER,
  transmission TEXT NOT NULL CHECK (transmission IN ('automatic','manual')),
  color TEXT,
  condition TEXT,
  accidents TEXT,
  owners INTEGER NOT NULL DEFAULT 0,
  options JSONB NOT NULL DEFAULT '[]',
  vin TEXT,
  price INTEGER NOT NULL CHECK (price > 0),
  description TEXT,
  status TEXT NOT NULL DEFAULT 'available' CHECK (status IN ('available','reserved','sold')),
  views INTEGER NOT NULL DEFAULT 0,
  photos JSONB NOT NULL DEFAULT '[]',
  sold_at TIMESTAMPTZ,
  sold_to TEXT REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  extra JSONB NOT NULL DEFAULT '{}'
);
CREATE INDEX IF NOT EXISTS cars_brand_idx ON cars(brand_id);
CREATE INDEX IF NOT EXISTS cars_model_idx ON cars(model_id);
CREATE INDEX IF NOT EXISTS cars_status_price_idx ON cars(status, price);

CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY,
  number TEXT NOT NULL UNIQUE,
  car_id TEXT NOT NULL REFERENCES cars(id),
  user_id TEXT NOT NULL REFERENCES users(id),
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new','confirmed','paid','completed','cancelled')),
  payment TEXT NOT NULL CHECK (payment IN ('cash','credit')),
  car_price DOUBLE PRECISION NOT NULL,
  accessories JSONB NOT NULL DEFAULT '[]',
  accessories_total DOUBLE PRECISION NOT NULL DEFAULT 0,
  trade_in DOUBLE PRECISION NOT NULL DEFAULT 0,
  credit JSONB,
  total DOUBLE PRECISION NOT NULL,
  to_pay DOUBLE PRECISION NOT NULL,
  to_pay_uah DOUBLE PRECISION,
  comment TEXT,
  history JSONB NOT NULL DEFAULT '[]',
  reserved_until TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  extra JSONB NOT NULL DEFAULT '{}'
);
CREATE INDEX IF NOT EXISTS orders_user_idx ON orders(user_id);
CREATE INDEX IF NOT EXISTS orders_car_idx ON orders(car_id);
CREATE INDEX IF NOT EXISTS orders_status_idx ON orders(status);

CREATE TABLE IF NOT EXISTS test_drives (
  id TEXT PRIMARY KEY,
  car_id TEXT NOT NULL REFERENCES cars(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id),
  date DATE NOT NULL,
  time TEXT NOT NULL CHECK (time LIKE '__:__'),
  comment TEXT,
  status TEXT NOT NULL DEFAULT 'booked' CHECK (status IN ('booked','completed','cancelled','noshow')),
  reminded_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  extra JSONB NOT NULL DEFAULT '{}'
);
CREATE INDEX IF NOT EXISTS test_drives_car_date_idx ON test_drives(car_id, date);
CREATE INDEX IF NOT EXISTS test_drives_user_idx ON test_drives(user_id);

CREATE TABLE IF NOT EXISTS valuations (
  id TEXT PRIMARY KEY,
  user_id TEXT REFERENCES users(id),
  title TEXT,
  body_type TEXT,
  input JSONB NOT NULL DEFAULT '{}',
  result JSONB NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  extra JSONB NOT NULL DEFAULT '{}'
);
CREATE INDEX IF NOT EXISTS valuations_user_idx ON valuations(user_id);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value JSONB NOT NULL
);
