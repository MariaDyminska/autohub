import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api/client.js';
import StatusBadge from '../StatusBadge.jsx';
import VehicleFields, { EMPTY_VEHICLE, vehiclePayload } from '../VehicleFields.jsx';
import { Alert, EmptyState, Field, Modal, Pagination, Spinner } from '../ui.jsx';
import { useReference } from '../../utils/useReference.js';
import { formatNumber, formatUsd, LABELS } from '../../utils/format.js';

const COLORS = ['Білий', 'Чорний', 'Сірий', 'Сріблястий', 'Синій', 'Червоний', 'Зелений', 'Бежевий'];
const EMPTY_EXTRA = { isNew: true, trim: 'Comfort', power: '150', color: 'Білий', vin: '', price: '', description: '', photoUrls: '' };

/** Склад салону: облік авто в наявності, додавання та редагування. */
export default function AdminCars() {
  const ref = useReference();
  const [status, setStatus] = useState('available');
  const [items, setItems] = useState(null);
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const PER_PAGE = 25;
  const [modal, setModal] = useState(null); // null | 'new' | car
  const [form, setForm] = useState(EMPTY_VEHICLE);
  const [extra, setExtra] = useState(EMPTY_EXTRA);
  const [errors, setErrors] = useState({});
  const [error, setError] = useState('');
  const [photoBusy, setPhotoBusy] = useState(false);

  const load = () => api('/admin/cars', { query: { status } }).then(setItems);
  useEffect(() => { setItems(null); setPage(1); load(); }, [status]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!ref) return <Spinner />;

  const open = (car) => {
    setErrors({});
    setError('');
    if (car) {
      setForm({ brandId: car.brandId, modelId: car.modelId, year: String(car.year), mileage: String(car.mileage), fuel: car.fuel, engine: String(car.engine || '1.6'), transmission: car.transmission, condition: car.condition, accidents: car.accidents, owners: String(car.owners || 1), options: car.options });
      setExtra({ isNew: car.isNew, trim: car.trim, power: String(car.power), color: car.color, vin: car.vin, price: String(car.price), description: car.description, photoUrls: (car.photos || []).map((p) => p.url).join('\n') });
    } else {
      setForm({ ...EMPTY_VEHICLE, year: String(new Date().getFullYear()), mileage: '0' });
      setExtra(EMPTY_EXTRA);
    }
    setModal(car || 'new');
  };

  const save = async () => {
    const body = { ...vehiclePayload(form), ...extra, power: Number(extra.power), price: Number(extra.price) };
    try {
      await api(modal === 'new' ? '/admin/cars' : `/admin/cars/${modal.id}`, { method: modal === 'new' ? 'POST' : 'PUT', body });
      setModal(null);
      load();
    } catch (e) {
      setErrors(e.errors);
      setError(e.message);
    }
  };

  /** Замінює фото оголошення на інші з Wikimedia Commons. */
  const refreshPhotos = async () => {
    setPhotoBusy(true);
    setError('');
    try {
      const car = await api(`/admin/cars/${modal.id}/photos/refresh`, { method: 'POST' });
      setExtra((x) => ({ ...x, photoUrls: (car.photos || []).map((p) => p.url).join('\n') }));
      load();
    } catch (e) {
      setError(e.message);
    } finally {
      setPhotoBusy(false);
    }
  };

  const remove = async (id) => {
    setError('');
    try {
      await api(`/admin/cars/${id}`, { method: 'DELETE' });
      load();
    } catch (e) {
      setError(e.message);
    }
  };
  const setX = (k) => (e) => setExtra({ ...extra, [k]: e.target.value });
  const needle = q.trim().toLowerCase();
  const found = (items || []).filter((c) => !needle || `${c.title} ${c.year} ${c.vin} ${c.color} ${c.trim}`.toLowerCase().includes(needle));
  const pages = Math.max(1, Math.ceil(found.length / PER_PAGE));
  const shown = found.slice((Math.min(page, pages) - 1) * PER_PAGE, Math.min(page, pages) * PER_PAGE);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {['available', 'reserved', 'sold'].map((s) => (
            <button key={s} type="button" onClick={() => setStatus(s)} className={`rounded-full px-3 py-1.5 text-sm ${status === s ? 'bg-brand-600 text-white' : 'bg-white text-slate-600 ring-1 ring-slate-200'}`}>
              {LABELS.carStatus[s]}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input className="input w-64" placeholder="Пошук: модель, рік, VIN…" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} />
          <button type="button" className="btn-primary" onClick={() => open(null)}>+ Додати авто</button>
        </div>
      </div>
      {items && <div className="text-sm text-slate-500">Знайдено: {formatNumber(found.length)} авто</div>}
      {!modal && <Alert>{error}</Alert>}
      {!items ? <Spinner /> : !found.length ? <EmptyState title="Авто з таким статусом немає" /> : (
        <div className="card overflow-x-auto">
          <table className="table-base">
            <thead><tr><th>Авто</th><th>Стан</th><th>VIN</th><th className="text-right">Ціна</th><th>Статус</th><th /></tr></thead>
            <tbody>
              {shown.map((c) => (
                <tr key={c.id}>
                  <td><Link to={`/cars/${c.id}`} className="font-medium hover:text-brand-700">{c.title} {c.year}</Link><div className="text-xs text-slate-500">{c.trim} · {c.color} · {c.power} к.с.</div></td>
                  <td>{c.isNew ? 'Нове' : `${formatNumber(c.mileage)} тис. км`}</td>
                  <td className="font-mono text-xs">{c.vin}</td>
                  <td className="text-right font-semibold">{formatUsd(c.price)}</td>
                  <td><StatusBadge status={c.status} /></td>
                  <td className="whitespace-nowrap text-right">
                    {c.status !== 'sold' && <button type="button" className="btn-ghost px-2 py-1" onClick={() => open(c)}>Змінити</button>}
                    {c.status === 'available' && <button type="button" className="btn-ghost px-2 py-1 text-rose-600" onClick={() => remove(c.id)}>Видалити</button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {pages > 1 && <div className="p-4"><Pagination page={Math.min(page, pages)} pages={pages} onChange={setPage} /></div>}
        </div>
      )}

      <Modal
        wide
        open={Boolean(modal)}
        title={modal === 'new' ? 'Нове авто на складі' : 'Редагування авто'}
        onClose={() => setModal(null)}
        footer={<><button type="button" className="btn-ghost" onClick={() => setModal(null)}>Скасувати</button><button type="button" className="btn-primary" onClick={save}>Зберегти</button></>}
      >
        <div className="space-y-5">
          <Alert>{error}</Alert>
          <div className="flex gap-2">
            {[[true, 'Нове авто'], [false, 'З пробігом']].map(([v, l]) => (
              <button key={l} type="button" onClick={() => { setExtra({ ...extra, isNew: v }); if (v) setForm({ ...form, mileage: '0' }); }} className={`btn flex-1 ${extra.isNew === v ? 'bg-brand-600 text-white' : 'border border-slate-300 bg-white'}`}>{l}</button>
            ))}
          </div>
          <VehicleFields form={form} setForm={setForm} errors={errors} brands={ref.brands} options={ref.meta.options} />
          <div className="grid gap-4 border-t border-slate-100 pt-5 sm:grid-cols-2">
            <Field label="Комплектація" error={errors.trim}><input className="input" value={extra.trim} onChange={setX('trim')} /></Field>
            <Field label="Потужність, к.с." error={errors.power}><input className="input" type="number" value={extra.power} onChange={setX('power')} /></Field>
            <Field label="Колір" error={errors.color}>
              <select className="input" value={extra.color} onChange={setX('color')}>{COLORS.map((c) => <option key={c}>{c}</option>)}</select>
            </Field>
            <Field label="VIN-код" error={errors.vin}><input className="input uppercase" maxLength={17} value={extra.vin} onChange={setX('vin')} /></Field>
            <Field label="Ціна, $" error={errors.price}><input className="input" type="number" value={extra.price} onChange={setX('price')} /></Field>
            <Field label="Опис" className="sm:col-span-2"><textarea className="input min-h-20" value={extra.description} onChange={setX('description')} /></Field>
          </div>
          <div className="space-y-3 border-t border-slate-100 pt-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="font-semibold">Фото оголошення</h4>
              {modal !== 'new' && (
                <button type="button" className="btn-secondary" onClick={refreshPhotos} disabled={photoBusy}>
                  {photoBusy ? 'Шукаємо…' : 'Підібрати інші фото'}
                </button>
              )}
            </div>
            {extra.photoUrls.trim() && (
              <div className="flex gap-2 overflow-x-auto">
                {extra.photoUrls.split('\n').filter(Boolean).map((u) => (
                  <img key={u} src={u} alt="" referrerPolicy="no-referrer" className="h-16 w-24 shrink-0 rounded-lg bg-slate-100 object-cover" />
                ))}
              </div>
            )}
            <Field label="Посилання на фото (по одному в рядку)" error={errors.photoUrls} hint="Порожнє поле — система сама підбере фото цієї моделі з Wikimedia Commons">
              <textarea className="input min-h-20 font-mono text-xs" value={extra.photoUrls} onChange={setX('photoUrls')} placeholder="https://…" />
            </Field>
          </div>
        </div>
      </Modal>
    </div>
  );
}
