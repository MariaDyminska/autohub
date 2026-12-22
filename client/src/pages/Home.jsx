import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../api/client.js';
import CarCard from '../components/CarCard.jsx';
import CarImage from '../components/CarImage.jsx';
import { Spinner } from '../components/ui.jsx';
import Mascot from '../components/Mascot.jsx';
import { useReference } from '../utils/useReference.js';
import { formatNumber, formatUsd, LABELS, plural } from '../utils/format.js';

const YEAR = new Date().getFullYear();
const QUICK = [
  ['До $20 000', { priceMax: '20000' }],
  ['Позашляховики', { bodyType: 'suv' }],
  ['Гібриди', { text: 'гібрид' }],
  ['Електро', { text: 'електро' }],
  [`${YEAR - 1}–${YEAR} рік`, { yearMin: String(YEAR - 1) }],
  ['Автомат до $30 000', { transmission: 'automatic', priceMax: '30000' }],
];
const BODIES = ['suv', 'sedan', 'hatchback', 'wagon', 'coupe'];
const SERVICES = [
  ['Тест-драйв онлайн', 'Вільні години в розкладі видно одразу', '/catalog', 'M8 2v4M16 2v4M3 10h18M5 4h14a2 2 0 0 1 2 2v14H3V6a2 2 0 0 1 2-2z'],
  ['Кредит від 0 %', 'П’ять банків-партнерів в одному калькуляторі', '/credit', 'M3 10h18M5 6h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2zM7 15h3'],
  ['Trade-in за хвилину', 'Оцінка вашого авто і залік у покупку', '/trade-in', 'M4 7h13l-3-3M20 17H7l3 3'],
  ['Порівняння авто', 'Сім критеріїв і підказка, що вигідніше', '/compare', 'M9 3v18M15 3v18M4 8h5M15 16h5'],
];

function greeting() {
  const h = new Date().getHours();
  if (h < 5) return ['Доброї ночі!', 'Я теж не сплю — шукаймо авто разом.'];
  if (h < 12) return ['Доброго ранку!', 'Кава вже є, тепер підберемо авто.'];
  if (h < 18) return ['Доброго дня!', 'Я Єнот, механік AutoHub. Напиши, що шукаєш, — знайду.'];
  return ['Доброго вечора!', 'Саме час спокійно погортати каталог.'];
}

const toQuery = (obj) => new URLSearchParams(Object.entries(obj).filter(([, v]) => v !== '' && v != null)).toString();

/** Великий блок пошуку, як на сайтах оголошень: умова, марка, модель, кузов, рік, ціна + живий лічильник. */
function SearchPanel({ stats }) {
  const ref = useReference();
  const navigate = useNavigate();
  const [f, setF] = useState({ condition: '', brandId: '', modelId: '', bodyType: '', yearMin: '', priceMax: '' });
  const [text, setText] = useState('');
  const [count, setCount] = useState(null);
  const brand = ref?.brands.find((b) => b.id === f.brandId);
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value, ...(k === 'brandId' ? { modelId: '' } : {}) }));

  useEffect(() => {
    const t = setTimeout(() => api('/cars', { query: { ...f, limit: 1 } }).then((d) => setCount(d.total)).catch(() => {}), 200);
    return () => clearTimeout(t);
  }, [f]);

  return (
    <div className="rounded-lg bg-white p-4 text-ink shadow-xl sm:p-5">
      <div className="flex gap-1 border-b border-slate-200 text-sm">
        {[['', 'Усі'], ['used', 'Вживані'], ['new', 'Нові']].map(([v, l]) => (
          <button key={l} type="button" onClick={() => setF((x) => ({ ...x, condition: v }))}
            className={`-mb-px border-b-2 px-3 py-2 font-semibold ${f.condition === v ? 'border-brand-600 text-slate-900' : 'border-transparent text-slate-500 hover:text-slate-800'}`}>
            {l}{stats && <span className="ml-1 font-normal text-slate-400">{formatNumber(v === 'new' ? stats.new : v === 'used' ? stats.used : stats.total)}</span>}
          </button>
        ))}
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <select className="input" value={f.brandId} onChange={set('brandId')} aria-label="Марка">
          <option value="">Марка</option>
          {ref?.brands.map((b) => <option key={b.id} value={b.id}>{b.name}{stats?.byBrand[b.id] ? ` (${stats.byBrand[b.id]})` : ''}</option>)}
        </select>
        <select className="input" value={f.modelId} onChange={set('modelId')} disabled={!brand} aria-label="Модель">
          <option value="">Модель</option>
          {brand?.models.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
        </select>
        <select className="input" value={f.bodyType} onChange={set('bodyType')} aria-label="Тип кузова">
          <option value="">Тип кузова</option>
          {Object.entries(LABELS.bodyType).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <select className="input" value={f.yearMin} onChange={set('yearMin')} aria-label="Рік від">
          <option value="">Рік від</option>
          {Array.from({ length: 12 }, (_, i) => YEAR - i).map((y) => <option key={y} value={y}>від {y}</option>)}
        </select>
        <select className="input" value={f.priceMax} onChange={set('priceMax')} aria-label="Ціна до">
          <option value="">Ціна до</option>
          {[10000, 15000, 20000, 25000, 30000, 40000, 50000, 70000, 100000].map((p) => <option key={p} value={p}>до {formatUsd(p)}</option>)}
        </select>
        <button type="button" className="btn-accent py-3 text-base" onClick={() => navigate(`/catalog?${toQuery(f)}`)}>
          {count === null ? 'Шукати' : `Показати ${formatNumber(count)} ${plural(count, 'авто', 'авто', 'авто')}`}
        </button>
      </div>
      <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (text.trim()) navigate(`/catalog?${toQuery({ text: text.trim() })}`); }}>
        <div className="relative flex-1">
          <svg viewBox="0 0 24 24" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-brand-600" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
          <input className="input pl-9" aria-label="Розумний пошук" value={text} onChange={(e) => setText(e.target.value)} placeholder="Розумний пошук своїми словами: «сімейний кросовер до 40 тисяч, автомат»" />
        </div>
        <button type="submit" className="btn-secondary">Знайти</button>
      </form>
      <p className="mt-3 text-sm text-slate-500">
        Не знаєте, що обрати?{' '}
        <Link to="/pidbir" className="font-semibold text-brand-700 hover:underline">Пройдіть підбір за 7 запитаннями →</Link>
      </p>
    </div>
  );
}

export default function Home() {
  const ref = useReference();
  const [stats, setStats] = useState(null);
  const [fresh, setFresh] = useState(null);
  const [cheap, setCheap] = useState(null);
  useEffect(() => {
    api('/cars/stats').then(setStats).catch(() => {});
    api('/cars', { query: { limit: 8 } }).then((d) => setFresh(d.items));
    api('/cars', { query: { limit: 4, condition: 'used', sort: 'priceAsc' } }).then((d) => setCheap(d.items));
  }, []);

  const brands = (ref?.brands || []).map((b) => ({ ...b, count: stats?.byBrand[b.id] || 0 })).sort((a, b) => b.count - a.count);

  return (
    <>
      <section className="relative overflow-hidden bg-gradient-to-br from-graphite-900 via-graphite-800 to-graphite-700 text-white">
        <div className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full bg-[#9f1239]/35 blur-3xl" />
        <div className="container-page relative py-10 lg:py-14">
          <h1 className="text-3xl font-extrabold leading-tight sm:text-4xl">
            {stats ? `${formatNumber(stats.total)} авто в наявності` : 'Авто в наявності'} <span className="text-[#f4a3b4]">у Львові</span>
          </h1>
          <p className="mt-2 max-w-2xl text-white/80">Нові та перевірені авто з пробігом. Кредит від 0 %, trade-in і тест-драйв онлайн.</p>
          <div className="mt-6 max-w-4xl"><SearchPanel stats={stats} /></div>
          <div className="pointer-events-none absolute bottom-0 right-4 hidden flex-col items-end xl:flex">
            <div className="mr-10 max-w-[14rem] rounded-2xl rounded-br-sm bg-white px-4 py-3 text-sm text-slate-700 shadow-lg">
              <b className="text-slate-900">{greeting()[0]}</b> {greeting()[1]}
            </div>
            <Mascot size={140} />
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            {QUICK.map(([label, q]) => (
              <Link key={label} to={`/catalog?${toQuery(q)}`} className="rounded-full border border-white/30 bg-white/10 px-3 py-1 text-sm hover:bg-white/20">{label}</Link>
            ))}
          </div>
        </div>
      </section>

      <section className="container-page py-10">
        <h2 className="text-xl font-bold sm:text-2xl">Популярні марки</h2>
        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
          {brands.map((b) => (
            <Link key={b.id} to={`/catalog?brandId=${b.id}`} className="card flex items-center gap-3 px-3 py-3 hover:border-brand-300">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-100 text-sm font-extrabold text-slate-700">{b.name.slice(0, 2).toUpperCase()}</span>
              <span className="min-w-0">
                <span className="block truncate font-semibold text-slate-800">{b.name}</span>
                <span className="text-xs text-slate-500">{formatNumber(b.count)} авто</span>
              </span>
            </Link>
          ))}
        </div>
      </section>

      <section className="container-page pb-10">
        <h2 className="text-xl font-bold sm:text-2xl">Тип кузова</h2>
        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
          {BODIES.map((t, i) => (
            <Link key={t} to={`/catalog?bodyType=${t}`} className="card flex flex-col items-center px-3 pb-3 pt-2 text-center hover:border-brand-300">
              <CarImage bodyType={t} color={['Сріблястий', 'Білий', 'Червоний', 'Синій', 'Чорний'][i]} className="h-20 w-full bg-none" />
              <span className="font-semibold text-slate-800">{LABELS.bodyType[t]}</span>
              <span className="text-xs text-slate-500">{formatNumber(stats?.byBody[t] || 0)} авто</span>
            </Link>
          ))}
        </div>
      </section>

      {[['Нові оголошення', '/catalog', fresh], ['Вживані за найкращою ціною', '/catalog?condition=used&sort=priceAsc', cheap]].map(([title, link, items]) => (
        <section key={title} className="container-page mb-10">
          <div className="flex items-end justify-between">
            <h2 className="text-xl font-bold sm:text-2xl">{title}</h2>
            <Link to={link} className="text-sm font-semibold text-brand-700 hover:underline">Дивитися всі →</Link>
          </div>
          {!items ? <Spinner /> : (
            <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {items.map((c) => <CarCard key={c.id} car={c} />)}
            </div>
          )}
        </section>
      ))}

      <section className="border-y border-slate-200 bg-white">
        <div className="container-page grid gap-6 py-8 sm:grid-cols-2 lg:grid-cols-4">
          {SERVICES.map(([title, text, to, d]) => (
            <Link key={title} to={to} className="group flex gap-3">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-700 group-hover:bg-brand-600 group-hover:text-white">
                <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>
              </span>
              <span>
                <span className="block font-semibold text-slate-900 group-hover:text-brand-700">{title}</span>
                <span className="text-sm text-slate-500">{text}</span>
              </span>
            </Link>
          ))}
        </div>
      </section>
    </>
  );
}
