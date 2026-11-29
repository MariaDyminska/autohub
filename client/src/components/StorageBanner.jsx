import { useState } from 'react';
import { Link } from 'react-router-dom';
import Mascot from './Mascot.jsx';
import { setStorageChoice, storageChoice } from '../utils/stickers.js';

/**
 * Банер про локальне сховище браузера (аналог «згоди на cookie»).
 * Сайт не використовує рекламних чи аналітичних cookie; у localStorage зберігаються
 * лише вхід, тема, «Обране», порівняння та — за згодою — наліпки Єнота.
 */
export default function StorageBanner() {
  const [choice, setChoice] = useState(storageChoice);
  if (choice) return null;
  const choose = (c) => { setStorageChoice(c); setChoice(c); };
  return (
    <div className="no-print fixed inset-x-0 bottom-0 z-[55] border-t border-slate-200 bg-surface shadow-[0_-4px_20px_rgb(0_0_0/0.08)]" role="dialog" aria-label="Зберігання даних у браузері">
      <div className="container-page flex flex-col gap-3 py-4 md:flex-row md:items-center">
        <Mascot size={46} animate={false} className="hidden shrink-0 md:block" />
        <p className="flex-1 text-sm text-slate-600">
          <b className="text-slate-900">Ми не використовуємо рекламних чи аналітичних cookie.</b> У вашому браузері зберігаються лише вхід в акаунт,
          тема, «Обране» і порівняння — без цього сайт не працює. За бажанням — ще й наліпки Єнота.{' '}
          <Link to="/privacy" className="font-medium text-brand-700 hover:underline">Детальніше</Link>
        </p>
        <div className="flex shrink-0 gap-2">
          <button type="button" className="btn-secondary py-2" onClick={() => choose('necessary')}>Лише необхідне</button>
          <button type="button" className="btn-primary py-2" onClick={() => choose('all')}>Прийняти все</button>
        </div>
      </div>
    </div>
  );
}
