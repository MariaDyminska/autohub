import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { MascotSay } from '../components/Mascot.jsx';
import { STICKERS, savePromo, setStorageChoice, stickersEnabled, unlockedStickers } from '../utils/stickers.js';
import { formatDate } from '../utils/format.js';

/** Колекція наліпок Єнота. */
export default function Stickers() {
  const [got, setGot] = useState(unlockedStickers);
  useEffect(() => {
    const refresh = () => setGot(unlockedStickers());
    window.addEventListener('autohub:sticker', refresh);
    return () => window.removeEventListener('autohub:sticker', refresh);
  }, []);
  const [enabled, setEnabled] = useState(stickersEnabled);
  const count = STICKERS.filter((s) => got[s.id]).length;
  const all = count === STICKERS.length;
  const { user } = useAuth();
  const [reward, setReward] = useState(null);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!all || !user) return;
    api('/orders/reward').then((r) => { setReward(r); savePromo(r.code); }).catch(() => {});
  }, [all, user]);
  const copy = async () => {
    try { await navigator.clipboard.writeText(reward.code); setCopied(true); } catch { /* буфер недоступний */ }
  };

  return (
    <div className="container-page py-8">
      <MascotSay mood={all ? 'party' : 'happy'} size={110}>
        {all ? (
          <><b className="text-slate-900">Ого, усі {STICKERS.length} наліпок!</b> Ти справжній автомеханік. Тримай подарунок 👇</>
        ) : (
          <><b className="text-slate-900">Збирай мої наліпки!</b> Відкрито {count} з {STICKERS.length}. Вони з'являються самі, поки ти користуєшся сайтом.</>
        )}
      </MascotSay>
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-200">
        <div className="h-full rounded-full bg-brand-600 transition-all" style={{ width: `${(count / STICKERS.length) * 100}%` }} />
      </div>
      {!enabled && (
        <div className="mt-4 flex flex-wrap items-center gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600">
          Наліпки — необов'язкова функція: вони зберігаються в браузері лише з вашого дозволу.
          <button type="button" className="btn-primary py-1.5" onClick={() => { setStorageChoice('all'); setEnabled(true); }}>Увімкнути наліпки</button>
        </div>
      )}
      {all && (
        <div className="mt-6 flex flex-col items-start gap-3 rounded-xl border-2 border-dashed border-amber-400 bg-amber-50 p-5 sm:flex-row sm:items-center">
          <div className="text-4xl">🏆</div>
          <div className="flex-1">
            <div className="font-bold text-slate-900">Нагорода Єнота: подарунок до вашого авто</div>
            <p className="text-sm text-slate-600">Комплект гумових килимків салону та багажника безкоштовно до замовлення. Ще й золота кепка в Єнота — помітили? 😎</p>
          </div>
          {!user ? (
            <Link to="/login" state={{ from: '/stickers' }} className="btn-primary">Увійти, щоб отримати промокод</Link>
          ) : reward ? (
            <div className="flex flex-col items-start gap-1 sm:items-end">
              <button type="button" onClick={copy} className="rounded-lg border border-amber-400 bg-white px-4 py-2 font-mono text-lg font-bold tracking-wider text-slate-900 hover:bg-amber-100" title="Скопіювати">
                {reward.code}
              </button>
              <span className="text-xs text-slate-500">{reward.used ? 'Уже використано в замовленні' : copied ? 'Скопійовано! Підставиться в замовлення автоматично' : 'Підставиться в замовлення автоматично'}</span>
            </div>
          ) : null}
        </div>
      )}
      <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {STICKERS.map((s) => {
          const at = got[s.id];
          return (
            <div key={s.id} className={`card flex flex-col items-center p-4 text-center ${at ? '' : 'opacity-60'}`}>
              <div className={`flex h-16 w-16 items-center justify-center rounded-full text-3xl ${at ? 'bg-brand-50 ring-2 ring-brand-200' : 'bg-slate-100 grayscale'}`}>
                {at ? s.icon : '?'}
              </div>
              <div className="mt-2 font-semibold text-slate-900">{at ? s.title : 'Ще не відкрито'}</div>
              <div className="mt-1 text-xs text-slate-500">{s.text}</div>
              {at && <div className="mt-2 text-[11px] text-slate-400">{formatDate(at)}</div>}
            </div>
          );
        })}
      </div>
    </div>
  );
}
