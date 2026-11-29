import { useEffect, useState } from 'react';
import { setStorageChoice, storageChoice } from '../utils/stickers.js';

const SECTIONS = [
  ['Хто обробляє дані', 'Автосалон AutoHub, м. Львів, вул. Городоцька, 300. Питання щодо персональних даних: privacy@autohub.ua.'],
  ['Які дані ми збираємо', 'Ім’я та прізвище, електронну пошту, телефон (під час реєстрації); дані замовлень, записів на тест-драйв і оцінок авто для trade-in; ідентифікатор чату Telegram — лише якщо ви самі підключили бота.'],
  ['Навіщо', 'Щоб оформлювати й супроводжувати замовлення, підтверджувати записи на тест-драйв, розраховувати кредит і trade-in, надсилати сповіщення про статус. Дані не передаються третім особам і не використовуються для реклами.'],
  ['Підстава', 'Ваша згода, надана активною дією (галочка під час реєстрації або першого замовлення), відповідно до статті 11 Закону України «Про захист персональних даних». Дата й редакція згоди зберігаються в базі даних.'],
  ['Скільки зберігаємо', 'Поки існує ваш акаунт. Після видалення акаунта ім’я, пошта й телефон знеособлюються; історія замовлень зберігається без особистих даних для бухгалтерського обліку.'],
  ['Ваші права', 'Переглянути й змінити свої дані в особистому кабінеті, відкликати згоду й видалити акаунт (кабінет → «Профіль і сповіщення»), відключити Telegram-бота командою /stop.'],
  ['Захист', 'Паролі зберігаються лише у вигляді хешу bcrypt, з’єднання з сайтом і базою даних шифруються (HTTPS, TLS), доступ до даних клієнтів має тільки менеджер салону.'],
];

/** Політика конфіденційності та налаштування локального сховища браузера. */
export default function Privacy() {
  const [choice, setChoice] = useState(storageChoice);
  useEffect(() => {
    const on = () => setChoice(storageChoice());
    window.addEventListener('autohub:storage', on);
    return () => window.removeEventListener('autohub:storage', on);
  }, []);
  const choose = (c) => { setStorageChoice(c); setChoice(c); };
  return (
    <div className="container-page max-w-3xl py-10">
      <h1 className="text-3xl font-bold">Політика конфіденційності</h1>
      <p className="mt-2 text-sm text-slate-500">Редакція 2026-11. Навчальний проєкт: курсова робота, НУ «Львівська політехніка».</p>
      <div className="mt-6 space-y-5">
        {SECTIONS.map(([title, text]) => (
          <section key={title}>
            <h2 className="font-semibold text-slate-900">{title}</h2>
            <p className="mt-1 text-slate-700">{text}</p>
          </section>
        ))}
        <section className="card p-5">
          <h2 className="font-semibold text-slate-900">Дані у вашому браузері</h2>
          <p className="mt-1 text-sm text-slate-700">
            Рекламних і аналітичних cookie немає. У локальному сховищі браузера зберігаються: токен входу, тема, «Обране», список порівняння (необхідні),
            а також наліпки Єнота й переглянуті авто (необов’язкові).
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
            <span className="text-slate-500">Зараз: <b className="text-slate-800">{choice === 'necessary' ? 'лише необхідне' : choice === 'all' ? 'усе' : 'не вибрано'}</b></span>
            <button type="button" className="btn-secondary py-1.5" onClick={() => choose('necessary')}>Лише необхідне</button>
            <button type="button" className="btn-primary py-1.5" onClick={() => choose('all')}>Дозволити все</button>
          </div>
        </section>
      </div>
    </div>
  );
}
