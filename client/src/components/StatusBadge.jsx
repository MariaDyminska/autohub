import { LABELS, STATUS_TONES } from '../utils/format.js';

const TONES = {
  green: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  amber: 'bg-amber-50 text-amber-700 ring-amber-200',
  rose: 'bg-rose-50 text-rose-700 ring-rose-200',
  blue: 'bg-brand-50 text-brand-700 ring-brand-200',
  violet: 'bg-violet-50 text-violet-700 ring-violet-200',
  slate: 'bg-slate-100 text-slate-600 ring-slate-200',
};

const DICTS = { car: 'carStatus', order: 'orderStatus', drive: 'driveStatus' };

/** Кольорова мітка статусу авто, замовлення або тест-драйву. kind: 'car' | 'order' | 'drive' */
export default function StatusBadge({ status, kind = 'car' }) {
  const label = LABELS[DICTS[kind]][status] || status;
  const tone = TONES[STATUS_TONES[status]] || TONES.slate;
  return <span className={`inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${tone}`}>{label}</span>;
}
