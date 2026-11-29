import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { db } from './store.js';
import { BRAND_WMI } from './seed.js';
import { checkVin, normalizeVin, withCheckDigit } from '../services/vin.js';

/**
 * Одноразове виправлення VIN у вже заповненій базі (npm run fix-vins):
 * для авто, VIN яких не проходить перевірку, підставляє WMI марки, код модельного року
 * та контрольну цифру. Решта символів і всі інші дані авто не змінюються.
 */
export function fixVins() {
  const brands = db.brands.all();
  const taken = new Set(db.cars.all().map((c) => normalizeVin(c.vin)));
  let fixed = 0;
  for (const car of db.cars.all()) {
    if (checkVin(car.vin, car.year).ok) continue;
    const brand = brands.find((b) => b.id === car.brandId);
    const wmi = BRAND_WMI[brand?.name] || normalizeVin(car.vin).slice(0, 3);
    let body = normalizeVin(car.vin).replace(/[^A-HJ-NPR-Z0-9]/g, '0').padEnd(17, '0').slice(3, 17);
    let vin = withCheckDigit(wmi + body, car.year);
    for (let n = 0; taken.has(vin) && n < 50; n += 1) {
      body = body.slice(0, 13) + '0123456789'[(n + 1) % 10];
      vin = withCheckDigit(wmi + body, car.year);
    }
    taken.delete(normalizeVin(car.vin));
    taken.add(vin);
    db.cars.update(car.id, { vin });
    fixed += 1;
  }
  return fixed;
}

const isMain = !!process.argv[1] && path.resolve(process.argv[1]).toLowerCase() === fileURLToPath(import.meta.url).toLowerCase();
if (isMain) {
  await db.init();
  const n = fixVins();
  await db.close();
  console.log(`VIN виправлено: ${n} (${db.label})`);
}
