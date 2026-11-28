import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import VehicleFields, { EMPTY_VEHICLE, vehiclePayload } from '../components/VehicleFields.jsx';
import ValuationBreakdown from '../components/ValuationBreakdown.jsx';
import CarImage from '../components/CarImage.jsx';
import { Alert, Spinner } from '../components/ui.jsx';
import { useReference } from '../utils/useReference.js';
import { formatUah, formatUsd } from '../utils/format.js';

/** Оцінка авто клієнта для обміну (trade-in) за математичною моделлю зносу. */
export default function TradeIn() {
  const ref = useReference();
  const { user } = useAuth();
  const [form, setForm] = useState(EMPTY_VEHICLE);
  const [errors, setErrors] = useState({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [valuation, setValuation] = useState(null);

  if (!ref) return <Spinner />;

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    setErrors({});
    try {
      setValuation(await api('/trade-in', { method: 'POST', body: vehiclePayload(form) }));
      setTimeout(() => document.getElementById('result')?.scrollIntoView({ behavior: 'smooth' }), 50);
    } catch (err) {
      setError(err.message);
      setErrors(err.errors);
    } finally {
      setBusy(false);
    }
  };

  const r = valuation?.result;
  return (
    <div className="container-page py-10">
      <h1 className="text-3xl font-bold">Trade-in: обміняйте своє авто на нове</h1>
      <p className="mt-2 max-w-3xl text-slate-600">
        Оцінка враховує фізичний знос (вік і пробіг), стан, історію ДТП і комплектацію, а також ціни схожих авто з пробігом у салоні. Суму пропозиції можна зарахувати під час оформлення замовлення.
      </p>
      <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,1fr)_420px]">
        <form onSubmit={submit} className="card h-fit space-y-5 p-6" noValidate>
          <Alert>{error}</Alert>
          <VehicleFields form={form} setForm={setForm} errors={errors} brands={ref.brands} options={ref.meta.options} />
          <div className="flex flex-wrap items-center gap-3">
            <button type="submit" className="btn-primary px-6" disabled={busy}>{busy ? 'Розрахунок…' : 'Оцінити авто'}</button>
            <button type="button" className="btn-ghost" onClick={() => { setForm(EMPTY_VEHICLE); setValuation(null); setErrors({}); }}>Очистити</button>
            {!user && <span className="text-xs text-slate-500"><Link to="/login" className="text-brand-700">Увійдіть</Link>, щоб зберегти оцінку й використати її в замовленні</span>}
          </div>
        </form>
        <aside id="result" className="space-y-4">
          {!r ? (
            <div className="card p-6 text-center text-slate-500">
              <CarImage className="mx-auto h-32 rounded-xl" />
              <p className="mt-4 text-sm">Заповніть параметри свого авто й натисніть «Оцінити авто».</p>
            </div>
          ) : (
            <>
              <div className="card overflow-hidden">
                <div className="bg-brandDeep p-6 text-white">
                  <div className="text-sm text-white/80">{valuation.title}, {valuation.input.year}</div>
                  <div className="mt-1 text-sm text-white/80">Салон готовий зарахувати</div>
                  <div className="text-4xl font-extrabold">{formatUsd(r.offer)}</div>
                  <div className="text-sm text-white/85">≈ {formatUah(r.offerUah)}</div>
                  <div className="mt-4 rounded-xl bg-white/15 p-3 text-sm">Ринкова вартість: <b>{formatUsd(r.min)} – {formatUsd(r.max)}</b></div>
                </div>
                <div className="p-4 text-sm">
                  {valuation.id ? (
                    <span className="text-emerald-700">Оцінку збережено. Оберіть авто в <Link to="/catalog" className="font-semibold underline">каталозі</Link> і додайте її під час оформлення.</span>
                  ) : <Link to="/register" className="btn-primary w-full">Зареєструватися, щоб використати</Link>}
                </div>
              </div>
              <div className="card p-5">
                <h2 className="mb-3 font-semibold">Як отримано цю суму</h2>
                <ValuationBreakdown result={r} />
              </div>
            </>
          )}
        </aside>
      </div>
    </div>
  );
}
