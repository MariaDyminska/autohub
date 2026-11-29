import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { Alert, Spinner } from './ui.jsx';
import { formatDayLabel } from '../utils/format.js';
import { unlock } from '../utils/stickers.js';

/** Вибір дня й вільного годинного слоту для тест-драйву конкретного авто. */
export default function TestDriveBooking({ carId }) {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [date, setDate] = useState('');
  const [time, setTime] = useState('');
  const [comment, setComment] = useState('');
  const [msg, setMsg] = useState({ tone: '', text: '' });

  const load = (d) => api(`/cars/${carId}/slots`, { query: { date: d } }).then((r) => { setData(r); setDate(r.date); });
  useEffect(() => { load(''); }, [carId]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!data) return <Spinner label="Завантаження розкладу…" />;
  const free = data.slots.filter((s) => s.available).length;

  const book = async () => {
    setMsg({});
    try {
      await api('/test-drives', { method: 'POST', body: { carId, date, time, comment } });
      setMsg({ tone: 'success', text: `Ви записані на ${formatDayLabel(date).full}, ${time}. Чекаємо вас у салоні!` });
      unlock('test-drive');
      setTime('');
      load(date);
    } catch (e) {
      setMsg({ tone: 'error', text: e.message });
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex gap-2 overflow-x-auto pb-1">
        {data.days.map((d) => {
          const l = formatDayLabel(d);
          return (
            <button key={d} type="button" onClick={() => { setTime(''); load(d); }} className={`min-w-[64px] rounded-xl border px-2 py-2 text-center text-xs transition ${d === date ? 'border-brand-500 bg-brand-50 text-brand-700' : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'}`}>
              <div className="font-semibold uppercase">{l.weekday}</div>
              <div>{l.day}</div>
            </button>
          );
        })}
      </div>
      <div className="text-sm text-slate-600">{formatDayLabel(date).full}: вільних слотів — {free}</div>
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
        {data.slots.map((s) => (
          <button
            key={s.time}
            type="button"
            disabled={!s.available}
            onClick={() => setTime(s.time)}
            className={`rounded-lg border py-2 text-sm font-medium transition ${time === s.time ? 'border-brand-600 bg-brand-600 text-white' : s.available ? 'border-slate-200 bg-white hover:border-brand-400' : 'cursor-not-allowed border-slate-100 bg-slate-100 text-slate-400 line-through'}`}
          >
            {s.time}
          </button>
        ))}
      </div>
      {msg.text && <Alert tone={msg.tone}>{msg.text}</Alert>}
      {user ? (
        <div className="space-y-2">
          <input className="input" placeholder="Коментар для менеджера (необов’язково)" value={comment} onChange={(e) => setComment(e.target.value)} />
          <button type="button" className="btn-primary w-full" disabled={!time} onClick={book}>
            {time ? `Записатися на ${time}` : 'Оберіть час'}
          </button>
        </div>
      ) : (
        <Link to="/login" state={{ from: `/cars/${carId}` }} className="btn-secondary w-full">Увійдіть, щоб записатися</Link>
      )}
    </div>
  );
}
