import { useEffect, useState } from 'react';
import { api } from '../../api/client.js';
import { Alert, Field, Spinner } from '../ui.jsx';
import TelegramCard from '../TelegramCard.jsx';
import { LABELS } from '../../utils/format.js';
import { resetReferenceCache } from '../../utils/useReference.js';

const NUMERIC = [
  ['Модель оцінки trade-in', [
    ['wearA', 'Коефіцієнт A (вплив віку)', 0.001],
    ['wearB', 'Коефіцієнт B (вплив пробігу)', 0.0001],
    ['tradeInCoef', 'Коефіцієнт викупу салоном', 0.01],
    ['minResidual', 'Мінімальна залишкова вартість (частка)', 0.01],
    ['analogWeight', 'Вага ринкових аналогів (w)', 0.05],
    ['minAnalogs', 'Мінімум аналогів', 1],
    ['spread', 'Діапазон ціни (±)', 0.01],
  ]],
  ['Тест-драйви', [
    ['testDriveStartHour', 'Початок роботи, год', 1],
    ['testDriveEndHour', 'Кінець роботи, год', 1],
    ['testDriveDaysAhead', 'Запис наперед, днів', 1],
    ['testDriveMaxActive', 'Активних записів на клієнта', 1],
  ]],
  ['Продаж', [
    ['usdRate', 'Курс, грн/$', 0.01],
    ['reservationDays', 'Резерв авто після підтвердження, днів', 1],
  ]],
];

const GROUPS = [
  ['conditionAdj', 'Технічний стан, %', LABELS.condition],
  ['accidentAdj', 'Історія ДТП, %', LABELS.accidents],
  ['fuelAdj', 'Тип пального, %', LABELS.fuel],
  ['transmissionAdj', 'Коробка передач, %', LABELS.transmission],
];

/** Параметри математичної моделі та бізнес-правил салону. */
export default function AdminSettings() {
  const [s, setS] = useState(null);
  const [msg, setMsg] = useState({});
  useEffect(() => { api('/admin/settings').then(setS); }, []);
  if (!s) return <Spinner />;

  const save = async () => {
    setMsg({});
    try {
      setS(await api('/admin/settings', { method: 'PUT', body: s }));
      resetReferenceCache();
      setMsg({ tone: 'success', text: 'Параметри збережено' });
    } catch (e) {
      setMsg({ tone: 'error', text: e.message });
    }
  };
  const reset = async () => {
    setS(await api('/admin/settings/reset', { method: 'POST' }));
    setMsg({ tone: 'success', text: 'Відновлено значення за замовчуванням' });
  };

  return (
    <div className="space-y-6">
      <TelegramCard manager />
      <Alert tone="info">Ω = A·T + B·L; Ез = 100·(1 − e^−Ω); V = Цн·(1 − Ез/100)·(1 + G/100)·Км; пропозиція trade-in = V·Kti.</Alert>
      <div className="grid gap-6 lg:grid-cols-3">
        {NUMERIC.map(([title, fields]) => (
          <div key={title} className="card space-y-4 p-5">
            <h3 className="font-semibold">{title}</h3>
            {fields.map(([key, label, step]) => (
              <Field key={key} label={label}>
                <input className="input" type="number" step={step} value={s[key]} onChange={(e) => setS({ ...s, [key]: e.target.value })} />
              </Field>
            ))}
          </div>
        ))}
      </div>
      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
        {GROUPS.map(([key, title, labels]) => (
          <div key={key} className="card space-y-3 p-5">
            <h3 className="font-semibold">{title}</h3>
            {Object.keys(s[key]).map((k) => (
              <Field key={k} label={labels[k] || k}>
                <input className="input" type="number" step="0.5" value={s[key][k]} onChange={(e) => setS({ ...s, [key]: { ...s[key], [k]: e.target.value } })} />
              </Field>
            ))}
          </div>
        ))}
      </div>
      {msg.text && <Alert tone={msg.tone}>{msg.text}</Alert>}
      <div className="flex gap-3">
        <button type="button" className="btn-primary" onClick={save}>Зберегти параметри</button>
        <button type="button" className="btn-secondary" onClick={reset}>Скинути до стандартних</button>
      </div>
    </div>
  );
}
