import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { useGarage } from '../context/GarageContext.jsx';
import { CompareBar, HeartIcon } from './GarageButtons.jsx';
import ThemeToggle from './ThemeToggle.jsx';
import Mascot from './Mascot.jsx';
import { Celebration, EasterEgg, ErrorBoundary, StickerToast } from './MascotFun.jsx';
import StorageBanner from './StorageBanner.jsx';
import { applyGold, unlock } from '../utils/stickers.js';

const navCls = ({ isActive }) =>
  `relative px-3 py-2 text-[15px] font-medium transition lg:py-5 ${isActive ? 'text-white lg:after:absolute lg:after:inset-x-3 lg:after:bottom-0 lg:after:h-[3px] lg:after:rounded-t lg:after:bg-brand-500' : 'text-white/75 hover:text-white'}`;

export function Logo({ light = false }) {
  // пасхалка: 5 швидких кліків по логотипу
  const clicks = useRef([]);
  const onClick = () => {
    const now = Date.now();
    clicks.current = [...clicks.current.filter((t) => now - t < 2000), now];
    if (clicks.current.length >= 5) {
      clicks.current = [];
      window.dispatchEvent(new Event('autohub:easter'));
    }
  };
  return (
    <Link to="/" onClick={onClick} className={`flex items-center gap-2 font-bold ${light ? 'text-white' : 'text-slate-900'}`}>
      <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-600 text-white">
        <svg viewBox="0 0 32 32" className="h-6 w-6" fill="currentColor" aria-hidden="true">
          <path d="M5 19l2.2-5.2A2 2 0 0 1 9 12.6h14a2 2 0 0 1 1.8 1.2L27 19v4h-2.5a2 2 0 0 1-4 0h-9a2 2 0 0 1-4 0H5z" />
        </svg>
      </span>
      <span className="text-xl tracking-tight">Auto<span className={light ? 'text-[#f4a3b4]' : 'text-brand-600'}>Hub</span></span>
    </Link>
  );
}

function Header() {
  const { user, isAdmin, logout } = useAuth();
  const { favorites } = useGarage();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const location = useLocation();
  const inCatalog = location.pathname === '/catalog';
  const condition = new URLSearchParams(location.search).get('condition') || '';
  const catalogCls = (c) => () => navCls({ isActive: inCatalog && condition === c });
  const links = (
    <>
      <NavLink to="/catalog?condition=used" className={catalogCls('used')} onClick={() => setOpen(false)}>Вживані</NavLink>
      <NavLink to="/catalog?condition=new" className={catalogCls('new')} onClick={() => setOpen(false)}>Нові</NavLink>
      <NavLink to="/catalog" className={catalogCls('')} onClick={() => setOpen(false)}>Усі авто</NavLink>
      <NavLink to="/pidbir" className={navCls} onClick={() => setOpen(false)}>Підбір авто</NavLink>
      <NavLink to="/credit" className={navCls} onClick={() => setOpen(false)}>Кредит</NavLink>
      <NavLink to="/favorites" className={navCls} onClick={() => setOpen(false)}>
        <span className="inline-flex items-center gap-1.5">
          <HeartIcon filled={favorites.length > 0} className="h-4 w-4 text-[#f4a3b4]" />Обране
          {favorites.length > 0 && <span className="rounded-full bg-brand-600 px-1.5 text-xs font-semibold text-white">{favorites.length}</span>}
        </span>
      </NavLink>
      {user && !isAdmin && <NavLink to="/profile" className={navCls} onClick={() => setOpen(false)}>Кабінет</NavLink>}
      {isAdmin && <NavLink to="/admin" className={navCls} onClick={() => setOpen(false)}>Панель менеджера</NavLink>}
    </>
  );
  return (
    <header className="no-print sticky top-0 z-40 bg-graphite-800 text-white shadow-md">
      <div className="container-page flex h-16 items-center justify-between gap-4">
        <div className="flex items-center gap-6">
          <Logo light />
          <nav className="hidden items-center lg:flex">{links}</nav>
        </div>
        <div className="hidden items-center gap-2 lg:flex">
          <ThemeToggle className="text-white/80 ring-white/20 hover:bg-white/10 hover:text-white" />
          {user ? (
            <>
              <span className="max-w-[10rem] truncate text-sm text-white/70">{user.name}</span>
              <button type="button" className="btn py-2 text-white/85 hover:bg-white/10" onClick={() => { logout(); navigate('/'); }}>Вийти</button>
            </>
          ) : (
            <Link to="/login" className="btn py-2 text-white/85 hover:bg-white/10">
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></svg>
              Увійти
            </Link>
          )}
          <Link to="/trade-in" className="btn-accent py-2">+ Продати авто</Link>
        </div>
        <div className="flex items-center gap-1 lg:hidden">
          <ThemeToggle className="text-white/80 ring-white/20 hover:bg-white/10 hover:text-white" />
          <button type="button" className="btn text-white hover:bg-white/10" onClick={() => setOpen((v) => !v)} aria-label="Меню">☰</button>
        </div>
      </div>
      {open && (
        <div className="container-page flex flex-col gap-1 pb-4 lg:hidden">
          {links}
          <Link to="/trade-in" className="btn-accent mt-2" onClick={() => setOpen(false)}>+ Продати авто</Link>
          {user ? (
            <button type="button" className="btn mt-2 border border-white/25 text-white" onClick={() => { logout(); setOpen(false); navigate('/'); }}>Вийти</button>
          ) : (
            <div className="mt-2 grid grid-cols-2 gap-2">
              <Link to="/login" className="btn border border-white/25 text-white" onClick={() => setOpen(false)}>Увійти</Link>
              <Link to="/register" className="btn-primary" onClick={() => setOpen(false)}>Реєстрація</Link>
            </div>
          )}
        </div>
      )}
    </header>
  );
}

function Footer() {
  return (
    <footer className="no-print mt-16 border-t border-slate-200 bg-white">
      <div className="container-page grid gap-6 py-8 text-sm text-slate-500 md:grid-cols-3">
        <div>
          <Logo />
          <p className="mt-3">Автосалон нових і вживаних авто. м. Львів, вул. Городоцька, 300. Пн–Сб 9:00–18:00.</p>
          <Link to="/stickers" className="mt-3 inline-flex items-center gap-2 rounded-lg border border-slate-200 py-1 pl-1 pr-3 text-slate-600 hover:border-brand-300 hover:text-brand-700">
            <Mascot size={30} animate={false} /> Наліпки Єнота
          </Link>
        </div>
        <div>
          <div className="font-semibold text-slate-700">Сервіси</div>
          <ul className="mt-2 space-y-1">
            <li><Link to="/catalog?condition=new" className="hover:text-slate-900">Нові авто</Link></li>
            <li><Link to="/catalog?condition=used" className="hover:text-slate-900">Авто з пробігом</Link></li>
            <li><Link to="/pidbir" className="hover:text-slate-900">Підбір авто за запитаннями</Link></li>
            <li><Link to="/credit" className="hover:text-slate-900">Кредитний калькулятор</Link></li>
            <li><Link to="/trade-in" className="hover:text-slate-900">Trade-in</Link></li>
            <li><Link to="/compare" className="hover:text-slate-900">Порівняння авто</Link></li>
          </ul>
        </div>
        <div>
          <div className="font-semibold text-slate-700">Про систему</div>
          <p className="mt-2">Курсова робота з дисципліни «Веб-технології та веб-дизайн», НУ «Львівська політехніка», {new Date().getFullYear()}.</p>
          <p className="mt-2"><Link to="/privacy" className="hover:text-slate-900">Політика конфіденційності</Link> · <a href="https://github.com/MariaDyminska/autohub" target="_blank" rel="noreferrer" className="hover:text-slate-900">Код на GitHub</a></p>
        </div>
      </div>
    </footer>
  );
}

export default function Layout() {
  const location = useLocation();
  useEffect(() => {
    const h = new Date().getHours();
    if (h < 5) unlock('night-owl');
    applyGold();
  }, []);
  return (
    <div className="flex min-h-screen flex-col">
      <Header />
      <main className="flex-1">
        <ErrorBoundary key={location.pathname}>
          <Outlet />
        </ErrorBoundary>
      </main>
      <Footer />
      <CompareBar />
      <StickerToast />
      <Celebration />
      <EasterEgg />
      <StorageBanner />
    </div>
  );
}
