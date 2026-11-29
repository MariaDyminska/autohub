import { Link } from 'react-router-dom';
import CarPhoto from './CarPhoto.jsx';
import { CarActions } from './GarageButtons.jsx';
import StatusBadge from './StatusBadge.jsx';
import { formatNumber, formatUah, formatUsd, LABELS } from '../utils/format.js';

/** «сьогодні», «вчора», «5 днів тому» — як у стрічці оголошень. */
export function ago(iso) {
  if (!iso) return '';
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86400000);
  if (days <= 0) return 'сьогодні';
  if (days === 1) return 'вчора';
  const n10 = days % 10;
  const n100 = days % 100;
  const word = n10 === 1 && n100 !== 11 ? 'день' : n10 >= 2 && n10 <= 4 && (n100 < 12 || n100 > 14) ? 'дні' : 'днів';
  if (days < 30) return `${days} ${word} тому`;
  const months = Math.floor(days / 30);
  return months === 1 ? 'місяць тому' : `${months} ${months < 5 ? 'місяці' : 'місяців'} тому`;
}

const Icon = ({ d }) => (
  <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0 text-slate-400" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={d} />
  </svg>
);
const ICONS = {
  mileage: 'M12 13l4-4M3.3 17a9 9 0 1 1 17.4 0',
  place: 'M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11zM12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',
  fuel: 'M4 21V5a2 2 0 0 1 2-2h7a2 2 0 0 1 2 2v16M4 21h11M7 8h5M15 10h2a2 2 0 0 1 2 2v5a1.5 1.5 0 0 0 3 0V9l-3-3',
  gear: 'M6 4v16M12 4v16M18 4v8M6 12h12',
};

function Specs({ car, className = '' }) {
  return (
    <ul className={`grid grid-cols-2 gap-x-4 gap-y-1.5 text-sm text-slate-600 ${className}`}>
      <li className="flex items-center gap-1.5"><Icon d={ICONS.mileage} />{car.isNew ? 'Без пробігу' : `${formatNumber(car.mileage)} тис. км`}</li>
      <li className="flex items-center gap-1.5"><Icon d={ICONS.place} />Львів</li>
      <li className="flex items-center gap-1.5"><Icon d={ICONS.fuel} />{LABELS.fuel[car.fuel]}{car.engine ? `, ${car.engine} л` : ''}</li>
      <li className="flex items-center gap-1.5"><Icon d={ICONS.gear} />{LABELS.transmission[car.transmission]}</li>
    </ul>
  );
}

function Badge({ car }) {
  return (
    <span className={`absolute left-2 top-2 rounded px-2 py-0.5 text-xs font-bold ${car.isNew ? 'bg-brand-600 text-white' : 'bg-graphite-800/85 text-white'}`}>
      {car.isNew ? 'Нове' : 'З пробігом'}
    </span>
  );
}

function PhotoCount({ car }) {
  const n = car.photos?.length || 0;
  if (n < 2) return null;
  return (
    <span className="absolute bottom-2 left-2 flex items-center gap-1 rounded bg-black/60 px-1.5 py-0.5 text-xs font-medium text-white">
      <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M4 7h3l2-3h6l2 3h3v13H4z" /><circle cx="12" cy="13" r="3.5" /></svg>
      {n}
    </span>
  );
}

/** Горизонтальне оголошення для стрічки каталогу: фото зліва, дані справа. */
function CarRow({ car, showStatus, footer }) {
  return (
    <article className="card group flex flex-col overflow-hidden transition hover:border-brand-300 hover:shadow-md sm:flex-row">
      <Link to={`/cars/${car.id}`} className="relative block shrink-0 sm:w-72">
        <CarPhoto car={car} className="h-52 sm:h-full sm:min-h-[12.5rem]" />
        <Badge car={car} />
        <PhotoCount car={car} />
      </Link>
      <div className="flex min-w-0 flex-1 flex-col gap-2 p-4">
        <div className="flex items-start justify-between gap-3">
          <Link to={`/cars/${car.id}`} className="text-lg font-bold leading-tight text-brand-700 hover:underline">
            {car.title} {car.trim} {car.year}
          </Link>
          <CarActions carId={car.id} className="shrink-0" />
        </div>
        <div className="flex flex-wrap items-baseline gap-x-3">
          <span className="text-2xl font-extrabold text-slate-900">{formatUsd(car.price)}</span>
          <span className="text-sm text-slate-500">{formatUah(car.priceUah)}</span>
          {(showStatus || car.status === 'reserved') && <StatusBadge status={car.status} />}
        </div>
        <Specs car={car} className="mt-1 max-w-md" />
        <div className="flex flex-wrap gap-1.5 text-xs">
          {car.vinVerified && <span className="rounded border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 font-medium text-emerald-700" title="Формат, контрольна цифра і рік у VIN перевірені за ISO 3779">✓ VIN перевірено</span>}
          <span className="rounded border border-slate-200 px-1.5 py-0.5 text-slate-600">{car.color}</span>
          <span className="rounded border border-slate-200 px-1.5 py-0.5 text-slate-600">{car.power} к.с.</span>
          {LABELS.bodyType[car.bodyType] && <span className="rounded border border-slate-200 px-1.5 py-0.5 text-slate-600">{LABELS.bodyType[car.bodyType]}</span>}
        </div>
        {car.description && <p className="line-clamp-2 text-sm text-slate-600">{car.description}</p>}
        <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-1 text-xs text-slate-400">
          <span>Додано {ago(car.createdAt)}{car.views ? ` · ${formatNumber(car.views)} переглядів` : ''}</span>
          {car.similarity && <span>Схожість {car.similarity}%</span>}
        </div>
        {footer}
      </div>
    </article>
  );
}

/**
 * Картка авто — повторно використовуваний компонент.
 * layout="row" — горизонтальне оголошення (стрічка каталогу), інакше — плитка
 * (головна сторінка, «Схожі авто», «Обране», особистий кабінет).
 */
export default function CarCard({ car, compact = false, showStatus = false, footer = null, layout = 'tile' }) {
  if (layout === 'row') return <CarRow car={car} showStatus={showStatus} footer={footer} />;
  return (
    <article className="card group relative flex flex-col overflow-hidden transition hover:border-brand-300 hover:shadow-md">
      <Link to={`/cars/${car.id}`} className="relative block">
        <CarPhoto car={car} className={compact ? 'h-28' : 'h-44'} />
        <Badge car={car} />
        {!compact && <PhotoCount car={car} />}
      </Link>
      {!compact && <CarActions carId={car.id} className="absolute right-2 top-2" />}
      <div className="flex flex-1 flex-col gap-1.5 p-3.5">
        <div className="flex items-start justify-between gap-2">
          <Link to={`/cars/${car.id}`} className="font-semibold leading-tight text-brand-700 hover:underline">
            {car.title} {car.year}
          </Link>
          {(showStatus || car.status === 'reserved') && <StatusBadge status={car.status} />}
        </div>
        <div>
          <span className="text-xl font-extrabold text-slate-900">{formatUsd(car.price)}</span>
          {!compact && <span className="ml-2 text-xs text-slate-500">{formatUah(car.priceUah)}</span>}
        </div>
        {!compact && <Specs car={car} className="mt-auto border-t border-slate-100 pt-2.5 text-xs" />}
        {car.similarity && <div className="text-xs text-slate-500">Схожість {car.similarity}%</div>}
        {footer}
      </div>
    </article>
  );
}
