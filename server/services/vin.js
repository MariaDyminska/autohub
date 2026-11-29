/**
 * Перевірка VIN-коду за ISO 3779 / 49 CFR 565.
 *  1) формат: 17 символів, латинські літери та цифри без I, O, Q (їх легко сплутати з 1 і 0);
 *  2) контрольна цифра (9-та позиція): Σ(значення_i · вага_i) mod 11, остача 10 → «X»;
 *  3) код модельного року (10-та позиція) збігається з роком в оголошенні;
 *  4) WMI (перші 3 символи) — виробник і регіон.
 */
const VIN_RE = /^[A-HJ-NPR-Z0-9]{17}$/;

const VALUES = {
  A: 1, B: 2, C: 3, D: 4, E: 5, F: 6, G: 7, H: 8, J: 1, K: 2, L: 3, M: 4, N: 5, P: 7, R: 9,
  S: 2, T: 3, U: 4, V: 5, W: 6, X: 7, Y: 8, Z: 9,
};
const WEIGHTS = [8, 7, 6, 5, 4, 3, 2, 10, 0, 9, 8, 7, 6, 5, 4, 3, 2];

/** Коди модельного року: цикл із 30 символів (A = 1980/2010, …, Y = 2000/2030, 1…9 = 2001…2009 / 2031…2039). */
const YEAR_CODES = 'ABCDEFGHJKLMNPRSTVWXY123456789';

/** Відомі WMI → виробник (для показу на сторінці авто). */
export const WMI = {
  JTD: 'Toyota (Японія)', JTM: 'Toyota (Японія)', WVW: 'Volkswagen (Німеччина)', WVG: 'Volkswagen (Німеччина, SUV)',
  TMB: 'Škoda (Чехія)', VF1: 'Renault (Франція)', WBA: 'BMW (Німеччина)', WBX: 'BMW (Німеччина, SUV)',
  WDD: 'Mercedes-Benz (Німеччина)', W1K: 'Mercedes-Benz (Німеччина)', W1N: 'Mercedes-Benz (Німеччина, SUV)',
  KMH: 'Hyundai (Південна Корея)', KNA: 'Kia (Південна Корея)', WF0: 'Ford (Німеччина)', '1FA': 'Ford (США)',
  SJN: 'Nissan (Велика Британія)', JN1: 'Nissan (Японія)', JMZ: 'Mazda (Японія)', JM1: 'Mazda (Японія)',
};

export function normalizeVin(vin) {
  return String(vin || '').trim().toUpperCase();
}

export function isValidVin(vin) {
  return VIN_RE.test(normalizeVin(vin));
}

const charValue = (ch) => (/\d/.test(ch) ? Number(ch) : VALUES[ch] ?? 0);

/** Очікувана контрольна цифра для VIN (позиція 9 при цьому ігнорується — її вага 0). */
export function vinCheckDigit(vin) {
  const v = normalizeVin(vin);
  const sum = [...v].reduce((s, ch, i) => s + charValue(ch) * WEIGHTS[i], 0);
  const r = sum % 11;
  return r === 10 ? 'X' : String(r);
}

/** Код модельного року (позиція 10) для року випуску. */
export function yearCode(year) {
  return YEAR_CODES[(((year - 1980) % 30) + 30) % 30];
}

/** Можливі роки для коду модельного року (код повторюється кожні 30 років). */
export function yearsForCode(code) {
  const i = YEAR_CODES.indexOf(code);
  return i < 0 ? [] : [1980 + i, 2010 + i, 2040 + i];
}

/** Регіон виробника за першим символом WMI. */
export function vinRegion(vin) {
  const c = normalizeVin(vin)[0];
  if (!c) return null;
  if ('ABCDEFGH'.includes(c)) return 'Африка';
  if ('JKLMNPR'.includes(c)) return 'Азія';
  if ('STUVWXYZ'.includes(c)) return 'Європа';
  if ('12345'.includes(c)) return 'Північна Америка';
  if ('67'.includes(c)) return 'Океанія';
  if ('89'.includes(c)) return 'Південна Америка';
  return null;
}

/** Повна перевірка VIN: результат кожного кроку і загальний висновок. */
export function checkVin(vin, year) {
  const v = normalizeVin(vin);
  const format = VIN_RE.test(v);
  const expected = format ? vinCheckDigit(v) : null;
  const checkDigit = format && v[8] === expected;
  const yearMatch = format && (!year || yearsForCode(v[9]).includes(Number(year)));
  return {
    vin: v,
    format,
    checkDigit,
    expectedCheckDigit: expected,
    yearMatch,
    manufacturer: format ? WMI[v.slice(0, 3)] || null : null,
    region: format ? vinRegion(v) : null,
    ok: format && checkDigit && yearMatch,
  };
}

/** Робить VIN коректним: підставляє код року і контрольну цифру (генерація демо-даних). */
export function withCheckDigit(vin, year) {
  const chars = [...normalizeVin(vin)];
  if (year) chars[9] = yearCode(year);
  chars[8] = '0';
  chars[8] = vinCheckDigit(chars.join(''));
  return chars.join('');
}
