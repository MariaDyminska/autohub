import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/client.js';
import CarPhoto from '../components/CarPhoto.jsx';
import { EmptyState, Spinner } from '../components/ui.jsx';
import { useGarage } from '../context/GarageContext.jsx';
import { formatNumber, formatUah, formatUsd, LABELS } from '../utils/format.js';

const FORMAT = {
  price: formatUsd,
  year: (v) => v,
  mileage: (v) => (v === 0 ? 'Нове' : formatNumber(v)),
  power: (v) => v,
  pricePerHp: (v) => formatUsd(v),
  owners: (v) => (v === 0 ? '—' : v),
  accidents: (v) => ['Без ДТП', 'Незначні', 'Серйозне'][v],
};

/** Порівняння 2–3 авто: таблиця характеристик, найкращі значення та рекомендація системи. */
export default function Compare() {
  const { compare, removeCompare } = useGarage();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const key = compare.join(',');

  useEffect(() => {
    setError('');
    if (compare.length < 2) {
      setData(null);
      return;
    }
    setData(null);
    api('/cars/compare', { query: { ids: key } })
      .then(setData)
      .catch((e) => setError(e.message));
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  if (compare.length < 2 || error) {
    return (
      <div className="container-page py-16">
        <EmptyState
          mood="work"
          title="Додайте авто до порівняння"
          text={error || 'Натисніть кнопку порівняння на картках у каталозі — можна обрати від 2 до 3 авто.'}
          action={<Link to="/catalog" className="btn-primary">До каталогу</Link>}
        />
      </div>
    );
  }
  if (!data) return <Spinner />;

  const { items, criteria, totals, recommended, credit } = data;
  const winner = items[recommended];
  const cols = `minmax(150px,200px) repeat(${items.length}, minmax(180px,1fr))`;
  const Row = ({ label, children, muted }) => (
    <div className={`grid gap-4 border-b border-slate-100 px-5 py-3 text-sm ${muted ? 'bg-slate-50' : ''}`} style={{ gridTemplateColumns: cols }}>
      <div className="text-slate-500">{label}</div>
      {children}
    </div>
  );

  return (
    <div className="container-page py-10">
      <h1 className="text-3xl font-bold">Порівняння авто</h1>
      <p className="mt-2 text-slate-600">
        Зелений колір позначає найкраще значення критерію. Інтегральна оцінка розрахована методом зваженої суми.
      </p>

      <div className="card mt-6 flex flex-col gap-4 border-emerald-200 bg-emerald-50 p-5 sm:flex-row sm:items-center">
        <CarPhoto car={winner} className="h-24 w-40 shrink-0 rounded-xl" />
        <div className="flex-1">
          <div className="text-sm font-semibold uppercase tracking-wide text-emerald-700">Рекомендація системи</div>
          <div className="mt-1 text-xl font-bold">{winner.title} {winner.year}, {winner.trim}</div>
          <div className="text-sm text-slate-600">Найвища інтегральна оцінка: {formatNumber(totals[recommended], 1)} балів зі 100</div>
        </div>
        <Link to={`/cars/${winner.id}`} className="btn-primary">Перейти до авто</Link>
      </div>

      <div className="card mt-6 overflow-x-auto">
        <div className="min-w-[640px]">
          <div className="grid gap-4 border-b border-slate-200 p-5" style={{ gridTemplateColumns: cols }}>
            <div />
            {items.map((c) => (
              <div key={c.id} className="space-y-2">
                <CarPhoto car={c} className="h-28 rounded-xl" />
                <Link to={`/cars/${c.id}`} className="block font-semibold hover:text-brand-700">{c.title} {c.year}</Link>
                <div className="text-xs text-slate-500">{c.trim} · {c.isNew ? 'нове' : 'з пробігом'}</div>
                <button type="button" className="text-xs text-rose-600 hover:underline" onClick={() => removeCompare(c.id)}>Прибрати</button>
              </div>
            ))}
          </div>

          {criteria.map((k) => (
            <Row key={k.key} label={<>{k.label}<div className="text-xs text-slate-400">вага {formatNumber(k.weight * 100)} %, краще {k.better === 'max' ? 'більше' : 'менше'}</div></>}>
              {k.values.map((v, i) => (
                <div key={i} className={k.best[i] ? 'font-semibold text-emerald-700' : ''}>
                  {FORMAT[k.key](v)}
                  {k.key === 'price' && <div className="text-xs font-normal text-slate-500">≈ {formatUah(items[i].priceUah)}</div>}
                </div>
              ))}
            </Row>
          ))}

          <Row label="Пальне, двигун" muted>
            {items.map((c) => <div key={c.id}>{LABELS.fuel[c.fuel]}{c.engine ? `, ${c.engine} л` : ''}</div>)}
          </Row>
          <Row label="Коробка передач" muted>
            {items.map((c) => <div key={c.id}>{LABELS.transmission[c.transmission]}</div>)}
          </Row>
          <Row label="Кузов, колір" muted>
            {items.map((c) => <div key={c.id}>{LABELS.bodyType[c.bodyType]}, {c.color.toLowerCase()}</div>)}
          </Row>
          <Row label="Кредит (30 %, 48 міс.)" muted>
            {credit.map((o, i) => (
              <div key={i}>{o ? <><b>{formatUsd(o.monthly)}</b>/міс.<div className="text-xs text-slate-500">{o.bank}, {o.rate} %</div></> : '—'}</div>
            ))}
          </Row>
          <Row label={<b className="text-slate-900">Інтегральна оцінка</b>}>
            {totals.map((t, i) => (
              <div key={i}>
                <div className={`text-lg font-bold ${i === recommended ? 'text-emerald-700' : ''}`}>{formatNumber(t, 1)}</div>
                <div className="mt-1 h-2 rounded-full bg-slate-100">
                  <div className={`h-2 rounded-full ${i === recommended ? 'bg-emerald-500' : 'bg-brand-400'}`} style={{ width: `${t}%` }} />
                </div>
              </div>
            ))}
          </Row>
        </div>
      </div>
    </div>
  );
}
