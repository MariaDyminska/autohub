/**
 * Наліпки Єнота — ігрові досягнення відвідувача (як «котики» в мобільних банках).
 * Зберігаються в localStorage браузера; при відкритті нової наліпки
 * надсилається подія autohub:sticker — її показує спливаюче вікно в Layout.
 */
export const STICKERS = [
  { id: 'first-fav', icon: '❤️', title: 'Перше сердечко', text: 'Додати авто в «Обране»' },
  { id: 'garage-5', icon: '🏠', title: 'Повний гараж', text: 'Мати 5 авто в «Обраному»' },
  { id: 'compare-3', icon: '⚖️', title: 'Прискіпливий', text: 'Порівняти три авто' },
  { id: 'smart-search', icon: '💬', title: 'Говорю з каталогом', text: 'Знайти авто фразою своїми словами' },
  { id: 'explorer', icon: '🔍', title: 'Знавець', text: 'Переглянути 10 різних авто' },
  { id: 'dark-mode', icon: '🌙', title: 'Фари ввімкнено', text: 'Увімкнути темну тему' },
  { id: 'night-owl', icon: '🦉', title: 'Нічна сова', text: 'Зайти на сайт між 00:00 і 05:00' },
  { id: 'test-drive', icon: '🚗', title: 'За кермом', text: 'Записатися на тест-драйв' },
  { id: 'order', icon: '🔑', title: 'Ключі в руках', text: 'Оформити замовлення' },
  { id: 'easter', icon: '🦝', title: 'Знайшов Єнота', text: 'Секрет. Підказка: логотип любить, коли його клацають' },
];

const KEY = 'autohub_stickers';
const VIEWED = 'autohub_viewed';

function read(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
}
function write(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // localStorage недоступний (приватний режим) — наліпки просто не зберігаються
  }
}

/** { id: дата відкриття } */
export const unlockedStickers = () => read(KEY, {});

/**
 * Вибір у банері сховища: 'all' — дозволено все; 'necessary' — лише необхідне для роботи
 * (вхід, «Обране», порівняння). Наліпки — необов'язкова розважальна функція, тож при 'necessary' вимкнені.
 */
const STORAGE_CHOICE = 'autohub_storage';
export const storageChoice = () => read(STORAGE_CHOICE, '');
export function setStorageChoice(choice) {
  write(STORAGE_CHOICE, choice);
  if (choice === 'necessary') {
    try { localStorage.removeItem(KEY); localStorage.removeItem(VIEWED); localStorage.removeItem('autohub_enot_code'); } catch { /* ігноруємо */ }
    document.documentElement.classList.remove('enot-gold');
  }
  window.dispatchEvent(new Event('autohub:storage'));
}
export const stickersEnabled = () => storageChoice() === 'all';

/** Відкриває наліпку (один раз) і повідомляє інтерфейс. */
export function unlock(id) {
  if (!stickersEnabled()) return;
  const all = unlockedStickers();
  if (all[id]) return;
  const sticker = STICKERS.find((s) => s.id === id);
  if (!sticker) return;
  const next = { ...all, [id]: new Date().toISOString() };
  write(KEY, next);
  window.dispatchEvent(new CustomEvent('autohub:sticker', { detail: sticker }));
  if (allCollected(next)) {
    setTimeout(() => celebrate('Усі наліпки зібрано! Забирай подарунок від Єнота'), 1200);
    applyGold();
  }
}

/** Чи зібрано всі наліпки. */
export const allCollected = (got = unlockedStickers()) => STICKERS.every((s) => got[s.id]);

/** Золота кепка Єнота — для тих, хто зібрав усю колекцію. */
export function applyGold() {
  document.documentElement.classList.toggle('enot-gold', allCollected());
}

const CODE = 'autohub_enot_code';
export const savedPromo = () => read(CODE, '');
export const savePromo = (code) => write(CODE, code);

/** Облік переглянутих авто для наліпки «Знавець». */
export function trackCarView(carId) {
  if (!stickersEnabled()) return;
  const seen = new Set(read(VIEWED, []));
  seen.add(carId);
  write(VIEWED, [...seen].slice(-50));
  if (seen.size >= 10) unlock('explorer');
}

/** Святковий салют (замовлення оформлено). */
export const celebrate = (text) => window.dispatchEvent(new CustomEvent('autohub:celebrate', { detail: text }));
