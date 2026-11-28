export const formatUsd = (v) =>
  v === null || v === undefined ? '—' : `$${Math.round(v).toLocaleString('uk-UA')}`;

export const formatUah = (v) =>
  v === null || v === undefined ? '—' : `${Math.round(v).toLocaleString('uk-UA')} грн`;

export const formatNumber = (v, digits = 0) =>
  Number(v).toLocaleString('uk-UA', { minimumFractionDigits: digits, maximumFractionDigits: digits });

export const formatDate = (iso) =>
  iso ? new Date(iso).toLocaleDateString('uk-UA', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '—';

export const formatDateTime = (iso) =>
  iso ? new Date(iso).toLocaleString('uk-UA', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—';

export const LABELS = {
  condition: { excellent: 'Відмінний', good: 'Добрий', satisfactory: 'Задовільний', poor: 'Поганий' },
  accidents: { none: 'Не був у ДТП', minor: 'Незначні пошкодження', major: 'Серйозне ДТП' },
  fuel: { petrol: 'Бензин', diesel: 'Дизель', gas: 'Газ / бензин', hybrid: 'Гібрид', electric: 'Електро' },
  transmission: { automatic: 'Автомат', manual: 'Механіка' },
  bodyType: { sedan: 'Седан', hatchback: 'Хетчбек', wagon: 'Універсал', suv: 'Позашляховик', coupe: 'Купе', minivan: 'Мінівен', pickup: 'Пікап' },
  carStatus: { available: 'В наявності', reserved: 'Зарезервовано', sold: 'Продано' },
  orderStatus: { new: 'Нове', confirmed: 'Підтверджено', paid: 'Оплачено', completed: 'Видано клієнту', cancelled: 'Скасовано' },
  driveStatus: { booked: 'Заплановано', completed: 'Проведено', noshow: 'Клієнт не прийшов', cancelled: 'Скасовано' },
  payment: { cash: 'Повна оплата', credit: 'Кредит' },
  correction: { condition: 'Технічний стан', accidents: 'Історія ДТП', owners: 'Кількість власників', fuel: 'Тип пального', transmission: 'Коробка передач', options: 'Додаткові опції' },
};

export const STATUS_TONES = {
  available: 'green',
  reserved: 'blue',
  sold: 'slate',
  new: 'amber',
  confirmed: 'blue',
  paid: 'violet',
  completed: 'green',
  cancelled: 'slate',
  booked: 'blue',
  noshow: 'rose',
};

export const formatDayLabel = (key) => {
  const [y, m, d] = key.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  return {
    weekday: date.toLocaleDateString('uk-UA', { weekday: 'short' }),
    day: date.toLocaleDateString('uk-UA', { day: 'numeric', month: 'short' }),
    full: date.toLocaleDateString('uk-UA', { weekday: 'long', day: 'numeric', month: 'long' }),
  };
};

export const plural = (n, one, few, many) => {
  const m10 = n % 10;
  const m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 10 || m100 >= 20)) return few;
  return many;
};
