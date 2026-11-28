/**
 * Перевірка VIN-коду (ISO 3779): 17 символів, латинські літери та цифри,
 * без літер I, O, Q (їх легко сплутати з 1 і 0).
 */
const VIN_RE = /^[A-HJ-NPR-Z0-9]{17}$/;

export function normalizeVin(vin) {
  return String(vin || '').trim().toUpperCase();
}

export function isValidVin(vin) {
  return VIN_RE.test(normalizeVin(vin));
}

/** WMI — перші три символи VIN, що визначають виробника. */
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
