import { Router } from 'express';
import { db } from '../db/store.js';
import { HttpError } from '../utils/http.js';
import { optionalAuth } from '../middleware/auth.js';
import { enrichCar, getSettings } from '../services/catalog.js';
import { findSimilar } from '../services/similar.js';
import { checkVin, vinRegion } from '../services/vin.js';
import { availableSlots, bookingDays } from '../services/testDrive.js';
import { compareCars } from '../services/compare.js';
import { describeQuery, matchCars, parseQuery } from '../services/textSearch.js';
import { describeAnswers, recommendCars } from '../services/recommend.js';

const router = Router();

const SORTS = {
  newest: (a, b) => b.createdAt.localeCompare(a.createdAt),
  priceAsc: (a, b) => a.price - b.price,
  priceDesc: (a, b) => b.price - a.price,
  yearDesc: (a, b) => b.year - a.year || a.mileage - b.mileage,
  mileageAsc: (a, b) => a.mileage - b.mileage,
  powerDesc: (a, b) => b.power - a.power,
};

/** Фільтрація авто за параметрами запиту (каталог). */
export function filterCars(items, q) {
  const num = (v) => (v === undefined || v === '' ? null : Number(v));
  const priceMin = num(q.priceMin);
  const priceMax = num(q.priceMax);
  const yearMin = num(q.yearMin);
  const yearMax = num(q.yearMax);
  const mileageMax = num(q.mileageMax);
  const search = String(q.search || '').trim().toLowerCase();
  return items.filter((c) => {
    if (q.condition === 'new' && !c.isNew) return false;
    if (q.condition === 'used' && c.isNew) return false;
    if (q.brandId && c.brandId !== q.brandId) return false;
    if (q.modelId && c.modelId !== q.modelId) return false;
    if (q.fuel && c.fuel !== q.fuel) return false;
    if (q.transmission && c.transmission !== q.transmission) return false;
    if (q.bodyType && c.bodyType !== q.bodyType) return false;
    if (priceMin !== null && c.price < priceMin) return false;
    if (priceMax !== null && c.price > priceMax) return false;
    if (yearMin !== null && c.year < yearMin) return false;
    if (yearMax !== null && c.year > yearMax) return false;
    if (mileageMax !== null && c.mileage > mileageMax) return false;
    if (search && !`${c.title} ${c.trim} ${c.color}`.toLowerCase().includes(search)) return false;
    return true;
  });
}

// GET /api/cars — каталог авто в наявності: фільтри, сортування, пагінація
router.get('/', (req, res) => {
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(48, Math.max(1, Number(req.query.limit) || 12));
  let all = db.cars.find((c) => c.status !== 'sold').map(enrichCar);
  // розумний пошук фразою: «кросовер до 40 тисяч», «тойота гібрид 2023»
  let understood = '';
  const text = String(req.query.text || '').trim();
  if (text) {
    const brands = db.brands.all();
    const parsed = parseQuery(text, brands);
    all = matchCars(all, parsed);
    understood = describeQuery(parsed, brands);
  }
  const filtered = filterCars(all, req.query).sort(SORTS[req.query.sort] || SORTS.newest);
  res.json({
    understood,
    items: filtered.slice((page - 1) * limit, page * limit),
    total: filtered.length,
    page,
    pages: Math.max(1, Math.ceil(filtered.length / limit)),
  });
});

// POST /api/cars/recommend — «Підбір авто»: відповіді клієнта → найкращі авто з відсотком відповідності
router.post('/recommend', (req, res) => {
  const cars = db.cars.find((c) => c.status === 'available').map(enrichCar);
  const result = recommendCars(cars, req.body || {});
  res.json({
    understood: describeAnswers(result.answers),
    relaxed: result.relaxed,
    total: result.total,
    weights: result.weights,
    items: result.items.map(({ car, score, reasons }) => ({ ...car, match: score, reasons })),
  });
});

/** Розбирає ?ids=a,b,c у масив унікальних ідентифікаторів. */
function parseIds(raw, max) {
  return [...new Set(String(raw || '').split(',').map((s) => s.trim()).filter(Boolean))].slice(0, max);
}

// GET /api/cars/stats — лічильники для головної: усього, нові/з пробігом, за марками й типами кузова
router.get('/stats', (req, res) => {
  const cars = db.cars.find((c) => c.status !== 'sold').map(enrichCar);
  const count = (key) => cars.reduce((acc, c) => ({ ...acc, [c[key]]: (acc[c[key]] || 0) + 1 }), {});
  res.json({
    total: cars.length,
    new: cars.filter((c) => c.isNew).length,
    used: cars.filter((c) => !c.isNew).length,
    byBrand: count('brandId'),
    byBody: count('bodyType'),
    minPrice: Math.min(...cars.map((c) => c.price)),
  });
});

// GET /api/cars/batch?ids=a,b,c — кілька авто за ідентифікаторами (сторінка «Обране»)
router.get('/batch', (req, res) => {
  const ids = parseIds(req.query.ids, 48);
  const items = ids.map((id) => db.cars.getById(id)).filter((c) => c && c.status !== 'sold').map(enrichCar);
  res.json({ items });
});

// GET /api/cars/compare?ids=a,b,c — порівняння 2–3 авто і рекомендація (метод зваженої суми)
router.get('/compare', (req, res) => {
  const ids = parseIds(req.query.ids, 3);
  const items = ids.map((id) => db.cars.getById(id)).filter((c) => c && c.status !== 'sold').map(enrichCar);
  if (items.length < 2) throw new HttpError(400, 'Оберіть щонайменше два авто для порівняння');
  res.json({ items, ...compareCars(items, db.creditPrograms.all()) });
});

// GET /api/cars/:id — картка авто + схожі пропозиції (k-NN)
router.get('/:id', optionalAuth, (req, res) => {
  const car = db.cars.getById(req.params.id);
  if (!car || (car.status === 'sold' && req.user?.role !== 'admin')) throw new HttpError(404, 'Авто не знайдено');
  if (req.user?.role !== 'admin') db.cars.update(car.id, { views: (car.views || 0) + 1 });
  const item = enrichCar(db.cars.getById(car.id));
  const candidates = db.cars.find((c) => c.status === 'available').map(enrichCar);
  res.json({ item: { ...item, vinRegion: vinRegion(item.vin), vinCheck: checkVin(item.vin, item.year) }, similar: findSimilar(item, candidates, 4) });
});

// GET /api/cars/:id/slots?date=YYYY-MM-DD — вільні слоти для тест-драйву
router.get('/:id/slots', (req, res) => {
  const car = db.cars.getById(req.params.id);
  if (!car) throw new HttpError(404, 'Авто не знайдено');
  const settings = getSettings();
  const days = bookingDays(settings);
  const date = days.includes(req.query.date) ? req.query.date : days[0];
  res.json({
    days,
    date,
    slots: car.status === 'available' ? availableSlots({ carId: car.id, dateKey: date, bookings: db.testDrives.all(), settings }) : [],
  });
});

export default router;
