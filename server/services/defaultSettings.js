/**
 * Параметри системи автосалону. Адміністратор змінює їх у панелі керування
 * (вкладка «Параметри»). Тут зберігаються значення за замовчуванням.
 */
export const DEFAULT_SETTINGS = {
  // ---- Модель оцінки авто клієнта для trade-in ----
  // Показник зносу Ω = A·T + B·L (T — вік у роках, L — пробіг у тис. км)
  wearA: 0.07,
  wearB: 0.0035,
  conditionAdj: { excellent: 5, good: 0, satisfactory: -10, poor: -25 },
  accidentAdj: { none: 0, minor: -7, major: -20 },
  ownersAdj: { 1: 2, 2: 0, 3: -3, 4: -6 },
  fuelAdj: { petrol: 0, diesel: -2, gas: -6, hybrid: 4, electric: 2 },
  transmissionAdj: { automatic: 2, manual: -2 },
  optionsAdj: { climate: 1, leather: 2, navigation: 1.5, camera: 1, sunroof: 1.5, heatedSeats: 1 },
  optionsMax: 8, // максимальна надбавка за опції, %
  correctionMin: -40, // межі сумарного коригування G, %
  correctionMax: 15,
  minResidual: 0.1, // мінімальна залишкова вартість (частка ціни нового авто)
  spread: 0.07, // діапазон ринкової ціни ±7 %
  analogWeight: 0.3, // вага аналогів (вживані авто салону тієї ж моделі)
  minAnalogs: 2,
  analogYearRange: 2,
  tradeInCoef: 0.9, // салон викуповує авто за 90 % ринкової вартості

  // ---- Тест-драйви ----
  testDriveStartHour: 9, // перший слот
  testDriveEndHour: 18, // кінець робочого дня (останній слот починається о 17:00)
  testDriveDaysAhead: 14, // на скільки днів уперед можна записатися
  testDriveMaxActive: 2, // максимум активних записів на одного клієнта

  // ---- Продаж ----
  usdRate: 41.5, // курс грн/$
  reservationDays: 5, // скільки днів авто тримається в резерві після підтвердження замовлення
};

export const OPTION_LABELS = {
  climate: 'Клімат-контроль',
  leather: 'Шкіряний салон',
  navigation: 'Навігація',
  camera: 'Камера заднього виду',
  sunroof: 'Люк / панорамний дах',
  heatedSeats: 'Підігрів сидінь',
};
