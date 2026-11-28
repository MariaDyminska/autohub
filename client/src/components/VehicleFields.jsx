import { Field } from './ui.jsx';
import { LABELS } from '../utils/format.js';

export const EMPTY_VEHICLE = {
  brandId: '',
  modelId: '',
  year: '',
  mileage: '',
  fuel: 'petrol',
  engine: '1.6',
  transmission: 'automatic',
  condition: 'good',
  accidents: 'none',
  owners: '1',
  options: [],
};

/**
 * Спільні поля параметрів авто.
 * Використовуються у формі оцінки вартості та у формі розміщення/редагування оголошення.
 */
export default function VehicleFields({ form, setForm, errors = {}, brands, options }) {
  const brand = brands.find((b) => b.id === form.brandId);
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));
  const years = Array.from({ length: 40 }, (_, i) => new Date().getFullYear() - i);

  const toggleOption = (key) =>
    setForm((f) => ({ ...f, options: f.options.includes(key) ? f.options.filter((o) => o !== key) : [...f.options, key] }));

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label="Марка" error={errors.brandId}>
        <select className="input" value={form.brandId} onChange={(e) => setForm((f) => ({ ...f, brandId: e.target.value, modelId: '' }))}>
          <option value="">Оберіть марку</option>
          {brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
        </select>
      </Field>
      <Field label="Модель" error={errors.modelId}>
        <select className="input" value={form.modelId} onChange={set('modelId')} disabled={!brand}>
          <option value="">{brand ? 'Оберіть модель' : 'Спочатку оберіть марку'}</option>
          {brand?.models.map((m) => <option key={m.id} value={m.id}>{m.name} ({LABELS.bodyType[m.bodyType]})</option>)}
        </select>
      </Field>
      <Field label="Рік випуску" error={errors.year}>
        <select className="input" value={form.year} onChange={set('year')}>
          <option value="">Оберіть рік</option>
          {years.map((y) => <option key={y} value={y}>{y}</option>)}
        </select>
      </Field>
      <Field label="Пробіг, тис. км" error={errors.mileage}>
        <input className="input" type="number" min="0" max="1500" placeholder="Напр., 120" value={form.mileage} onChange={set('mileage')} />
      </Field>
      <Field label="Тип пального" error={errors.fuel}>
        <select className="input" value={form.fuel} onChange={set('fuel')}>
          {Object.entries(LABELS.fuel).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </Field>
      <Field label="Об'єм двигуна, л" error={errors.engine}>
        <input className="input" type="number" step="0.1" min="0.6" max="8" value={form.fuel === 'electric' ? '' : form.engine} disabled={form.fuel === 'electric'} placeholder={form.fuel === 'electric' ? 'Не застосовується' : ''} onChange={set('engine')} />
      </Field>
      <Field label="Коробка передач" error={errors.transmission}>
        <select className="input" value={form.transmission} onChange={set('transmission')}>
          {Object.entries(LABELS.transmission).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </Field>
      <Field label="Кількість власників" error={errors.owners}>
        <input className="input" type="number" min="1" max="20" value={form.owners} onChange={set('owners')} />
      </Field>
      <Field label="Технічний стан" error={errors.condition}>
        <select className="input" value={form.condition} onChange={set('condition')}>
          {Object.entries(LABELS.condition).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </Field>
      <Field label="Історія ДТП" error={errors.accidents}>
        <select className="input" value={form.accidents} onChange={set('accidents')}>
          {Object.entries(LABELS.accidents).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </Field>
      <div className="sm:col-span-2">
        <span className="label">Додаткові опції</span>
        <div className="flex flex-wrap gap-2">
          {Object.entries(options).map(([key, label]) => {
            const on = form.options.includes(key);
            return (
              <button key={key} type="button" onClick={() => toggleOption(key)} className={`rounded-full border px-3 py-1.5 text-sm transition ${on ? 'border-brand-500 bg-brand-50 text-brand-700' : 'border-slate-300 bg-white text-slate-600 hover:border-slate-400'}`}>
                {on ? '✓ ' : ''}{label}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/** Приводить значення форми до типів, які очікує API. */
export function vehiclePayload(form) {
  return {
    ...form,
    year: Number(form.year),
    mileage: Number(form.mileage),
    owners: Number(form.owners),
    engine: form.fuel === 'electric' ? 0 : Number(form.engine),
  };
}
