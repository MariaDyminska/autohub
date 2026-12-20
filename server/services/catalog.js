import { db } from '../db/store.js';
import { DEFAULT_SETTINGS } from './defaultSettings.js';
import { evaluateVehicle, round } from './valuation.js';
import { HttpError } from '../utils/http.js';
import { wikiTitle, cleanWikimediaUrl } from './photos.js';
import { checkVin } from './vin.js';

export function getSettings() {
  return { ...DEFAULT_SETTINGS, ...db.settings.get() };
}

export function findBrandModel(brandId, modelId) {
  const brand = db.brands.getById(brandId);
  if (!brand) throw new HttpError(400, 'Марку не знайдено', { brandId: 'Марку не знайдено' });
  const model = brand.models.find((m) => m.id === modelId);
  if (!model) throw new HttpError(400, 'Модель не знайдено', { modelId: 'Модель не знайдено' });
  return { brand, model };
}

/**
 * Оцінка авто клієнта для trade-in.
 * Аналоги — вживані авто тієї ж моделі, які є або були в салоні.
 * Пропозиція салону = ринкова оцінка × коефіцієнт trade-in.
 */
export function estimateTradeIn(input) {
  const settings = getSettings();
  const { brand, model } = findBrandModel(input.brandId, input.modelId);
  const analogs = db.cars.find((c) => c.modelId === model.id && !c.isNew);
  const result = evaluateVehicle({ input, brand, model, analogs, settings });
  const offer = round((result.value * settings.tradeInCoef) / 10) * 10;
  return {
    result: { ...result, tradeInCoef: settings.tradeInCoef, offer, offerUah: round(offer * settings.usdRate) },
    brand,
    model,
  };
}

/** Додає до авто назви марки й моделі, тип кузова, ціну в гривнях. */
export function enrichCar(car) {
  const brand = db.brands.getById(car.brandId);
  const model = brand?.models.find((m) => m.id === car.modelId);
  const settings = getSettings();
  return {
    ...car,
    brandName: brand?.name || '—',
    modelName: model?.name || '—',
    bodyType: model?.bodyType || 'sedan',
    // власні фото оголошення мають пріоритет над фото моделі
    // посилання, збережені з «хвостом» ?utm_…, виправляються під час видачі
    photos: (car.photos || []).map((p) => ({ ...p, url: cleanWikimediaUrl(p.url), thumb: cleanWikimediaUrl(p.thumb) })),
    photoUrl: cleanWikimediaUrl(car.photos?.[0]?.url || model?.photoUrl || ''),
    photoThumb: cleanWikimediaUrl(car.photos?.[0]?.thumb || model?.photoThumb || model?.photoUrl || ''),
    photoSource: car.photos?.[0]?.source || model?.photoSource || '',
    wiki: model ? wikiTitle(brand?.name, model) : '',
    title: `${brand?.name || ''} ${model?.name || ''}`.trim(),
    priceUah: Math.round(car.price * settings.usdRate),
    vinVerified: checkVin(car.vin, car.year).ok,
  };
}
