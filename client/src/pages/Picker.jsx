import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/client.js';
import CarCard from '../components/CarCard.jsx';
import { MascotSay } from '../components/Mascot.jsx';
import { Alert, Spinner } from '../components/ui.jsx';

/**
 * «Підбір авто»: Єнот ставить 7 запитань, сервер оцінює авто методом зваженої суми
 * (POST /api/cars/recommend) і показує найкращі варіанти з відсотком відповідності.
 */
const QUESTIONS = [
  {
    key: 'purpose',
    title: 'Для чого вам авто?',
    hint: 'Від цього залежить, який кузов підійде найкраще.',
    options: [
      { value: 'city', icon: '🏙️', label: 'Їздити містом', text: 'Компактне, легко паркуватися' },
      { value: 'family', icon: '👨‍👩‍👧', label: 'Для сім’ї', text: 'Місце для дітей і речей' },
      { value: 'travel', icon: '🏕️', label: 'Подорожі й бездоріжжя', text: 'Висока посадка, великий багажник' },
      { value: 'economy', icon: '💸', label: 'Економно на щодень', text: 'Мінімум витрат на пальне' },
      { value: 'emotion', icon: '🏁', label: 'Для задоволення', text: 'Динаміка й стиль' },
    ],
  },
  {
    key: 'budget',
    title: 'Який у вас бюджет?',
    options: [
      { value: 10000, label: 'до $10 000' },
      { value: 15000, label: 'до $15 000' },
      { value: 25000, label: 'до $25 000' },
      { value: 40000, label: 'до $40 000' },
      { value: 60000, label: 'до $60 000' },
      { value: 0, label: 'Без обмежень' },
    ],
  },
  {
    key: 'condition',
    title: 'Нове чи з пробігом?',
    options: [
      { value: 'new', icon: '✨', label: 'Тільки нове' },
      { value: 'used', icon: '🔧', label: 'З пробігом', text: 'Дешевше, одразу в наявності' },
      { value: 'any', icon: '🤷', label: 'Неважливо' },
    ],
  },
  {
    key: 'transmission',
    title: 'Яка коробка передач?',
    options: [
      { value: 'automatic', icon: '🅰️', label: 'Автомат' },
      { value: 'manual', icon: '🕹️', label: 'Механіка' },
      { value: 'any', icon: '🤷', label: 'Неважливо' },
    ],
  },
  {
    key: 'fuel',
    title: 'Яке пальне?',
    options: [
      { value: 'petrol', icon: '⛽', label: 'Бензин' },
      { value: 'diesel', icon: '🛢️', label: 'Дизель' },
      { value: 'hybrid', icon: '🔋', label: 'Гібрид' },
      { value: 'electric', icon: '⚡', label: 'Електро' },
      { value: 'any', icon: '🤷', label: 'Неважливо' },
    ],
  },
  {
    key: 'people',
    title: 'Скільки людей зазвичай їде?',
    options: [
      { value: 'solo', icon: '🧍', label: '1–2' },
      { value: 'small', icon: '👫', label: '3–4' },
      { value: 'big', icon: '👨‍👩‍👧‍👦', label: '5 і більше', text: 'Підберемо лише місткі кузови' },
    ],
  },
  {
    key: 'priority',
    title: 'Що для вас найважливіше?',
    hint: 'Цей критерій отримає більшу вагу в оцінці.',
    options: [
      { value: 'price', icon: '💰', label: 'Найнижча ціна' },
      { value: 'economy', icon: '🌿', label: 'Економія пального' },
      { value: 'comfort', icon: '🛋️', label: 'Комфорт і потужність' },
      { value: 'fresh', icon: '🆕', label: 'Свіжий рік, малий пробіг' },
    ],
  },
];

function MatchBadge({ value }) {
  const tone = value >= 75 ? 'bg-emerald-600' : value >= 55 ? 'bg-brand-600' : 'bg-slate-500';
  return <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold text-white ${tone}`}>{value} % збіг</span>;
}

export default function Picker() {
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState({});
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const finish = async (all) => {
    setLoading(true);
    setError('');
    try {
      setResult(await api('/cars/recommend', { method: 'POST', body: all }));
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  const choose = (value) => {
    const q = QUESTIONS[step];
    const next = { ...answers, [q.key]: value };
    setAnswers(next);
    if (step < QUESTIONS.length - 1) setStep(step + 1);
    else finish(next);
  };

  const restart = () => {
    setResult(null);
    setAnswers({});
    setStep(0);
  };

  if (loading) return <Spinner label="Єнот підбирає авто…" />;

  if (result) {
    const catalogQuery = new URLSearchParams(
      Object.entries({
        priceMax: answers.budget || '',
        condition: answers.condition !== 'any' ? answers.condition : '',
        transmission: answers.transmission !== 'any' ? answers.transmission : '',
        fuel: answers.fuel !== 'any' ? answers.fuel : '',
      }).filter(([, v]) => v),
    ).toString();
    return (
      <div className="container-page py-8">
        <MascotSay mood={result.items.length ? 'party' : 'sad'} size={84} className="mb-4">
          {result.items.length ? (
            <>
              <b>Готово!</b> Ось {result.items.length} найкращих варіантів із {result.total}, що підходять під ваші відповіді.
            </>
          ) : (
            'На жаль, зараз у наявності немає авто під ці умови. Спробуйте збільшити бюджет.'
          )}
        </MascotSay>
        <p className="mb-3 text-sm text-slate-500">Ви шукаєте: {result.understood}</p>
        {result.relaxed.length > 0 && (
          <div className="mb-4">
            <Alert tone="info">Точних збігів було замало, тому ми послабили умови: {result.relaxed.join(', ')}.</Alert>
          </div>
        )}
        <div className="grid gap-x-4 gap-y-6 pt-2 sm:grid-cols-2 lg:grid-cols-3">
          {result.items.map((car, i) => (
            <div key={car.id} className="relative">
              {i === 0 && <span className="absolute -top-3 left-1/2 z-10 -translate-x-1/2 whitespace-nowrap rounded-full bg-amber-400 px-3 py-0.5 text-xs font-bold text-slate-900 shadow">★ Найкращий вибір</span>}
              <CarCard
                car={car}
                footer={
                  <div className="mt-2 border-t border-slate-100 pt-2">
                    <MatchBadge value={car.match} />
                    <ul className="mt-2 space-y-0.5 text-xs text-slate-600">
                      {car.reasons.map((r) => <li key={r}>✓ {r}</li>)}
                    </ul>
                  </div>
                }
              />
            </div>
          ))}
        </div>
        <div className="mt-6 flex flex-wrap gap-2">
          <button type="button" className="btn-secondary" onClick={restart}>Пройти ще раз</button>
          <Link to={`/catalog?${catalogQuery}`} className="btn-primary">Усі авто з цими фільтрами</Link>
        </div>
        <p className="mt-4 max-w-2xl text-xs text-slate-400">
          Як рахується збіг: кожне авто оцінюється за шістьма критеріями (кузов, ціна, рік і пробіг, потужність, економічність, історія), критерії
          нормуються на шкалу від 0 до 1 і додаються з вагами. Критерій, який ви назвали найважливішим, отримує більшу вагу.
        </p>
      </div>
    );
  }

  const q = QUESTIONS[step];
  return (
    <div className="container-page max-w-3xl py-8">
      <MascotSay mood="happy" size={84} className="mb-6">
        <b>Не знаєте, що обрати?</b> Дайте відповідь на {QUESTIONS.length} запитань, і я підберу авто з наявних у салоні.
      </MascotSay>
      <div className="mb-2 flex items-center justify-between text-sm text-slate-500">
        <span>Запитання {step + 1} з {QUESTIONS.length}</span>
        {step > 0 && <button type="button" className="hover:text-brand-700" onClick={() => setStep(step - 1)}>← Назад</button>}
      </div>
      <div className="mb-6 h-2 overflow-hidden rounded-full bg-slate-200">
        <div className="h-full rounded-full bg-brand-600 transition-all" style={{ width: `${((step + 1) / QUESTIONS.length) * 100}%` }} />
      </div>
      <h1 className="text-2xl font-bold text-slate-900">{q.title}</h1>
      {q.hint && <p className="mt-1 text-sm text-slate-500">{q.hint}</p>}
      {error && <div className="mt-4"><Alert>{error}</Alert></div>}
      <div className="mt-5 grid gap-3 sm:grid-cols-2">
        {q.options.map((o) => {
          const active = answers[q.key] === o.value;
          return (
            <button
              key={String(o.value)}
              type="button"
              onClick={() => choose(o.value)}
              className={`card flex items-center gap-3 p-4 text-left transition hover:border-brand-400 hover:shadow-md ${active ? 'border-brand-500 ring-2 ring-brand-200' : ''}`}
            >
              {o.icon && <span className="text-2xl" aria-hidden="true">{o.icon}</span>}
              <span>
                <span className="block font-semibold text-slate-900">{o.label}</span>
                {o.text && <span className="block text-sm text-slate-500">{o.text}</span>}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
