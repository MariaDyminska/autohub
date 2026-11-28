import { formatUsd } from '../utils/format.js';

/**
 * Таблиця порівняння кредитних програм. Використовується на сторінці
 * кредитного калькулятора, на сторінці авто та під час оформлення замовлення.
 */
export default function CreditOffers({ offers, selectedId, onSelect, compact = false }) {
  if (!offers?.length) return null;
  const best = offers.find((o) => o.eligible);
  return (
    <div className="overflow-x-auto">
      <table className="table-base">
        <thead>
          <tr>
            <th>Програма</th>
            <th className="text-right">Ставка</th>
            <th className="text-right">Платіж / міс.</th>
            {!compact && <th className="text-right">Комісія</th>}
            <th className="text-right">Переплата</th>
            {onSelect && <th />}
          </tr>
        </thead>
        <tbody>
          {offers.map((o) => (
            <tr key={o.programId} className={`${!o.eligible ? 'text-slate-400' : ''} ${selectedId === o.programId ? 'bg-brand-50' : ''}`}>
              <td>
                <div className="font-medium">{o.bank}</div>
                <div className="text-xs text-slate-500">{o.name}</div>
                {best?.programId === o.programId && <span className="mt-1 inline-block rounded bg-emerald-100 px-1.5 text-xs font-semibold text-emerald-700">найменша переплата</span>}
                {!o.eligible && <div className="text-xs text-rose-500">Не підходить: {o.reasons.join(', ')}</div>}
              </td>
              <td className="text-right tabular-nums">{o.rate} %</td>
              <td className="text-right font-semibold tabular-nums">{formatUsd(o.monthly)}</td>
              {!compact && <td className="text-right tabular-nums">{formatUsd(o.commission)}</td>}
              <td className="text-right tabular-nums">{formatUsd(o.overpayment)}</td>
              {onSelect && (
                <td className="text-right">
                  <button type="button" disabled={!o.eligible} onClick={() => onSelect(o)} className={`btn px-3 py-1.5 ${selectedId === o.programId ? 'bg-brand-600 text-white' : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50'}`}>
                    {selectedId === o.programId ? 'Обрано' : 'Обрати'}
                  </button>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
