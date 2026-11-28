import { useEffect, useState } from 'react';
import { api } from '../../api/client.js';
import { Alert, Field, Modal, Spinner } from '../ui.jsx';
import { formatUsd, LABELS } from '../../utils/format.js';
import { resetReferenceCache } from '../../utils/useReference.js';
import CarPhoto from '../CarPhoto.jsx';

const EMPTY_BRAND = { name: '', country: '', marketCoef: '1' };
const EMPTY_MODEL = { name: '', bodyType: 'sedan', basePrice: '', photoUrl: '' };

export default function AdminBrands() {
  const [brands, setBrands] = useState(null);
  const [open, setOpen] = useState(null); // id розгорнутої марки
  const [modal, setModal] = useState(null); // { type: 'brand'|'model', brandId, item }
  const [form, setForm] = useState({});
  const [errors, setErrors] = useState({});
  const [error, setError] = useState('');

  const load = () => api('/brands').then((b) => { setBrands(b); resetReferenceCache(); });
  useEffect(() => { load(); }, []);
  if (!brands) return <Spinner />;

  const openModal = (type, brandId, item) => {
    setErrors({});
    setError('');
    setForm(item ? { ...item, marketCoef: String(item.marketCoef ?? ''), basePrice: String(item.basePrice ?? '') } : type === 'brand' ? EMPTY_BRAND : EMPTY_MODEL);
    setModal({ type, brandId, item });
  };

  const save = async () => {
    const { type, brandId, item } = modal;
    try {
      if (type === 'brand') {
        await api(item ? `/admin/brands/${item.id}` : '/admin/brands', { method: item ? 'PUT' : 'POST', body: form });
      } else {
        await api(item ? `/admin/brands/${brandId}/models/${item.id}` : `/admin/brands/${brandId}/models`, { method: item ? 'PUT' : 'POST', body: form });
      }
      setModal(null);
      load();
    } catch (e) {
      setErrors(e.errors);
      setError(e.message);
    }
  };

  const remove = async (url) => {
    setError('');
    try {
      await api(url, { method: 'DELETE' });
      load();
    } catch (e) {
      setError(e.message);
    }
  };

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-sm text-slate-600">Ціна нового авто (Цн) і ринковий коефіцієнт марки (Км) використовуються у формулі оцінки trade-in.</p>
        <button type="button" className="btn-primary" onClick={() => openModal('brand')}>+ Марка</button>
      </div>
      {!modal && <Alert>{error}</Alert>}
      <div className="card divide-y divide-slate-100">
        {brands.map((b) => (
          <div key={b.id}>
            <div className="flex items-center justify-between gap-3 px-5 py-3">
              <button type="button" className="flex-1 text-left" onClick={() => setOpen(open === b.id ? null : b.id)}>
                <span className="font-semibold">{b.name}</span>
                <span className="ml-2 text-sm text-slate-500">{b.country} · Км = {b.marketCoef} · {b.models.length} моделей</span>
              </button>
              <button type="button" className="btn-ghost px-2 py-1" onClick={() => openModal('brand', null, b)}>Змінити</button>
              <button type="button" className="btn-ghost px-2 py-1 text-rose-600" onClick={() => remove(`/admin/brands/${b.id}`)}>Видалити</button>
            </div>
            {open === b.id && (
              <div className="bg-slate-50 px-5 pb-4">
                <table className="table-base">
                  <thead><tr><th className="w-24">Фото</th><th>Модель</th><th>Кузов</th><th className="text-right">Ціна нового авто</th><th /></tr></thead>
                  <tbody>
                    {b.models.map((m) => (
                      <tr key={m.id}>
                        <td><CarPhoto car={{ photoThumb: m.photoThumb, bodyType: m.bodyType, title: m.name }} className="h-12 w-20 rounded-md" /></td>
                        <td>{m.name}</td>
                        <td>{LABELS.bodyType[m.bodyType]}</td>
                        <td className="text-right">{formatUsd(m.basePrice)}</td>
                        <td className="text-right">
                          <button type="button" className="btn-ghost px-2 py-1" onClick={() => openModal('model', b.id, m)}>Змінити</button>
                          <button type="button" className="btn-ghost px-2 py-1 text-rose-600" onClick={() => remove(`/admin/brands/${b.id}/models/${m.id}`)}>Видалити</button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <button type="button" className="btn-secondary mt-3" onClick={() => openModal('model', b.id)}>+ Модель</button>
              </div>
            )}
          </div>
        ))}
      </div>

      <Modal
        open={Boolean(modal)}
        title={modal?.type === 'brand' ? (modal?.item ? 'Редагування марки' : 'Нова марка') : modal?.item ? 'Редагування моделі' : 'Нова модель'}
        onClose={() => setModal(null)}
        footer={<><button type="button" className="btn-ghost" onClick={() => setModal(null)}>Скасувати</button><button type="button" className="btn-primary" onClick={save}>Зберегти</button></>}
      >
        <div className="space-y-4">
          <Alert>{error}</Alert>
          <Field label="Назва" error={errors.name}><input className="input" value={form.name || ''} onChange={set('name')} /></Field>
          {modal?.type === 'brand' ? (
            <>
              <Field label="Країна"><input className="input" value={form.country || ''} onChange={set('country')} /></Field>
              <Field label="Ринковий коефіцієнт (0,5–1,5)" error={errors.marketCoef} hint="Більше 1 — марка ліквідніша за середню"><input className="input" type="number" step="0.01" value={form.marketCoef} onChange={set('marketCoef')} /></Field>
            </>
          ) : (
            <>
              <Field label="Тип кузова" error={errors.bodyType}>
                <select className="input" value={form.bodyType} onChange={set('bodyType')}>
                  {Object.entries(LABELS.bodyType).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
              </Field>
              <Field label="Ціна нового авто, $" error={errors.basePrice}><input className="input" type="number" value={form.basePrice} onChange={set('basePrice')} /></Field>
              <Field label="Фото моделі (посилання)" error={errors.photoUrl} hint="Порожнє поле — фото автоматично береться з Вікіпедії під час запуску сервера">
                <input className="input" placeholder="https://..." value={form.photoUrl || ''} onChange={set('photoUrl')} />
              </Field>
            </>
          )}
        </div>
      </Modal>
    </div>
  );
}
