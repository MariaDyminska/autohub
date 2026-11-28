/**
 * МАТЕМАТИЧНА МОДЕЛЬ ОЦІНКИ ВАРТОСТІ КТЗ
 *
 * Підсумкова оцінка поєднує два підходи:
 *  1) витратний (від ціни нового авто з урахуванням зносу та коригувань);
 *  2) порівняльний (ціни схожих авто з бази оголошень, приведені до параметрів
 *     оцінюваного авто).
 *
 *  Ω   = A·T + B·L                         (показник зносу)
 *  Ез  = 100·(1 − e^(−Ω))                  (фізичний знос, %)
 *  G   = Gстан + Gдтп + Gвласн + Gпал + Gкпп + Gопц, обмежене [Gmin; Gmax]
 *  Vв  = max(Цн·(1 − Ез/100)·(1 + G/100)·Км ;  Цн·Kmin)
 *  Vп  = медіана скоригованих цін аналогів
 *  V   = (1 − w)·Vв + w·Vп   (якщо аналогів ≥ Nmin), інакше V = Vв
 *  Діапазон: [V·(1 − s); V·(1 + s)]
 */

export function round(value, digits = 0) {
  const k = 10 ** digits;
  return Math.round(value * k) / k;
}

/** Фактичний вік авто в роках (з урахуванням поточного місяця). */
export function vehicleAge(year, now = new Date()) {
  const age = now.getFullYear() - Number(year) + now.getMonth() / 12;
  return Math.max(0, round(age, 2));
}

/** Фізичний знос у відсотках. mileage — у тисячах км. */
export function physicalWear(age, mileageThousands, settings) {
  const omega = settings.wearA * age + settings.wearB * mileageThousands;
  const wear = 100 * (1 - Math.exp(-omega));
  return { omega: round(omega, 4), wear: round(wear, 2) };
}

function ownersKey(owners) {
  const n = Math.max(1, Math.floor(Number(owners) || 1));
  return String(Math.min(n, 4));
}

/** Сумарне коригування G (у відсотках) з розбивкою за чинниками. */
export function correction(input, settings) {
  const options = Array.isArray(input.options) ? input.options : [];
  const optionsRaw = options.reduce((sum, key) => sum + (settings.optionsAdj[key] || 0), 0);

  const parts = {
    condition: settings.conditionAdj[input.condition] ?? 0,
    accidents: settings.accidentAdj[input.accidents] ?? 0,
    owners: settings.ownersAdj[ownersKey(input.owners)] ?? 0,
    fuel: settings.fuelAdj[input.fuel] ?? 0,
    transmission: settings.transmissionAdj[input.transmission] ?? 0,
    options: Math.min(optionsRaw, settings.optionsMax),
  };
  const raw = Object.values(parts).reduce((a, b) => a + b, 0);
  const total = Math.min(settings.correctionMax, Math.max(settings.correctionMin, raw));
  return { parts, raw: round(raw, 2), total: round(total, 2) };
}

export function median(values) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/**
 * Приводить ціну аналога до віку й пробігу оцінюваного авто:
 * Ц'ᵢ = Цᵢ · (1 − Ез_об/100) / (1 − Ез_ᵢ/100)
 */
export function adjustAnalogPrice(analog, subjectWear, settings, now) {
  const age = vehicleAge(analog.year, now);
  const { wear } = physicalWear(age, analog.mileage, settings);
  const factor = (1 - subjectWear / 100) / (1 - wear / 100);
  return { price: analog.price, adjusted: round(analog.price * factor), wear };
}

/**
 * Головна функція оцінки.
 * @param input   параметри авто (year, mileage у тис. км, condition, ...)
 * @param model   модель із довідника { basePrice, ... }
 * @param brand   марка з довідника { marketCoef, ... }
 * @param analogs оголошення про продаж такої самої моделі (для порівняльного підходу)
 */
export function evaluateVehicle({ input, model, brand, analogs = [], settings, now = new Date() }) {
  const basePrice = Number(model.basePrice);
  const marketCoef = Number(brand.marketCoef) || 1;
  const age = vehicleAge(input.year, now);
  const mileage = Number(input.mileage);

  const { omega, wear } = physicalWear(age, mileage, settings);
  const g = correction(input, settings);

  const costRaw = basePrice * (1 - wear / 100) * (1 + g.total / 100) * marketCoef;
  const costFloor = basePrice * settings.minResidual;
  const costValue = Math.max(costRaw, costFloor);

  // Порівняльний підхід
  const suitable = analogs.filter(
    (a) => Math.abs(Number(a.year) - Number(input.year)) <= settings.analogYearRange && a.price > 0,
  );
  const adjusted = suitable.map((a) => ({ id: a.id, year: a.year, mileage: a.mileage, ...adjustAnalogPrice(a, wear, settings, now) }));
  const marketValue = median(adjusted.map((a) => a.adjusted));
  const useMarket = adjusted.length >= settings.minAnalogs;

  const value = useMarket
    ? (1 - settings.analogWeight) * costValue + settings.analogWeight * marketValue
    : costValue;

  const finalValue = round(value / 10) * 10; // округлення до 10 $

  return {
    value: finalValue,
    min: round((finalValue * (1 - settings.spread)) / 10) * 10,
    max: round((finalValue * (1 + settings.spread)) / 10) * 10,
    valueUah: round(finalValue * settings.usdRate),
    currency: 'USD',
    breakdown: {
      basePrice,
      age,
      mileage,
      omega,
      wear,
      correction: g.total,
      correctionRaw: g.raw,
      correctionParts: g.parts,
      marketCoef,
      costValue: round(costValue),
      floorApplied: costRaw < costFloor,
      analogsUsed: useMarket,
      analogCount: adjusted.length,
      marketValue: marketValue === null ? null : round(marketValue),
      analogWeight: useMarket ? settings.analogWeight : 0,
      analogs: adjusted.slice(0, 10),
    },
  };
}

/**
 * Оцінка відповідності ціни оголошення ринковій.
 * Повертає 'low' (вигідна ціна), 'fair' (у межах ринку) або 'high' (завищена).
 */
export function priceVerdict(price, estimate, spread) {
  if (!estimate) return null;
  const diff = (price - estimate) / estimate;
  if (diff < -spread) return { verdict: 'low', diffPct: round(diff * 100, 1) };
  if (diff > spread) return { verdict: 'high', diffPct: round(diff * 100, 1) };
  return { verdict: 'fair', diffPct: round(diff * 100, 1) };
}
