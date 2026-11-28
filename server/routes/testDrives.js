import { Router } from 'express';
import { db } from '../db/store.js';
import { HttpError } from '../utils/http.js';
import { requireAuth } from '../middleware/auth.js';
import { enrichCar, getSettings } from '../services/catalog.js';
import { validateBooking } from '../services/testDrive.js';
import { notify } from '../services/telegram.js';

const router = Router();

export function enrichTestDrive(t) {
  const car = db.cars.getById(t.carId);
  const user = db.users.getById(t.userId);
  return { ...t, car: car ? enrichCar(car) : null, client: user ? { id: user.id, name: user.name, phone: user.phone, email: user.email } : null };
}

// POST /api/test-drives — запис на тест-драйв
router.post('/', requireAuth, (req, res) => {
  const car = db.cars.getById(req.body.carId);
  if (!car || car.status !== 'available') throw new HttpError(404, 'Авто недоступне для тест-драйву');
  const error = validateBooking({
    carId: car.id,
    dateKey: req.body.date,
    time: req.body.time,
    userId: req.user.id,
    bookings: db.testDrives.all(),
    settings: getSettings(),
  });
  if (error) throw new HttpError(409, error);
  const item = db.testDrives.insert({
    carId: car.id,
    userId: req.user.id,
    date: req.body.date,
    time: req.body.time,
    comment: String(req.body.comment || '').trim().slice(0, 300),
    status: 'booked',
  });
  notify.testDriveBooked(item);
  res.status(201).json(enrichTestDrive(item));
});

// GET /api/test-drives/my — записи клієнта
router.get('/my', requireAuth, (req, res) => {
  const items = db.testDrives
    .find((t) => t.userId === req.user.id)
    .sort((a, b) => `${b.date} ${b.time}`.localeCompare(`${a.date} ${a.time}`))
    .map(enrichTestDrive);
  res.json(items);
});

// PATCH /api/test-drives/:id/cancel — скасування клієнтом
router.patch('/:id/cancel', requireAuth, (req, res) => {
  const t = db.testDrives.getById(req.params.id);
  if (!t || t.userId !== req.user.id) throw new HttpError(404, 'Запис не знайдено');
  if (t.status !== 'booked') throw new HttpError(409, 'Цей запис уже не можна скасувати');
  const updated = db.testDrives.update(t.id, { status: 'cancelled' });
  notify.testDriveCancelledByClient(updated);
  res.json(enrichTestDrive(updated));
});

export default router;
