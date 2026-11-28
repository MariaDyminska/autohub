import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api/client.js';
import StatusBadge from '../StatusBadge.jsx';
import { Alert, EmptyState, Spinner } from '../ui.jsx';
import { formatDateTime, formatUsd, LABELS } from '../../utils/format.js';

const NEXT = {
  new: [['confirmed', 'Підтвердити', 'btn-primary']],
  confirmed: [['paid', 'Оплачено', 'btn-primary']],
  paid: [['completed', 'Видати авто', 'btn-primary']],
};

export default function AdminOrders() {
  const [status, setStatus] = useState('');
  const [items, setItems] = useState(null);
  const [error, setError] = useState('');
  const load = () => api('/admin/orders', { query: { status } }).then(setItems);
  useEffect(() => { setItems(null); load(); }, [status]); // eslint-disable-line react-hooks/exhaustive-deps

  const change = async (id, next) => {
    setError('');
    try {
      await api(`/admin/orders/${id}/status`, { method: 'PATCH', body: { status: next } });
      load();
    } catch (e) {
      setError(e.message);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {['', 'new', 'confirmed', 'paid', 'completed', 'cancelled'].map((s) => (
          <button key={s || 'all'} type="button" onClick={() => setStatus(s)} className={`rounded-full px-3 py-1.5 text-sm ${status === s ? 'bg-brand-600 text-white' : 'bg-white text-slate-600 ring-1 ring-slate-200'}`}>
            {s ? LABELS.orderStatus[s] : 'Усі'}
          </button>
        ))}
      </div>
      <Alert>{error}</Alert>
      {!items ? <Spinner /> : !items.length ? <EmptyState title="Замовлень немає" /> : (
        <div className="card overflow-x-auto">
          <table className="table-base">
            <thead><tr><th>№ / дата</th><th>Клієнт</th><th>Авто</th><th>Оплата</th><th className="text-right">До сплати</th><th>Статус</th><th /></tr></thead>
            <tbody>
              {items.map((o) => (
                <tr key={o.id}>
                  <td><div className="font-mono text-xs">{o.number}</div><div className="text-xs text-slate-500">{formatDateTime(o.createdAt)}</div></td>
                  <td>{o.client?.name}<div className="text-xs text-slate-500">{o.client?.phone}</div></td>
                  <td><Link to={`/cars/${o.carId}`} className="font-medium hover:text-brand-700">{o.car?.title} {o.car?.year}</Link><div className="text-xs text-slate-500">{o.accessories.length} од. обладнання{o.tradeIn ? ` · trade-in ${formatUsd(o.tradeIn.value)}` : ''}</div></td>
                  <td>{LABELS.payment[o.payment]}{o.credit && <div className="text-xs text-slate-500">{o.credit.bank}, {o.credit.term} міс.</div>}</td>
                  <td className="text-right font-semibold">{formatUsd(o.toPay)}</td>
                  <td><StatusBadge status={o.status} kind="order" /></td>
                  <td className="whitespace-nowrap text-right">
                    {(NEXT[o.status] || []).map(([next, label, cls]) => (
                      <button key={next} type="button" className={`${cls} px-3 py-1.5`} onClick={() => change(o.id, next)}>{label}</button>
                    ))}
                    {['new', 'confirmed', 'paid'].includes(o.status) && <button type="button" className="btn-ghost px-2 py-1.5 text-rose-600" onClick={() => change(o.id, 'cancelled')}>Скасувати</button>}
                    <Link to={`/orders/${o.id}/document`} className="btn-ghost px-2 py-1.5">Документ</Link>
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
