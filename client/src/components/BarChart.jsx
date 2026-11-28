/** Проста горизонтальна стовпчикова діаграма на SVG/HTML без сторонніх бібліотек. */
export function HBarChart({ data, format = (v) => v }) {
  const max = Math.max(...data.map((d) => d.value), 1);
  return (
    <div className="space-y-2">
      {data.map((d) => (
        <div key={d.label} className="grid grid-cols-[160px_1fr_60px] items-center gap-3 text-sm">
          <span className="truncate text-slate-600">{d.label}</span>
          <div className="h-3 rounded-full bg-slate-100">
            <div className="h-3 rounded-full bg-brand-500" style={{ width: `${(d.value / max) * 100}%` }} />
          </div>
          <span className="text-right font-medium tabular-nums">{format(d.value)}</span>
        </div>
      ))}
    </div>
  );
}

/** Вертикальна стовпчикова діаграма за місяцями. */
export function ColumnChart({ data, valueKey, format = (v) => v, color = 'bg-brand-500' }) {
  const max = Math.max(...data.map((d) => d[valueKey]), 1);
  return (
    <div className="flex h-48 items-end gap-3">
      {data.map((d) => (
        <div key={d.label} className="flex flex-1 flex-col items-center gap-1">
          <span className="text-xs font-medium tabular-nums text-slate-700">{format(d[valueKey])}</span>
          <div className="flex h-36 w-full items-end">
            <div className={`w-full rounded-t-lg ${color}`} style={{ height: `${Math.max((d[valueKey] / max) * 100, 2)}%` }} />
          </div>
          <span className="text-xs text-slate-500">{d.label}</span>
        </div>
      ))}
    </div>
  );
}
