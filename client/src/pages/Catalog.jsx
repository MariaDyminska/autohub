import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../api/client.js';
import CarCard from '../components/CarCard.jsx';
import { EmptyState, Pagination, Spinner } from '../components/ui.jsx';
import { useReference } from '../utils/useReference.js';
import { formatNumber, LABELS, plural } from '../utils/format.js';
import { unlock } from '../utils/stickers.js';

const FILTER_KEYS = ['condition', 'text', 'search', 'brandId', 'modelId', 'bodyType', 'fuel', 'transmission', 'priceMin', 'priceMax', 'yearMin', 'yearMax', 'mileageMax', 'sort', 'page'];

export default function Catalog() {
  const ref = useReference();
  const [params, setParams] = useSearchParams();
  const [data, setData] = useState(null);
  const [showFilters, setShowFilters] = useState(false);
  const query = useMemo(() => Object.fromEntries(FILTER_KEYS.map((k) => [k, params.get(k) || ''])), [params]);

  useEffect(() => {
    setData(null);
    api('/cars', { query: { ...query, limit: 15 } }).then((d) => {
      setData(d);
      if (d.understood) unlock('smart-search');
    });
    window.scrollTo({ top: 0 });
  }, [query]);

  const update = (patch) => {
    const next = { ...query, ...patch };
    if (!('page' in patch)) next.page = '';
    setParams(Object.fromEntries(Object.entries(next).filter(([, v]) => v !== '')));
  };
  const brand = ref?.brands.find((b) => b.id === query.brandId);
  const input = (key, placeholder, type = 'number') => (
    <input className="input" type={type} placeholder={placeholder} defaultValue={query[key]} onBlur={(e) => e.target.value !== query[key] && update({ [key]: e.target.value })} onKeyDown={(e) => e.key === 'Enter' && update({ [key]: e.target.value })} />
  );

  const SORTS = [['newest', 'Нові оголошення'], ['priceAsc', 'Дешевші'], ['priceDesc', 'Дорожчі'], ['yearDesc', 'Новіший рік'], ['mileageAsc', 'Менший пробіг']];
  const title = query.condition === 'new' ? 'Нові авто' : query.condition === 'used' ? 'Вживані авто' : 'Усі авто';

  return (
    <div className="container-page py-6">
      <nav className="text-sm text-slate-500"><Link to="/" className="hover:text-brand-700">Головна</Link> › <span className="text-slate-700">{title}</span>{brand && <> › <span className="text-slate-700">{brand.name}</span></>}</nav>
      <div className="mt-2 flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-2xl font-bold sm:text-3xl">
          {title}{brand ? ` ${brand.name}` : ''} у Львові
          {data && <span className="ml-3 align-middle text-base font-normal text-slate-500">{formatNumber(data.total)} {plural(data.total, 'оголошення', 'оголошення', 'оголошень')}</span>}
        </h1>
      </div>
      <form
        key={`t${query.text}`}
        className="mt-4 flex gap-2"
        onSubmit={(e) => { e.preventDefault(); update({ text: new FormData(e.currentTarget).get('text').trim() }); }}
      >
        <input name="text" className="input flex-1 py-3" defaultValue={query.text} placeholder="Опишіть, що шукаєте: «кросовер до 40 тисяч», «тойота гібрид 2024», «дизель універсал»" />
        <button type="submit" className="btn-accent px-6">Знайти</button>
      </form>
      {data?.understood && (
        <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-slate-600">
          Шукаємо: <span className="rounded bg-brand-50 px-2 py-0.5 font-medium text-brand-700">{data.understood}</span>
          <button type="button" className="text-slate-400 hover:text-rose-600" onClick={() => update({ text: '' })}>✕ скинути</button>
        </div>
      )}
      <div className="mt-5 grid gap-6 lg:grid-cols-[270px_minmax(0,1fr)]">
        <button type="button" className="btn-secondary w-full lg:hidden" onClick={() => setShowFilters((v) => !v)}>
          {showFilters ? 'Сховати фільтри' : 'Фільтри'}
        </button>
        <aside key={params.toString()} className={`card h-fit space-y-4 p-4 lg:sticky lg:top-20 lg:block ${showFilters ? '' : 'hidden'}`}>
          <div className="grid grid-cols-3 overflow-hidden rounded-lg border border-slate-300 text-sm">
            {[['', 'Усі'], ['used', 'Вживані'], ['new', 'Нові']].map(([v, l]) => (
              <button key={l} type="button" onClick={() => update({ condition: v })} className={`py-2 font-medium ${query.condition === v ? 'bg-brand-600 text-white' : 'text-slate-600 hover:bg-slate-50'}`}>{l}</button>
            ))}
          </div>
          <div>
            <span className="label">Пошук за назвою</span>
            {input('search', 'Модель, комплектація, колір', 'text')}
          </div>
          <div>
            <span className="label">Марка</span>
            <select className="input" value={query.brandId} onChange={(e) => update({ brandId: e.target.value, modelId: '' })}>
              <option value="">Усі марки</option>
              {ref?.brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          </div>
          <div>
            <span className="label">Модель</span>
            <select className="input" value={query.modelId} disabled={!brand} onChange={(e) => update({ modelId: e.target.value })}>
              <option value="">Усі моделі</option>
              {brand?.models.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select>
          </div>
          <div>
            <span className="label">Тип кузова</span>
            <select className="input" value={query.bodyType} onChange={(e) => update({ bodyType: e.target.value })}>
              <option value="">Будь-який</option>
              {Object.entries(LABELS.bodyType).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div><span className="label">Ціна від, $</span>{input('priceMin', '0')}</div>
            <div><span className="label">до, $</span>{input('priceMax', '∞')}</div>
            <div><span className="label">Рік від</span>{input('yearMin', '2010')}</div>
            <div><span className="label">до</span>{input('yearMax', String(new Date().getFullYear()))}</div>
          </div>
          <div><span className="label">Пробіг до, тис. км</span>{input('mileageMax', '200')}</div>
          <div>
            <span className="label">Пальне</span>
            <select className="input" value={query.fuel} onChange={(e) => update({ fuel: e.target.value })}>
              <option value="">Будь-яке</option>
              {Object.entries(LABELS.fuel).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </div>
          <div>
            <span className="label">Коробка</span>
            <select className="input" value={query.transmission} onChange={(e) => update({ transmission: e.target.value })}>
              <option value="">Будь-яка</option>
              {Object.entries(LABELS.transmission).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </div>
          <button type="button" className="btn-secondary w-full" onClick={() => setParams({})}>Скинути фільтри</button>
        </aside>

        <section>
          <div className="mb-3 flex flex-wrap items-center gap-1 border-b border-slate-200 text-sm">
            <span className="mr-2 text-slate-500">Сортувати:</span>
            {SORTS.map(([k, l]) => (
              <button key={k} type="button" onClick={() => update({ sort: k })} className={`-mb-px border-b-2 px-2.5 py-2 font-medium ${(query.sort || 'newest') === k ? 'border-brand-600 text-brand-700' : 'border-transparent text-slate-600 hover:text-slate-900'}`}>{l}</button>
            ))}
          </div>
          {!data ? <Spinner /> : data.items.length === 0 ? (
            <EmptyState title="Таких авто поки немає" text="Гайка перерила весь склад. Спробуйте прибрати один із фільтрів або написати запит інакше." action={<button type="button" className="btn-secondary" onClick={() => setParams({})}>Скинути фільтри</button>} />
          ) : (
            <>
              <div className="space-y-3">
                {data.items.map((c) => <CarCard key={c.id} car={c} layout="row" />)}
              </div>
              <div className="mt-8">
                <Pagination page={data.page} pages={data.pages} onChange={(p) => update({ page: String(p) })} />
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
