import { useEffect, useState } from 'react';
import { MascotSay } from '../components/Mascot.jsx';
import { STICKERS, unlockedStickers } from '../utils/stickers.js';
import { formatDate } from '../utils/format.js';

/** Колекція наліпок Гайки. */
export default function Stickers() {
  const [got, setGot] = useState(unlockedStickers);
  useEffect(() => {
    const refresh = () => setGot(unlockedStickers());
    window.addEventListener('autohub:sticker', refresh);
    return () => window.removeEventListener('autohub:sticker', refresh);
  }, []);
  const count = Object.keys(got).length;
  const all = count === STICKERS.length;

  return (
    <div className="container-page py-8">
      <MascotSay mood={all ? 'party' : 'happy'} size={110}>
        {all ? (
          <><b className="text-slate-900">Ого, усі {STICKERS.length} наліпок!</b> Ти справжній автомеханік. Покажи це менеджеру — може, буде знижка 😉</>
        ) : (
          <><b className="text-slate-900">Збирай мої наліпки!</b> Відкрито {count} з {STICKERS.length}. Вони з'являються самі, поки ти користуєшся сайтом.</>
        )}
      </MascotSay>
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-200">
        <div className="h-full rounded-full bg-brand-600 transition-all" style={{ width: `${(count / STICKERS.length) * 100}%` }} />
      </div>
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
