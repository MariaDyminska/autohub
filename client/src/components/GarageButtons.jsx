import { Link, useLocation } from 'react-router-dom';
import { COMPARE_LIMIT, useGarage } from '../context/GarageContext.jsx';

export function HeartIcon({ filled, className = 'h-5 w-5' }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill={filled ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path strokeLinejoin="round" d="M12 20.5s-7.5-4.6-9.3-9.4C1.5 7.8 3.6 4.5 7 4.5c2 0 3.4 1.1 5 3 1.6-1.9 3-3 5-3 3.4 0 5.5 3.3 4.3 6.6-1.8 4.8-9.3 9.4-9.3 9.4z" />
    </svg>
  );
}

export function CompareIcon({ className = 'h-5 w-5' }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      <path d="M7 4v16M17 4v16M3 8h8M13 16h8" />
    </svg>
  );
}

/** Кнопки «В обране» і «Порівняти» поверх фото на картці авто. */
export function CarActions({ carId, className = '' }) {
  const { isFavorite, toggleFavorite, inCompare, toggleCompare } = useGarage();
  const fav = isFavorite(carId);
  const cmp = inCompare(carId);
  const base = 'flex h-9 w-9 items-center justify-center rounded-full shadow-sm ring-1 transition';
  return (
    <div className={`flex gap-2 ${className}`}>
      <button
        type="button"
        title={fav ? 'Прибрати з обраного' : 'Додати в обране'}
        aria-pressed={fav}
        onClick={() => toggleFavorite(carId)}
        className={`${base} ${fav ? 'bg-rose-500 text-white ring-rose-500' : 'bg-white/90 text-slate-600 ring-slate-200 hover:text-rose-500'}`}
      >
        <HeartIcon filled={fav} />
      </button>
      <button
        type="button"
        title={cmp ? 'Прибрати з порівняння' : 'Додати до порівняння'}
        aria-pressed={cmp}
        onClick={() => toggleCompare(carId)}
        className={`${base} ${cmp ? 'bg-brand-600 text-white ring-brand-600' : 'bg-white/90 text-slate-600 ring-slate-200 hover:text-brand-700'}`}
      >
        <CompareIcon />
      </button>
    </div>
  );
}

/** Панель внизу екрана: скільки авто в порівнянні + перехід до таблиці. */
export function CompareBar() {
  const { compare, clearCompare, notice } = useGarage();
  const { pathname } = useLocation();
  if ((!compare.length && !notice) || pathname === '/compare') return null;
  return (
    <div className="no-print fixed inset-x-0 bottom-4 z-40 flex justify-center px-4">
      <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-night px-5 py-3 text-sm text-white shadow-xl ring-1 ring-white/10">
        {notice ? (
          <span>{notice}</span>
        ) : (
          <>
            <CompareIcon className="h-5 w-5 text-brand-300" />
            <span>У порівнянні: <b>{compare.length}</b> з {COMPARE_LIMIT}</span>
            {compare.length >= 2 ? (
              <Link to="/compare" className="rounded-lg bg-white px-3 py-1.5 font-semibold text-night hover:bg-[#eef6ff]">Порівняти</Link>
            ) : (
              <span className="text-white/60">додайте ще одне авто</span>
            )}
            <button type="button" className="text-white/70 hover:text-white" onClick={clearCompare}>Очистити</button>
          </>
        )}
      </div>
    </div>
  );
}
