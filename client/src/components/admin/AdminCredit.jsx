import { useEffect, useState } from 'react';
import { api } from '../../api/client.js';
import { Alert, Field, Modal, Spinner } from '../ui.jsx';
import { formatUsd } from '../../utils/format.js';
import { resetReferenceCache } from '../../utils/useReference.js';

const PROGRAM_FIELDS = [
  ['bank', 'Банк', 'text'],
  ['name', 'Назва програми', 'text'],
  ['rate', 'Ставка, % річних', 'number'],
  ['minDownPct', 'Мінімальний внесок, %', 'number'],
  ['maxTermMonths', 'Максимальний строк, міс.', 'number'],
  ['commissionPct', 'Разова комісія, %', 'number'],
  ['minAmount', 'Мінімальна сума кредиту, $', 'number'],
];
const ACCESSORY_FIELDS = [['name', 'Назва', 'text'], ['category', 'Категорія', 'text'], ['price', 'Ціна, $', 'number']];

/** Довідники: кредитні програми банків-партнерів і додаткове обладнання. */
export default function AdminCredit() {
  const [programs, setPrograms] = useState(null);
  const [accessories, setAccessories] = useState(null);
  const [modal, setModal] = useState(null); // { kind: 'program'|'accessory', item }
  const [form, setForm] = useState({});
  const [errors, setErrors] = useState({});
  const [error, setError] = useState('');

  const load = () => {
    api('/admin/credit-programs').then(setPrograms);
    api('/admin/accessories').then(setAccessories);
    resetReferenceCache();
  };
  useEffect(() => { load(); }, []);
  if (!programs || !accessories) return <Spinner />;

  const open = (kind, item) => {
    setErrors({});
    setError('');
    setForm(item ? { ...item } : { active: true });
    setModal({ kind, item });
  };
  const url = (kind, id) => `/admin/${kind === 'program' ? 'credit-programs' : 'accessories'}${id ? `/${id}` : ''}`;
  const save = async () => {
    try {
      await api(url(modal.kind, modal.item?.id), { method: modal.item ? 'PUT' : 'POST', body: form });
      setModal(null);
      load();
    } catch (e) {
      setErrors(e.errors);
      setError(e.message);
    }
  };
  const toggle = async (kind, item) => {
    await api(url(kind, item.id), { method: 'PUT', body: { ...item, active: !item.active } });
    load();
  };
  const fields = modal?.kind === 'program' ? PROGRAM_FIELDS : ACCESSORY_FIELDS;

  return (
    <div className="space-y-8">
      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-semibold">Кредитні програми</h2>
          <button type="button" className="btn-primary" onClick={() => open('program')}>+ Програма</button>
        </div>
        <div className="card overflow-x-auto">
          <table className="table-base">
            <thead><tr><th>Банк / програма</th><th className="text-right">Ставка</th><th className="text-right">Внесок від</th><th className="text-right">Строк до</th><th className="text-right">Комісія</th><th className="text-right">Сума від</th><th /></tr></thead>
            <tbody>
              {programs.map((p) => (
                <tr key={p.id} className={p.active ? '' : 'text-slate-400'}>
                  <td><div className="font-medium">{p.bank}</div><div className="text-xs">{p.name}{!p.active && ' · вимкнено'}</div></td>
                  <td className="text-right">{p.rate} %</td>
                  <td className="text-right">{p.minDownPct} %</td>
                  <td className="text-right">{p.maxTermMonths} міс.</td>
                  <td className="text-right">{p.commissionPct} %</td>
                  <td className="text-right">{formatUsd(p.minAmount)}</td>
                  <td className="whitespace-nowrap text-right">
                    <button type="button" className="btn-ghost px-2 py-1" onClick={() => open('program', p)}>Змінити</button>
                    <button type="button" className="btn-ghost px-2 py-1" onClick={() => toggle('program', p)}>{p.active ? 'Вимкнути' : 'Увімкнути'}</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-semibold">Додаткове обладнання та послуги</h2>
          <button type="button" className="btn-primary" onClick={() => open('accessory')}>+ Позиція</button>
        </div>
        <div className="card overflow-x-auto">
          <table className="table-base">
            <thead><tr><th>Назва</th><th>Категорія</th><th className="text-right">Ціна</th><th /></tr></thead>
            <tbody>
              {accessories.map((a) => (
                <tr key={a.id} className={a.active ? '' : 'text-slate-400'}>
                  <td className="font-medium">{a.name}</td>
                  <td>{a.category}</td>
                  <td className="text-right">{formatUsd(a.price)}</td>
                  <td className="whitespace-nowrap text-right">
                    <button type="button" className="btn-ghost px-2 py-1" onClick={() => open('accessory', a)}>Змінити</button>
                    <button type="button" className="btn-ghost px-2 py-1" onClick={() => toggle('accessory', a)}>{a.active ? 'Вимкнути' : 'Увімкнути'}</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <Modal
        open={Boolean(modal)}
        title={modal?.kind === 'program' ? 'Кредитна програма' : 'Додаткове обладнання'}
        onClose={() => setModal(null)}
        footer={<><button type="button" className="btn-ghost" onClick={() => setModal(null)}>Скасувати</button><button type="button" className="btn-primary" onClick={save}>Зберегти</button></>}
      >
        <div className="space-y-4">
          <Alert>{error}</Alert>
          {fields.map(([key, label, type]) => (
            <Field key={key} label={label} error={errors[key]}>
              <input className="input" type={type} step="any" value={form[key] ?? ''} onChange={(e) => setForm({ ...form, [key]: e.target.value })} />
            </Field>
          ))}
        </div>
      </Modal>
    </div>
  );
}
