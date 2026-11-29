import { Component, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Mascot, { MascotSay } from './Mascot.jsx';
import { unlock } from '../utils/stickers.js';

/** Спливаюче повідомлення про нову наліпку. */
export function StickerToast() {
  const [sticker, setSticker] = useState(null);
  useEffect(() => {
    let timer;
    const onSticker = (e) => {
      setSticker(e.detail);
      clearTimeout(timer);
      timer = setTimeout(() => setSticker(null), 5000);
    };
    window.addEventListener('autohub:sticker', onSticker);
    return () => { window.removeEventListener('autohub:sticker', onSticker); clearTimeout(timer); };
  }, []);
  if (!sticker) return null;
  return (
    <div className="no-print mascot-pop fixed bottom-4 left-4 z-[60] flex max-w-xs items-center gap-3 rounded-xl border border-slate-200 bg-surface p-3 shadow-xl" role="status">
      <Mascot mood="party" size={52} />
      <div className="min-w-0 text-sm">
        <div className="text-xs font-semibold uppercase tracking-wide text-brand-700">Нова наліпка!</div>
        <div className="font-semibold text-slate-900">{sticker.icon} {sticker.title}</div>
        <Link to="/stickers" className="text-xs text-slate-500 hover:text-brand-700" onClick={() => setSticker(null)}>Уся колекція →</Link>
      </div>
      <button type="button" className="self-start text-slate-400 hover:text-slate-700" onClick={() => setSticker(null)} aria-label="Закрити">✕</button>
    </div>
  );
}

const CONFETTI_COLORS = ['#9f1239', '#f43f5e', '#fde68a', '#34d399', '#60a5fa', '#a78bfa'];

/** Конфеті та радісна Гайка (після оформлення замовлення). */
export function Celebration() {
  const [text, setText] = useState('');
  useEffect(() => {
    let timer;
    const onCelebrate = (e) => {
      setText(e.detail || 'Ура!');
      clearTimeout(timer);
      timer = setTimeout(() => setText(''), 4200);
    };
    window.addEventListener('autohub:celebrate', onCelebrate);
    return () => { window.removeEventListener('autohub:celebrate', onCelebrate); clearTimeout(timer); };
  }, []);
  if (!text) return null;
  const pieces = Array.from({ length: 70 }, (_, i) => i);
  return (
    <div className="no-print pointer-events-none fixed inset-0 z-[70] overflow-hidden" aria-live="polite">
      {pieces.map((i) => (
        <span
          key={i}
          className="confetti-piece absolute top-0 block h-3 w-2 rounded-sm"
          style={{ left: `${(i * 37) % 100}%`, background: CONFETTI_COLORS[i % CONFETTI_COLORS.length], animationDelay: `${(i % 14) * 0.08}s` }}
        />
      ))}
      <div className="mascot-pop absolute inset-x-0 bottom-10 flex justify-center px-4">
        <MascotSay mood="party" size={110}><b className="text-slate-900">{text}</b></MascotSay>
      </div>
    </div>
  );
}

/** Пасхалка: 5 кліків по логотипу — Гайка проїжджає екраном на своєму авто. */
export function EasterEgg() {
  const [run, setRun] = useState(0);
  useEffect(() => {
    const onEgg = () => { setRun(Date.now()); unlock('easter'); };
    window.addEventListener('autohub:easter', onEgg);
    return () => window.removeEventListener('autohub:easter', onEgg);
  }, []);
  useEffect(() => {
    if (!run) return undefined;
    const t = setTimeout(() => setRun(0), 3400);
    return () => clearTimeout(t);
  }, [run]);
  if (!run) return null;
  return (
    <div key={run} className="no-print pointer-events-none fixed bottom-6 left-0 z-[65]">
      <div className="mascot-drive relative h-40 w-56">
        <div className="absolute bottom-10 left-16"><Mascot mood="party" size={64} animate={false} /></div>
        <svg viewBox="0 0 220 90" className="absolute bottom-0 left-0 w-56" aria-hidden="true">
          <path d="M10 62 L10 46 Q10 36 22 34 L52 30 L76 10 Q82 6 92 6 L142 6 Q152 6 158 14 L176 34 Q204 36 210 48 L210 62 Z" fill="#9f1239" />
          <path d="M84 14 L140 14 L156 32 L66 32 Z" fill="#fecdd3" opacity="0.8" />
          <circle cx="54" cy="66" r="15" fill="#1f2328" /><circle cx="54" cy="66" r="6" fill="#cbd5e1" />
          <circle cx="166" cy="66" r="15" fill="#1f2328" /><circle cx="166" cy="66" r="6" fill="#cbd5e1" />
          <circle cx="204" cy="46" r="4" fill="#fde68a" />
          <path d="M0 50 Q-10 44 -20 50" stroke="#94a3b8" strokeWidth="3" fill="none" />
        </svg>
      </div>
    </div>
  );
}

/** Помилка в компоненті — замість білої сторінки Гайка з кнопкою «Оновити». */
export class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error('Помилка інтерфейсу:', error, info?.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="container-page flex flex-col items-center py-16 text-center">
        <Mascot mood="oops" size={130} />
        <h1 className="mt-4 text-2xl font-bold">Ой, щось зламалося</h1>
        <p className="mt-2 max-w-md text-slate-600">Гайка вже лізе під капот. Спробуйте оновити сторінку — зазвичай це допомагає.</p>
        <div className="mt-5 flex gap-2">
          <button type="button" className="btn-primary" onClick={() => window.location.reload()}>Оновити сторінку</button>
          <a href="/" className="btn-secondary">На головну</a>
        </div>
      </div>
    );
  }
}
