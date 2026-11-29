import { Link } from 'react-router-dom';

/** Галочка згоди на обробку персональних даних (активна дія користувача, без попередньо встановленої позначки). */
export default function ConsentCheckbox({ checked, onChange, error }) {
  return (
    <div>
      <label className="flex items-start gap-2 text-sm text-slate-700">
        <input type="checkbox" className="mt-0.5 h-4 w-4 shrink-0 accent-brand-600" checked={checked} onChange={(e) => onChange(e.target.checked)} />
        <span>
          Даю згоду на обробку моїх персональних даних (ім'я, пошта, телефон) для оформлення замовлень і запису на тест-драйв
          відповідно до Закону України «Про захист персональних даних».{' '}
          <Link to="/privacy" target="_blank" className="font-medium text-brand-700 hover:underline">Політика конфіденційності</Link>
        </span>
      </label>
      {error && <div className="mt-1 text-xs font-medium text-rose-600">{error}</div>}
    </div>
  );
}
