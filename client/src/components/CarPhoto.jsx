import { useEffect, useState } from 'react';
import CarImage from './CarImage.jsx';

/**
 * Фото авто з довідника моделей (Wikimedia Commons або посилання менеджера).
 * Якщо сервер не зміг отримати фото, браузер сам запитує його у Wikipedia REST API
 * (за назвою статті car.wiki). Якщо фото немає або воно не завантажилось —
 * показуємо векторну ілюстрацію кузова.
 * large — повнорозмірне фото (сторінка авто), інакше — мініатюра (картки, таблиці).
 */

const cache = new Map(); // назва статті → Promise<{ url, thumb } | null>

/** Посилання на копію зображення потрібної ширини (як на сервері, services/photos.js). */
function sized(summary, width) {
  const original = summary.originalimage;
  const thumb = summary.thumbnail;
  if (!original?.source) return thumb?.source || '';
  if (!thumb?.source || original.width <= width) return original.source;
  return thumb.source.replace(/\/\d+px-([^/]+)$/, `/${width}px-$1`);
}

function loadWikiPhoto(title) {
  if (!cache.has(title)) {
    const request = fetch(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((s) => (s && (s.originalimage || s.thumbnail) ? { url: sized(s, 960), thumb: sized(s, 500) } : null))
      .catch(() => null);
    cache.set(title, request);
  }
  return cache.get(title);
}

export default function CarPhoto({ car, large = false, className = '' }) {
  const own = large ? car.photoUrl || car.photoThumb : car.photoThumb || car.photoUrl;
  const [wikiSrc, setWikiSrc] = useState('');
  const [failed, setFailed] = useState(false);
  const src = own || wikiSrc;

  useEffect(() => {
    setFailed(false);
    setWikiSrc('');
    if (own || !car.wiki) return undefined;
    let active = true;
    loadWikiPhoto(car.wiki).then((p) => {
      if (active && p) setWikiSrc(large ? p.url : p.thumb);
    });
    return () => {
      active = false;
    };
  }, [own, car.wiki, large]);

  if (!src || failed) return <CarImage bodyType={car.bodyType} color={car.color} className={className} />;
  return (
    <div className={`overflow-hidden bg-slate-100 ${className}`}>
      <img
        src={src}
        alt={car.title || 'Фото автомобіля'}
        loading="lazy"
        referrerPolicy="no-referrer"
        className="h-full w-full object-cover"
        onError={() => setFailed(true)}
      />
    </div>
  );
}
