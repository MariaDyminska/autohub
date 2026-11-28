/**
 * АЛГОРИТМ ПІДБОРУ ВІЛЬНИХ СЛОТІВ ТЕСТ-ДРАЙВУ
 *
 * Робочий день ділиться на годинні слоти [start; end).
 * Слот вільний, якщо:
 *   1) він не в минулому (для сьогоднішнього дня — пізніше поточного часу);
 *   2) на це авто в цей час немає іншого активного запису;
 *   3) день не неділя (вихідний салону).
 * Перевірка зайнятості виконується через множину (Set) зайнятих годин — O(1).
 */

export function pad(n) {
  return String(n).padStart(2, '0');
}

export function toDateKey(d) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function isWorkingDay(dateKey) {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(y, m - 1, d).getDay() !== 0; // неділя — вихідний
}

export function daySlots(settings) {
  const slots = [];
  for (let h = settings.testDriveStartHour; h < settings.testDriveEndHour; h += 1) slots.push(`${pad(h)}:00`);
  return slots;
}

/** Слоти конкретного дня з позначкою доступності. */
export function availableSlots({ carId, dateKey, bookings, settings, now = new Date() }) {
  if (!isWorkingDay(dateKey)) return [];
  const busy = new Set(
    bookings.filter((b) => b.carId === carId && b.date === dateKey && b.status === 'booked').map((b) => b.time),
  );
  const todayKey = toDateKey(now);
  return daySlots(settings).map((time) => {
    const hour = Number(time.slice(0, 2));
    const past = dateKey < todayKey || (dateKey === todayKey && hour <= now.getHours());
    return { time, available: !past && !busy.has(time) };
  });
}

/** Перелік днів, доступних для запису (сьогодні + N днів, без неділь). */
export function bookingDays(settings, now = new Date()) {
  const days = [];
  for (let i = 0; i <= settings.testDriveDaysAhead; i += 1) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i);
    const key = toDateKey(d);
    if (isWorkingDay(key)) days.push(key);
  }
  return days;
}

/** Повна перевірка перед створенням запису. Повертає текст помилки або null. */
export function validateBooking({ carId, dateKey, time, userId, bookings, settings, now = new Date() }) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey || '')) return 'Некоректна дата';
  if (!bookingDays(settings, now).includes(dateKey)) return 'На цю дату запис недоступний';
  const slot = availableSlots({ carId, dateKey, bookings, settings, now }).find((s) => s.time === time);
  if (!slot) return 'Некоректний час';
  if (!slot.available) return 'Цей час уже зайнятий — оберіть інший';
  const active = bookings.filter((b) => b.userId === userId && b.status === 'booked' && b.date >= toDateKey(now));
  if (active.length >= settings.testDriveMaxActive) return `Можна мати не більше ${settings.testDriveMaxActive} активних записів`;
  if (active.some((b) => b.date === dateKey && b.time === time)) return 'У вас уже є тест-драйв на цей час';
  return null;
}
