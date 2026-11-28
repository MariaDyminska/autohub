import { HttpError } from './http.js';
import { isValidVin } from '../services/vin.js';

export const CONDITIONS = ['excellent', 'good', 'satisfactory', 'poor'];
export const ACCIDENTS = ['none', 'minor', 'major'];
export const FUELS = ['petrol', 'diesel', 'gas', 'hybrid', 'electric'];
export const TRANSMISSIONS = ['automatic', 'manual'];
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Перевіряє параметри авто. Повертає нормалізований об'єкт
 * або кидає HttpError 400 зі списком помилок по полях.
 */
export function validateVehicle(body, { requireVin = false, requirePrice = false } = {}) {
  const errors = {};
  const currentYear = new Date().getFullYear();
  const year = Number(body.year);
  const mileage = Number(body.mileage);

  if (!body.brandId) errors.brandId = 'Оберіть марку';
  if (!body.modelId) errors.modelId = 'Оберіть модель';
  if (!Number.isInteger(year) || year < 1980 || year > currentYear) {
    errors.year = `Рік випуску має бути від 1980 до ${currentYear}`;
  }
  if (!Number.isFinite(mileage) || mileage < 0 || mileage > 1500) {
    errors.mileage = 'Пробіг — від 0 до 1500 тис. км';
  }
  if (!CONDITIONS.includes(body.condition)) errors.condition = 'Оберіть технічний стан';
  if (!ACCIDENTS.includes(body.accidents)) errors.accidents = 'Вкажіть історію ДТП';
  if (!FUELS.includes(body.fuel)) errors.fuel = 'Оберіть тип пального';
  if (!TRANSMISSIONS.includes(body.transmission)) errors.transmission = 'Оберіть коробку передач';
  const owners = Number(body.owners);
  if (!Number.isInteger(owners) || owners < 1 || owners > 20) errors.owners = 'Кількість власників — від 1 до 20';

  const engine = body.fuel === 'electric' ? 0 : Number(body.engine);
  if (body.fuel !== 'electric' && (!Number.isFinite(engine) || engine < 0.6 || engine > 8)) {
    errors.engine = "Об'єм двигуна — від 0,6 до 8 л";
  }

  if (requireVin && !isValidVin(body.vin)) {
    errors.vin = 'VIN має містити 17 символів (латиниця і цифри, без I, O, Q)';
  }
  const price = Number(body.price);
  if (requirePrice && (!Number.isFinite(price) || price < 300 || price > 1000000)) {
    errors.price = 'Ціна — від 300 до 1 000 000 $';
  }

  if (Object.keys(errors).length) throw new HttpError(400, 'Перевірте правильність заповнення форми', errors);

  return {
    brandId: body.brandId,
    modelId: body.modelId,
    year,
    mileage,
    condition: body.condition,
    accidents: body.accidents,
    fuel: body.fuel,
    transmission: body.transmission,
    owners,
    engine,
    options: Array.isArray(body.options) ? body.options.filter((o) => typeof o === 'string') : [],
    ...(requirePrice ? { price: Math.round(price) } : {}),
  };
}

export function validateRegistration(body) {
  const errors = {};
  const name = String(body.name || '').trim();
  const email = String(body.email || '').trim().toLowerCase();
  const password = String(body.password || '');
  const phone = String(body.phone || '').trim();
  if (name.length < 2) errors.name = "Вкажіть ім'я та прізвище";
  if (!EMAIL_RE.test(email)) errors.email = 'Некоректна електронна пошта';
  if (password.length < 6) errors.password = 'Пароль — щонайменше 6 символів';
  if (phone && !/^\+?[0-9\s\-()]{10,18}$/.test(phone)) errors.phone = 'Некоректний номер телефону';
  if (Object.keys(errors).length) throw new HttpError(400, 'Перевірте дані реєстрації', errors);
  return { name, email, password, phone };
}

/** Перевірка авто, яке менеджер додає на склад салону. */
export function validateCar(body) {
  const base = (() => {
    try {
      return { data: validateVehicle({ ...body, condition: body.condition || 'excellent', accidents: body.accidents || 'none', owners: body.owners || 1 }, { requireVin: true, requirePrice: true }), errors: {} };
    } catch (e) {
      return { data: null, errors: e.details || {} };
    }
  })();
  const errors = { ...base.errors };
  const trim = String(body.trim || '').trim();
  const color = String(body.color || '').trim();
  const power = Number(body.power);
  if (!trim) errors.trim = 'Вкажіть комплектацію';
  if (!color) errors.color = 'Вкажіть колір';
  if (!Number.isFinite(power) || power < 40 || power > 1000) errors.power = 'Потужність — від 40 до 1000 к.с.';
  if (Object.keys(errors).length) throw new HttpError(400, 'Перевірте дані авто', errors);
  return {
    ...base.data,
    isNew: Boolean(body.isNew),
    mileage: body.isNew ? 0 : base.data.mileage,
    owners: body.isNew ? 0 : base.data.owners,
    trim,
    color,
    power: Math.round(power),
    vin: String(body.vin).trim().toUpperCase(),
    description: String(body.description || '').trim().slice(0, 2000),
  };
}
