import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api/client.js';
import StatusBadge from '../StatusBadge.jsx';
import { EmptyState, Spinner } from '../ui.jsx';
import { formatDayLabel } from '../../utils/format.js';

const todayKey = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** Розклад тест-драйвів на обраний день. */
export default function AdminTestDrives() {
  const [date, setDate] = useState(todayKey());
  const [items, setItems] = useState(null);
  const load = () => api('/admin/test-drives', { query: { date } }).then(setItems);
  useEffect(() => { setItems(null); load(); }, [date]); // eslint-disable-line react-hooks/exhaustive-deps

  const shift = (days) => {
    const [y, m, d] = date.split('-').map(Number);
    const n = new Date(y, m - 1, d + days);
    setDate(`${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-${String(n.getDate()).padStart(2, '0')}`);
  };
  const close = async (id, status) => {
    await api(`/admin/test-drives/${id}`, { method: 'PATCH', body: { status } });
    load();
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className="btn-secondary px-3 py-2" onClick={() => shift(-1)}>←</button>
        <input type="date" className="input w-auto" value={date} onChange={(e) => setDate(e.target.value)} />
        <button type="button" className="btn-secondary px-3 py-2" onClick={() => shift(1)}>→</button>
        <button type="button" className="btn-ghost" onClick={() => setDate(todayKey())}>Сьогодні</button>
        <span className="ml-2 text-sm capitalize text-slate-600">{formatDayLabel(date).full}</span>
      </div>
      {!items ? <Spinner /> : !items.length ? <EmptyState title="На цей день записів немає" /> : (
        <div className="card overflow-x-auto">
          <table className="table-base">
            <thead><tr><th>Час</th><th>Авто</th><th>Клієнт</th><th>Коментар</th><th>Статус</th><th /></tr></thead>
            <tbody>
              {items.map((t) => (
                <tr key={t.id}>
                  <td className="text-lg font-bold">{t.time}</td>
                  <td><Link to={`/cars/${t.carId}`} className="font-medium hover:text-brand-700">{t.car?.title} {t.car?.year}</Link><div className="text-xs text-slate-500">{t.car?.trim} · {t.car?.color}</div></td>
                  <td>{t.client?.name}<div className="text-xs text-slate-500">{t.client?.phone}</div></td>
                  <td className="max-w-xs text-slate-600">{t.comment || '—'}</td>
                  <td><StatusBadge status={t.status} kind="drive" /></td>
                  <td className="whitespace-nowrap text-right">
                    {t.status === 'booked' && (
                      <>
                        <button type="button" className="btn-primary px-3 py-1.5" onClick={() => close(t.id, 'completed')}>Проведено</button>
                        <button type="button" className="btn-ghost px-2 py-1.5" onClick={() => close(t.id, 'noshow')}>Не прийшов</button>
                        <button type="button" className="btn-ghost px-2 py-1.5 text-rose-600" onClick={() => close(t.id, 'cancelled')}>Скасувати</button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
