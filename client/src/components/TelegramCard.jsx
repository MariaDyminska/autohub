import { useEffect, useRef, useState } from 'react';
import { api } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';

export function TelegramIcon({ className = 'h-6 w-6' }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <circle cx="12" cy="12" r="12" fill="#229ED9" />
      <path fill="#fff" d="M5.4 11.8l11.2-4.3c.5-.2 1 .1.8.9l-1.9 9c-.1.6-.5.8-1 .5l-2.9-2.1-1.4 1.3c-.2.2-.3.3-.6.3l.2-3 5.4-4.9c.2-.2 0-.3-.3-.1l-6.7 4.2-2.9-.9c-.6-.2-.6-.6.1-.9z" />
    </svg>
  );
}

/**
 * Підключення сповіщень у Telegram.
 * Сервер видає одноразове посилання t.me/<бот>?start=<код>; після натискання Start у боті
 * акаунт прив'язується, а сторінка це помічає, опитуючи /auth/me кожні 3 секунди.
 */
export default function TelegramCard({ manager = false }) {
  const { user, setUser } = useAuth();
  const [status, setStatus] = useState(null);
  const [link, setLink] = useState('');
  const [error, setError] = useState('');
  const timer = useRef(null);

  useEffect(() => {
    api('/telegram/status').then(setStatus).catch(() => setStatus({ enabled: false }));
    return () => clearInterval(timer.current);
  }, []);

  useEffect(() => {
    if (user.telegramLinked) {
      clearInterval(timer.current);
      setLink('');
    }
  }, [user.telegramLinked]);

  const connect = async () => {
    setError('');
    try {
      const d = await api('/telegram/link', { method: 'POST' });
      setLink(d.url);
      window.open(d.url, '_blank', 'noopener');
      clearInterval(timer.current);
      const started = Date.now();
      timer.current = setInterval(async () => {
        if (Date.now() - started > 15 * 60 * 1000) return clearInterval(timer.current);
        const me = await api('/auth/me').catch(() => null);
        if (me?.user.telegramLinked) setUser(me.user);
        return undefined;
      }, 3000);
    } catch (e) {
      setError(e.message);
    }
  };

  const disconnect = async () => {
    await api('/telegram/link', { method: 'DELETE' });
    const me = await api('/auth/me');
    setUser(me.user);
  };

  if (!status) return null;
  const benefits = manager
    ? 'Нові замовлення й записи на тест-драйв приходитимуть вам у Telegram одразу після оформлення.'
    : 'Статус замовлення, підтвердження запису й нагадування про тест-драйв за добу — прямо в Telegram. У боті також можна шукати авто звичайною мовою.';

  return (
    <div className="card p-6">
      <div className="flex items-start gap-4">
        <TelegramIcon className="h-10 w-10 shrink-0" />
        <div className="flex-1">
          <h3 className="text-lg font-semibold">Сповіщення в Telegram</h3>
          <p className="mt-1 text-sm text-slate-600">{benefits}</p>

          {!status.enabled && (
            <p className="mt-3 rounded-lg bg-slate-100 px-3 py-2 text-sm text-slate-600">
              Бот ще не налаштований на сервері{manager ? ': задайте змінну середовища TELEGRAM_BOT_TOKEN (токен від @BotFather) і перезапустіть сервер.' : '.'}
            </p>
          )}

          {status.enabled && user.telegramLinked && (
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <span className="rounded-full bg-emerald-100 px-3 py-1 text-sm font-semibold text-emerald-700">✓ Підключено{user.telegramUsername ? ` · @${user.telegramUsername}` : ''}</span>
              <a href={`https://t.me/${status.botUsername}`} target="_blank" rel="noreferrer" className="text-sm text-brand-700 hover:underline">Відкрити бота</a>
              <button type="button" className="text-sm text-rose-600 hover:underline" onClick={disconnect}>Відключити</button>
            </div>
          )}

          {status.enabled && !user.telegramLinked && (
            <div className="mt-3 space-y-2">
              <button type="button" className="btn-primary" onClick={connect}>Підключити Telegram</button>
              {link && (
                <p className="text-sm text-slate-600">
                  Натисніть <b>Start</b> у боті @{status.botUsername}. Чекаємо підтвердження…{' '}
                  <a href={link} target="_blank" rel="noreferrer" className="text-brand-700 hover:underline">Відкрити ще раз</a>
                </p>
              )}
              {error && <p className="text-sm text-rose-600">{error}</p>}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
