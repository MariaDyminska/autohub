import { formatNumber, formatUsd, LABELS } from '../utils/format.js';

/** Покрокове пояснення розрахунку вартості (прозорість математичної моделі). */
export default function ValuationBreakdown({ result }) {
  const b = result.breakdown;
  const sign = (v) => (v > 0 ? `+${v}` : `${v}`);
  const rows = [
    ['Ціна нового авто (Цн)', formatUsd(b.basePrice)],
    ['Фактичний вік (T)', `${formatNumber(b.age, 2)} р.`],
    ['Пробіг (L)', `${formatNumber(b.mileage)} тис. км`],
    ['Показник зносу Ω = A·T + B·L', formatNumber(b.omega, 4)],
    ['Фізичний знос Ез = 100·(1 − e^−Ω)', `${formatNumber(b.wear, 2)} %`],
  ];
  return (
    <div className="space-y-5">
      <table className="table-base">
        <tbody>
          {rows.map(([k, v]) => (
            <tr key={k}><td className="text-slate-600">{k}</td><td className="text-right font-medium tabular-nums">{v}</td></tr>
          ))}
        </tbody>
      </table>

      <div>
        <div className="mb-2 text-sm font-semibold text-slate-700">Коригування G, %</div>
        <table className="table-base">
          <tbody>
            {Object.entries(b.correctionParts).map(([k, v]) => (
              <tr key={k}>
                <td className="text-slate-600">{LABELS.correction[k]}</td>
                <td className={`text-right font-medium tabular-nums ${v > 0 ? 'text-emerald-600' : v < 0 ? 'text-rose-600' : ''}`}>{sign(v)}</td>
              </tr>
            ))}
            <tr>
              <td className="font-semibold">Разом G {b.correctionRaw !== b.correction && <span className="font-normal text-slate-500">(обмежено з {sign(b.correctionRaw)})</span>}</td>
              <td className="text-right font-bold tabular-nums">{sign(b.correction)}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <table className="table-base">
        <tbody>
          <tr><td className="text-slate-600">Ринковий коефіцієнт марки (Км)</td><td className="text-right font-medium tabular-nums">{formatNumber(b.marketCoef, 2)}</td></tr>
          <tr><td className="text-slate-600">Витратний підхід: Цн·(1−Ез/100)·(1+G/100)·Км</td><td className="text-right font-medium tabular-nums">{formatUsd(b.costValue)}</td></tr>
          <tr>
            <td className="text-slate-600">Порівняльний підхід (медіана {b.analogCount} аналогів)</td>
            <td className="text-right font-medium tabular-nums">{b.marketValue ? formatUsd(b.marketValue) : '—'}</td>
          </tr>
          <tr><td className="text-slate-600">Вага ринкових аналогів (w)</td><td className="text-right font-medium tabular-nums">{formatNumber(b.analogWeight, 2)}</td></tr>
          <tr><td className="font-semibold">Ринкова вартість V</td><td className="text-right font-bold tabular-nums">{formatUsd(result.value)}</td></tr>
          {result.offer && (
            <>
              <tr><td className="text-slate-600">Коефіцієнт викупу салоном (Kti)</td><td className="text-right font-medium tabular-nums">{formatNumber(result.tradeInCoef, 2)}</td></tr>
              <tr><td className="font-semibold">Пропозиція trade-in = V · Kti</td><td className="text-right text-lg font-bold tabular-nums text-brand-700">{formatUsd(result.offer)}</td></tr>
            </>
          )}
        </tbody>
      </table>
      {!b.analogsUsed && (
        <p className="text-xs text-slate-500">Аналогів серед авто салону недостатньо, тому оцінка розрахована лише витратним підходом.</p>
      )}
      {b.floorApplied && <p className="text-xs text-slate-500">Застосовано мінімальну залишкову вартість.</p>}
    </div>
  );
}
