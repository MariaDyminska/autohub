import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import CarCard from '../components/CarCard.jsx';
import CarGallery from '../components/CarGallery.jsx';
import { CarActions } from '../components/GarageButtons.jsx';
import CreditOffers from '../components/CreditOffers.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import TestDriveBooking from '../components/TestDriveBooking.jsx';
import { EmptyState, Spinner, Tabs } from '../components/ui.jsx';
import { useReference } from '../utils/useReference.js';
import { formatNumber, formatUah, formatUsd, LABELS } from '../utils/format.js';
import { trackCarView } from '../utils/stickers.js';

export default function CarDetails() {
  const { id } = useParams();
  const { user, isAdmin } = useAuth();
  const ref = useReference();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [tab, setTab] = useState('drive');
  const [credit, setCredit] = useState(null);

  useEffect(() => {
    setData(null);
    setCredit(null);
    api(`/cars/${id}`)
      .then((d) => {
        setData(d);
        trackCarView(d.item.id);
        const price = d.item.price;
        return api('/credit/compare', { method: 'POST', body: { price, downPayment: Math.round(price * 0.3), term: 48 } });
      })
      .then((c) => c && setCredit(c))
      .catch((e) => setError(e.message));
  }, [id]);

  if (error) return <div className="container-page py-16"><EmptyState title="Авто не знайдено" text={error} action={<Link to="/catalog" className="btn-primary">До каталогу</Link>} /></div>;
  if (!data) return <Spinner />;

  const car = data.item;
  const optionNames = car.options.map((o) => ref?.meta.options[o] || o);
  const specs = [
    ['Стан', car.isNew ? 'Нове авто' : `З пробігом, ${LABELS.condition[car.condition].toLowerCase()}`],
    ['Рік випуску', car.year],
    ['Пробіг', car.isNew ? '—' : `${formatNumber(car.mileage)} тис. км`],
    ['Комплектація', car.trim],
    ['Двигун', car.fuel === 'electric' ? `Електродвигун, ${car.power} к.с.` : `${car.engine} л, ${car.power} к.с., ${LABELS.fuel[car.fuel].toLowerCase()}`],
    ['Коробка передач', LABELS.transmission[car.transmission]],
    ['Тип кузова', LABELS.bodyType[car.bodyType]],
    ['Колір', car.color],
    ...(car.isNew ? [] : [['Власників', car.owners], ['ДТП', LABELS.accidents[car.accidents]]]),
    ['VIN', `${car.vin}${car.vinRegion ? ` (${car.vinRegion})` : ''}`],
  ];
  const bestCredit = credit?.offers.find((o) => o.eligible);

  return (
    <div className="container-page py-10">
      <Link to="/catalog" className="text-sm text-brand-700 hover:underline">← До каталогу</Link>
      <div className="mt-4 grid gap-6 lg:grid-cols-[minmax(0,1fr)_400px]">
        <div className="space-y-6">
          <CarGallery car={car}>
            <CarActions carId={car.id} className="absolute right-4 top-4" />
          </CarGallery>
          <div className="card p-6">
            <h2 className="text-lg font-semibold">Характеристики</h2>
            <dl className="mt-4 grid gap-x-8 gap-y-3 sm:grid-cols-2">
              {specs.map(([k, v]) => (
                <div key={k} className="flex justify-between gap-4 border-b border-slate-100 pb-2 text-sm">
                  <dt className="text-slate-500">{k}</dt><dd className="text-right font-medium">{v}</dd>
                </div>
              ))}
            </dl>
            {optionNames.length > 0 && (
              <div className="mt-5 flex flex-wrap gap-2">
                {optionNames.map((o) => <span key={o} className="rounded-full bg-slate-100 px-3 py-1 text-xs text-slate-700">{o}</span>)}
              </div>
            )}
            {car.description && <p className="mt-5 text-sm leading-relaxed text-slate-700">{car.description}</p>}
            {car.vinCheck && <VinCheck check={car.vinCheck} />}
          </div>
          {car.status === 'available' && (
            <div className="card p-6">
              <Tabs active={tab} onChange={setTab} tabs={[{ id: 'drive', label: 'Запис на тест-драйв' }, { id: 'credit', label: 'Кредит на це авто' }]} />
              <div className="mt-5">
                {tab === 'drive' ? <TestDriveBooking carId={car.id} /> : (
                  <>
                    <p className="mb-3 text-sm text-slate-600">Розрахунок для першого внеску 30 % ({formatUsd(credit?.params.downPayment)}) на 48 місяців. Точні умови — у <Link to={`/credit?price=${car.price}`} className="text-brand-700">калькуляторі</Link>.</p>
                    {credit ? <CreditOffers offers={credit.offers} compact /> : <Spinner />}
                  </>
                )}
              </div>
            </div>
          )}
        </div>

        <aside className="space-y-4">
          <div className="card p-6 lg:sticky lg:top-24">
            <div className="flex items-start justify-between gap-2">
              <h1 className="text-2xl font-bold">{car.title}</h1>
              <StatusBadge status={car.status} />
            </div>
            <div className="text-slate-500">{car.year} · {car.trim}</div>
            <div className="mt-4 text-3xl font-extrabold">{formatUsd(car.price)}</div>
            <div className="text-sm text-slate-500">≈ {formatUah(car.priceUah)}</div>
            {bestCredit && <div className="mt-3 rounded-lg bg-brand-50 text-brand-800 p-3 text-sm">У кредит від <b>{formatUsd(bestCredit.monthly)}</b>/міс. ({bestCredit.bank})</div>}
            <div className="mt-5 space-y-2">
              {car.status === 'available' && !isAdmin && (
                <button type="button" className="btn-accent w-full py-3 text-base" onClick={() => (user ? navigate(`/order/${car.id}`) : navigate('/login', { state: { from: `/order/${car.id}` } }))}>
                  Оформити замовлення
                </button>
              )}
              <Link to="/trade-in" className="btn-secondary w-full">Оцінити своє авто для trade-in</Link>
            </div>
            <p className="mt-4 text-xs text-slate-500">Салон: м. Львів, вул. Городоцька, 300 · +380 32 200 00 00 · {car.views || 0} переглядів</p>
          </div>
        </aside>
      </div>

      {data.similar.length > 0 && (
        <section className="mt-12">
          <h2 className="text-xl font-bold">Схожі авто</h2>
          <div className="mt-4 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {data.similar.map((c) => <CarCard key={c.id} car={c} compact />)}
          </div>
        </section>
      )}
    </div>
  );
}

/** Результат перевірки VIN (ISO 3779): формат, контрольна цифра, рік, виробник. */
function VinCheck({ check }) {
  const rows = [
    [check.format, 'Формат: 17 символів без I, O, Q'],
    [check.checkDigit, check.checkDigit ? 'Контрольна цифра (9-й символ) збігається' : `Контрольна цифра не збігається (очікується «${check.expectedCheckDigit}»; частина європейських виробників її не використовує)`],
    [check.yearMatch, 'Код модельного року (10-й символ) відповідає року в оголошенні'],
  ];
  return (
    <div className={`mt-5 rounded-lg border p-4 ${check.ok ? 'border-emerald-200 bg-emerald-50' : 'border-amber-200 bg-amber-50'}`}>
      <div className={`font-semibold ${check.ok ? 'text-emerald-800' : 'text-amber-800'}`}>
        {check.ok ? '✓ VIN перевірено' : 'VIN потребує уточнення'} <span className="ml-1 font-mono text-sm font-normal">{check.vin}</span>
      </div>
      <ul className="mt-2 space-y-1 text-sm">
        {rows.map(([ok, text]) => (
          <li key={text} className={ok ? 'text-emerald-800' : 'text-amber-800'}>{ok ? '✓' : '✕'} {text}</li>
        ))}
        {(check.manufacturer || check.region) && <li className="text-slate-600">Виробник за WMI: {check.manufacturer || 'невідомий код'}{check.region ? `, регіон: ${check.region}` : ''}</li>}
      </ul>
    </div>
  );
}
