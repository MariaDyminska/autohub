import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { api } from '../api/client.js';
import { EmptyState, Spinner } from '../components/ui.jsx';
import { formatDate, formatNumber, formatUsd, LABELS } from '../utils/format.js';

/** Друкована форма: специфікація замовлення / рахунок (звіт системи). */
export default function OrderDocument() {
  const { id } = useParams();
  const [o, setO] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => { api(`/orders/${id}`).then(setO).catch((e) => setError(e.message)); }, [id]);

  if (error) return <div className="container-page py-16"><EmptyState title="Документ недоступний" text={error} /></div>;
  if (!o) return <Spinner />;
  const car = o.car;
  const cell = 'border border-slate-400 px-3 py-1.5';

  return (
    <div className="container-page py-10">
      <div className="no-print mb-4 flex justify-end">
        <button type="button" className="btn-primary" onClick={() => window.print()}>Друкувати / зберегти PDF</button>
      </div>
      <article className="mx-auto max-w-3xl bg-white p-10 font-serif text-[15px] leading-relaxed shadow-sm print:shadow-none">
        <div className="flex justify-between text-sm">
          <div><b>ТОВ «АвтоХаб»</b><br />м. Львів, вул. Городоцька, 300<br />тел. +380 32 200 00 00</div>
          <div className="text-right">Дата: {formatDate(o.createdAt)}<br />Статус: {LABELS.orderStatus[o.status]}</div>
        </div>
        <h1 className="mt-6 text-center text-xl font-bold uppercase">Специфікація замовлення № {o.number}</h1>
        <p className="mt-4"><b>Клієнт:</b> {o.client.name}, тел. {o.client.phone || '—'}, e-mail {o.client.email}</p>

        <h2 className="mt-5 font-bold">1. Транспортний засіб</h2>
        <table className="my-2 w-full border-collapse text-sm">
          <tbody>
            {[
              ['Марка, модель, комплектація', `${car.title}, ${car.trim}`],
              ['Рік випуску / стан', `${car.year} / ${car.isNew ? 'нове' : `з пробігом ${formatNumber(car.mileage)} тис. км`}`],
              ['VIN-код', car.vin],
              ['Двигун', car.fuel === 'electric' ? `електро, ${car.power} к.с.` : `${car.engine} л, ${car.power} к.с., ${LABELS.fuel[car.fuel].toLowerCase()}`],
              ['Колір / КПП', `${car.color} / ${LABELS.transmission[car.transmission].toLowerCase()}`],
            ].map(([k, v]) => <tr key={k}><td className={`${cell} w-2/5`}>{k}</td><td className={`${cell} font-semibold`}>{v}</td></tr>)}
          </tbody>
        </table>

        <h2 className="mt-5 font-bold">2. Розрахунок вартості</h2>
        <table className="my-2 w-full border-collapse text-sm">
          <thead><tr><th className={`${cell} text-left`}>Найменування</th><th className={`${cell} text-right`}>Сума, $</th></tr></thead>
          <tbody>
            <tr><td className={cell}>Автомобіль {car.title}</td><td className={`${cell} text-right`}>{formatNumber(o.carPrice)}</td></tr>
            {o.accessories.map((a) => <tr key={a.id}><td className={cell}>{a.name}</td><td className={`${cell} text-right`}>{formatNumber(a.price)}</td></tr>)}
            <tr><td className={`${cell} font-semibold`}>Разом</td><td className={`${cell} text-right font-semibold`}>{formatNumber(o.total)}</td></tr>
            {o.tradeIn && <tr><td className={cell}>Зарахування trade-in ({o.tradeIn.title})</td><td className={`${cell} text-right`}>−{formatNumber(o.tradeIn.value)}</td></tr>}
            <tr><td className={`${cell} font-bold`}>До сплати</td><td className={`${cell} text-right font-bold`}>{formatNumber(o.toPay)} (≈ {formatNumber(o.toPayUah)} грн)</td></tr>
          </tbody>
        </table>

        <h2 className="mt-5 font-bold">3. Умови оплати</h2>
        {o.payment === 'cash' ? <p>Повна оплата готівкою або банківським переказом до видачі автомобіля.</p> : (
          <p>
            Кредит: {o.credit.bank}, програма «{o.credit.name}», ставка {o.credit.rate} % річних, строк {o.credit.term} міс.
            Перший внесок {formatUsd(o.credit.downPayment)}, сума кредиту {formatUsd(o.credit.principal)}, щомісячний платіж {formatUsd(o.credit.monthly)},
            разова комісія банку {formatUsd(o.credit.commission)}, загальна переплата {formatUsd(o.credit.overpayment)}.
          </p>
        )}
        <p className="mt-3 text-sm">Ціни вказано в доларах США; оплата здійснюється в гривнях за курсом на дату платежу.</p>

        <div className="mt-10 grid grid-cols-2 gap-10 text-sm">
          <div><b>Менеджер салону</b><div className="mt-8 border-t border-slate-500 pt-1">підпис</div></div>
          <div><b>Клієнт</b><div className="mt-8 border-t border-slate-500 pt-1">{o.client.name}</div></div>
        </div>
      </article>
    </div>
  );
}
