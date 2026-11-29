import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/client.js';
import CarCard from '../components/CarCard.jsx';
import { EmptyState, Spinner } from '../components/ui.jsx';
import { useGarage } from '../context/GarageContext.jsx';

/** Обрані авто клієнта (зберігаються в браузері). Продані авто автоматично зникають зі списку. */
export default function Favorites() {
  const { favorites } = useGarage();
  const [items, setItems] = useState(null);
  const key = favorites.join(',');

  useEffect(() => {
    if (!favorites.length) {
      setItems([]);
      return;
    }
    api('/cars/batch', { query: { ids: key } }).then((d) => setItems(d.items));
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!items) return <Spinner />;
  // Порядок як у списку обраного (останні додані — першими)
  const visible = favorites.map((id) => items.find((c) => c.id === id)).filter(Boolean);

  return (
    <div className="container-page py-10">
      <h1 className="text-3xl font-bold">Обране</h1>
      <p className="mt-2 text-slate-600">Авто, які ви позначили сердечком. Додайте 2–3 з них до порівняння, щоб система підказала оптимальний варіант.</p>
      {visible.length ? (
        <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {visible.map((c) => <CarCard key={c.id} car={c} />)}
        </div>
      ) : (
        <div className="mt-8">
          <EmptyState mood="happy" title="Гараж поки порожній" text="Тицни сердечко на картці авто — і Гайка поставить його сюди, щоб не загубилося." action={<Link to="/catalog" className="btn-primary">До каталогу</Link>} />
        </div>
      )}
    </div>
  );
}
