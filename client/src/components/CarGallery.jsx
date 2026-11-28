import { useEffect, useState } from 'react';
import CarPhoto from './CarPhoto.jsx';

/**
 * Галерея оголошення: велике фото + мініатюри (до 4 фото з Wikimedia Commons
 * або власні посилання менеджера). Без фото — фото моделі або ілюстрація (CarPhoto).
 */
export default function CarGallery({ car, children }) {
  const photos = car.photos || [];
  const [index, setIndex] = useState(0);
  const [broken, setBroken] = useState({});
  useEffect(() => {
    setIndex(0);
    setBroken({});
  }, [car.id]);

  const visible = photos.map((p, i) => ({ ...p, i })).filter((p) => !broken[p.i]);
  const current = visible.find((p) => p.i === index) || visible[0];

  return (
    <div className="card overflow-hidden">
      <div className="relative">
        {current ? (
          <div className="h-80 overflow-hidden bg-slate-100">
            <img
              key={current.url}
              src={current.url}
              alt={`${car.title} ${car.year} — фото ${current.i + 1}`}
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover"
              onError={() => setBroken((b) => ({ ...b, [current.i]: true }))}
            />
          </div>
        ) : (
          <CarPhoto car={car} large className="h-80" />
        )}
        {children}
        {current?.source && (
          <a href={current.source} target="_blank" rel="noreferrer" className="absolute bottom-2 right-3 rounded bg-black/50 px-2 py-0.5 text-[11px] text-white/90 hover:text-white">
            Фото: Wikimedia Commons
          </a>
        )}
        {visible.length > 1 && (
          <span className="absolute bottom-2 left-3 rounded bg-black/50 px-2 py-0.5 text-xs text-white">
            {visible.indexOf(current) + 1} / {visible.length}
          </span>
        )}
      </div>
      {visible.length > 1 && (
        <div className="flex gap-2 overflow-x-auto p-3">
          {visible.map((p) => (
            <button
              key={p.url}
              type="button"
              onClick={() => setIndex(p.i)}
              className={`h-16 w-24 shrink-0 overflow-hidden rounded-lg ring-2 transition ${p === current ? 'ring-brand-500' : 'ring-transparent opacity-70 hover:opacity-100'}`}
              aria-label={`Фото ${p.i + 1}`}
            >
              <img src={p.thumb || p.url} alt="" loading="lazy" referrerPolicy="no-referrer" className="h-full w-full object-cover" onError={() => setBroken((b) => ({ ...b, [p.i]: true }))} />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
