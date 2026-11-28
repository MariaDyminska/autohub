import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../api/client.js';
import CreditOffers from '../components/CreditOffers.jsx';
import { Alert, Field, StatCard } from '../components/ui.jsx';
import { formatUsd } from '../utils/format.js';

const TERMS = [12, 24, 36, 48, 60, 72, 84];

export default function CreditCalculator() {
  const [params] = useSearchParams();
  const [price, setPrice] = useState(params.get('price') || '30000');
  const [downPct, setDownPct] = useState(30);
  const [term, setTerm] = useState(48);
  const [result, setResult] = useState(null);
  const [errors, setErrors] = useState({});
  const [selected, setSelected] = useState(null);
  const [schedule, setSchedule] = useState(null);
  const [showAll, setShowAll] = useState(false);

  const downPayment = Math.round((Number(price) * downPct) / 100);

  useEffect(() => {
    const t = setTimeout(() => {
      api('/credit/compare', { method: 'POST', body: { price: Number(price), downPayment, term } })
        .then((r) => { setResult(r); setErrors({}); })
        .catch((e) => { setResult(null); setErrors(e.errors); });
    }, 250);
    return () => clearTimeout(t);
  }, [price, downPayment, term]);

  useEffect(() => {
    if (!selected) return;
    const offer = result?.offers.find((o) => o.programId === selected);
    if (!offer?.eligible) { setSchedule(null); return; }
    api('/credit/schedule', { method: 'POST', body: { programId: selected, price: Number(price), downPayment, term } }).then(setSchedule);
  }, [selected, result]); // eslint-disable-line react-hooks/exhaustive-deps

  const rows = schedule ? (showAll ? schedule.schedule : schedule.schedule.slice(0, 12)) : [];
  return (
    <div className="container-page py-10">
      <h1 className="text-3xl font-bold">Кредитний калькулятор</h1>
      <p className="mt-2 max-w-3xl text-slate-600">
        Щомісячний платіж рахується за ануїтетною формулою A = S·i / (1 − (1 + i)^−n), де S — сума кредиту, i — місячна ставка, n — строк у місяцях.
      </p>
      <div className="mt-8 grid gap-6 lg:grid-cols-[340px_minmax(0,1fr)]">
        <div className="card h-fit space-y-5 p-6">
          <Field label="Вартість авто, $" error={errors.price}>
            <input className="input" type="number" value={price} onChange={(e) => setPrice(e.target.value)} />
          </Field>
          <Field label={`Перший внесок: ${downPct} % (${formatUsd(downPayment)})`} error={errors.downPayment}>
            <input type="range" min="0" max="90" step="5" value={downPct} onChange={(e) => setDownPct(Number(e.target.value))} className="w-full accent-brand-600" />
          </Field>
          <div>
            <span className="label">Строк, місяців</span>
            <div className="grid grid-cols-4 gap-2">
              {TERMS.map((t) => (
                <button key={t} type="button" onClick={() => setTerm(t)} className={`rounded-lg border py-1.5 text-sm ${term === t ? 'border-brand-600 bg-brand-600 text-white' : 'border-slate-200 bg-white'}`}>{t}</button>
              ))}
            </div>
          </div>
          <Alert tone="info">Сума кредиту: <b>{formatUsd(Math.max(0, Number(price) - downPayment))}</b></Alert>
          <Link to={`/catalog?priceMax=${price}`} className="btn-secondary w-full">Авто до {formatUsd(Number(price))}</Link>
        </div>

        <div className="space-y-6">
          <div className="card p-5">
            <h2 className="mb-3 font-semibold">Порівняння програм банків-партнерів</h2>
            {result ? <CreditOffers offers={result.offers} selectedId={selected} onSelect={(o) => setSelected(o.programId)} /> : <p className="text-sm text-slate-500">Вкажіть коректні параметри кредиту.</p>}
          </div>
          {schedule && (
            <div className="card p-5">
              <h2 className="font-semibold">Графік платежів — {schedule.offer.bank}</h2>
              <div className="mt-4 grid gap-3 sm:grid-cols-4">
                <StatCard label="Платіж / міс." value={formatUsd(schedule.offer.monthly)} />
                <StatCard label="Сума кредиту" value={formatUsd(schedule.offer.principal)} />
                <StatCard label="Разова комісія" value={formatUsd(schedule.offer.commission)} />
                <StatCard label="Переплата" value={formatUsd(schedule.offer.overpayment)} accent />
              </div>
              <div className="mt-4 overflow-x-auto">
                <table className="table-base">
                  <thead><tr><th>Місяць</th><th className="text-right">Платіж</th><th className="text-right">Тіло кредиту</th><th className="text-right">Відсотки</th><th className="text-right">Залишок</th></tr></thead>
                  <tbody>
                    {rows.map((r) => (
                      <tr key={r.month}>
                        <td>{r.month}</td>
                        <td className="text-right tabular-nums">{formatUsd(r.payment)}</td>
                        <td className="text-right tabular-nums">{formatUsd(r.principal)}</td>
                        <td className="text-right tabular-nums text-slate-500">{formatUsd(r.interest)}</td>
                        <td className="text-right tabular-nums">{formatUsd(r.balance)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {schedule.schedule.length > 12 && (
                <button type="button" className="btn-ghost mt-2" onClick={() => setShowAll((v) => !v)}>{showAll ? 'Згорнути' : `Показати всі ${schedule.schedule.length} місяців`}</button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
