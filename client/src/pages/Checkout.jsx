import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../api/client.js';
import CarPhoto from '../components/CarPhoto.jsx';
import CreditOffers from '../components/CreditOffers.jsx';
import { Alert, EmptyState, Field, Spinner } from '../components/ui.jsx';
import { useReference } from '../utils/useReference.js';
import { formatUah, formatUsd } from '../utils/format.js';
import { celebrate, savedPromo, unlock } from '../utils/stickers.js';
import ConsentCheckbox from '../components/ConsentCheckbox.jsx';
import { useAuth } from '../context/AuthContext.jsx';

const TERMS = [12, 24, 36, 48, 60, 72, 84];

/** Оформлення замовлення: обладнання → trade-in → спосіб оплати → підсумок. */
export default function Checkout() {
  const { carId } = useParams();
  const navigate = useNavigate();
  const ref = useReference();
  const [car, setCar] = useState(null);
  const [tradeIns, setTradeIns] = useState([]);
  const [accessoryIds, setAccessoryIds] = useState([]);
  const [tradeInId, setTradeInId] = useState('');
  const [payment, setPayment] = useState('cash');
  const [downPct, setDownPct] = useState(30);
  const [term, setTerm] = useState(48);
  const [programId, setProgramId] = useState('');
  const [offers, setOffers] = useState(null);
  const [preview, setPreview] = useState(null);
  const [comment, setComment] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [promo, setPromo] = useState(savedPromo);
  const [promoApplied, setPromoApplied] = useState(savedPromo);
  const [promoError, setPromoError] = useState('');
  const { user, setUser } = useAuth();
  const needConsent = !user?.consentAt;
  const [consent, setConsent] = useState(false);

  useEffect(() => {
    api(`/cars/${carId}`).then((d) => setCar(d.item)).catch((e) => setError(e.message));
    api('/trade-in/my').then(setTradeIns);
  }, [carId]);

  // Підсумок без кредиту — щоб знати суму до сплати для розрахунку кредиту
  const baseBody = { carId, accessoryIds, tradeInId: tradeInId || null, payment: 'cash', promoCode: promoApplied || undefined };
  useEffect(() => {
    if (!car) return;
    api('/orders/preview', { method: 'POST', body: baseBody })
      .then((p) => { setPreview(p); setError(''); })
      .catch((e) => {
        if (promoApplied && e.errors?.promoCode) {
          setPromoError(e.errors.promoCode);
          setPromoApplied('');
        } else setError(e.message);
      });
  }, [car, accessoryIds, tradeInId, promoApplied]); // eslint-disable-line react-hooks/exhaustive-deps

  const toPay = preview?.toPay || 0;
  const downPayment = Math.round((toPay * downPct) / 100);
  useEffect(() => {
    if (payment !== 'credit' || !toPay) return;
    api('/credit/compare', { method: 'POST', body: { price: toPay, downPayment, term } }).then((r) => {
      setOffers(r.offers);
      const still = r.offers.find((o) => o.programId === programId && o.eligible);
      if (!still) setProgramId(r.offers.find((o) => o.eligible)?.programId || '');
    }).catch(() => setOffers([]));
  }, [payment, toPay, downPayment, term]); // eslint-disable-line react-hooks/exhaustive-deps

  if (error && !car) return <div className="container-page py-16"><EmptyState title="Авто недоступне" text={error} action={<Link to="/catalog" className="btn-primary">До каталогу</Link>} /></div>;
  if (!car || !ref) return <Spinner />;

  const toggle = (id) => setAccessoryIds((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));
  const credit = offers?.find((o) => o.programId === programId);

  const submit = async () => {
    setBusy(true);
    setError('');
    try {
      const body = { ...baseBody, payment, comment, consent, credit: payment === 'credit' ? { programId, downPayment, term } : null };
      const order = await api('/orders', { method: 'POST', body });
      celebrate(`Замовлення ${order.number} оформлено!`);
      if (needConsent) setUser({ ...user, consentAt: new Date().toISOString() });
      unlock('order');
      navigate('/profile?tab=orders', { state: { notice: `Замовлення ${order.number} оформлено. Менеджер зв’яжеться з вами для підтвердження.` } });
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="container-page py-10">
      <Link to={`/cars/${car.id}`} className="text-sm text-brand-700 hover:underline">← До авто</Link>
      <h1 className="mt-2 text-3xl font-bold">Оформлення замовлення</h1>
      <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-6">
          <section className="card p-6">
            <h2 className="font-semibold">1. Додаткове обладнання та послуги</h2>
            <div className="mt-4 grid gap-2 sm:grid-cols-2">
              {ref.meta.accessories.map((a) => {
                const on = accessoryIds.includes(a.id);
                return (
                  <label key={a.id} className={`flex cursor-pointer items-center justify-between gap-3 rounded-xl border p-3 text-sm transition ${on ? 'border-brand-500 bg-brand-50' : 'border-slate-200 hover:border-slate-300'}`}>
                    <span className="flex items-center gap-2"><input type="checkbox" checked={on} onChange={() => toggle(a.id)} className="accent-brand-600" />{a.name}</span>
                    <span className="font-semibold">{formatUsd(a.price)}</span>
                  </label>
                );
              })}
            </div>
          </section>

          <section className="card p-6">
            <h2 className="font-semibold">2. Trade-in</h2>
            {tradeIns.length ? (
              <select className="input mt-4" value={tradeInId} onChange={(e) => setTradeInId(e.target.value)}>
                <option value="">Без trade-in</option>
                {tradeIns.map((v) => <option key={v.id} value={v.id}>{v.title} {v.input.year} — {formatUsd(v.result.offer)}</option>)}
              </select>
            ) : (
              <p className="mt-2 text-sm text-slate-600">У вас немає оцінених авто. <Link to="/trade-in" className="text-brand-700">Оцініть своє авто</Link>, щоб зарахувати його вартість.</p>
            )}
          </section>

          <section className="card p-6">
            <h2 className="font-semibold">3. Спосіб оплати</h2>
            <div className="mt-4 grid gap-2 sm:grid-cols-2">
              {[['cash', 'Повна оплата', 'Готівкою або банківським переказом'], ['credit', 'Кредит', 'Програми банків-партнерів']].map(([v, t, d]) => (
                <label key={v} className={`cursor-pointer rounded-xl border p-4 ${payment === v ? 'border-brand-500 bg-brand-50' : 'border-slate-200'}`}>
                  <input type="radio" name="payment" className="mr-2 accent-brand-600" checked={payment === v} onChange={() => setPayment(v)} />
                  <b>{t}</b><div className="ml-5 text-xs text-slate-500">{d}</div>
                </label>
              ))}
            </div>
            {payment === 'credit' && (
              <div className="mt-5 space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label={`Перший внесок: ${downPct} % (${formatUsd(downPayment)})`}>
                    <input type="range" min="0" max="90" step="5" value={downPct} onChange={(e) => setDownPct(Number(e.target.value))} className="w-full accent-brand-600" />
                  </Field>
                  <Field label="Строк, місяців">
                    <select className="input" value={term} onChange={(e) => setTerm(Number(e.target.value))}>
                      {TERMS.map((t) => <option key={t} value={t}>{t}</option>)}
                    </select>
                  </Field>
                </div>
                {offers ? <CreditOffers offers={offers} selectedId={programId} onSelect={(o) => setProgramId(o.programId)} compact /> : <Spinner />}
              </div>
            )}
          </section>

          <section className="card p-6">
            <Field label="Коментар до замовлення">
              <textarea className="input min-h-20" value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Зручний час для дзвінка, побажання щодо видачі…" />
            </Field>
          </section>
        </div>

        <aside className="card h-fit space-y-4 p-6 lg:sticky lg:top-24">
          <CarPhoto car={car} className="h-36 rounded-xl" />
          <div>
            <div className="font-semibold">{car.title} {car.year}</div>
            <div className="text-sm text-slate-500">{car.trim} · VIN {car.vin}</div>
          </div>
          <div>
            <div className="flex gap-2">
              <input className="input py-2 font-mono uppercase" placeholder="Промокод" value={promo} onChange={(e) => { setPromo(e.target.value); setPromoError(''); }} />
              <button type="button" className="btn-secondary py-2" onClick={() => { setPromoError(''); setPromoApplied(promo.trim().toUpperCase()); }}>OK</button>
            </div>
            {promoError && <div className="mt-1 text-xs text-rose-600">{promoError}</div>}
            {preview?.promoCode && <div className="mt-1 text-xs font-medium text-emerald-700">🦝 Подарунок від Єнота додано до замовлення</div>}
          </div>
          {preview && (
            <table className="table-base">
              <tbody>
                <tr><td>Авто</td><td className="text-right">{formatUsd(preview.carPrice)}</td></tr>
                <tr><td>Обладнання ({preview.accessories.filter((a) => a.id !== 'gift-enot').length})</td><td className="text-right">{formatUsd(preview.accessoriesTotal)}</td></tr>
                {preview.promoCode && <tr><td className="text-emerald-700">🎁 Килимки від Єнота</td><td className="text-right text-emerald-700"><s className="mr-1 text-slate-400">$90</s>$0</td></tr>}
                {preview.tradeIn > 0 && <tr><td>Trade-in</td><td className="text-right text-emerald-600">−{formatUsd(preview.tradeIn)}</td></tr>}
                <tr><td className="font-semibold">До сплати</td><td className="text-right text-lg font-bold">{formatUsd(preview.toPay)}</td></tr>
                <tr><td colSpan={2} className="text-right text-xs text-slate-500">≈ {formatUah(preview.toPayUah)}</td></tr>
                {payment === 'credit' && credit && (
                  <>
                    <tr><td>Перший внесок</td><td className="text-right">{formatUsd(credit.downPayment)}</td></tr>
                    <tr><td>Платіж ({credit.term} міс.)</td><td className="text-right font-semibold">{formatUsd(credit.monthly)}</td></tr>
                  </>
                )}
              </tbody>
            </table>
          )}
          <Alert>{error}</Alert>
          {needConsent && <ConsentCheckbox checked={consent} onChange={setConsent} />}
          <button type="button" className="btn-primary w-full py-3" disabled={busy || (payment === 'credit' && !credit?.eligible) || (needConsent && !consent)} onClick={submit}>
            {busy ? 'Оформлення…' : 'Підтвердити замовлення'}
          </button>
          <p className="text-xs text-slate-500">Після підтвердження менеджером авто резервується за вами на кілька днів.</p>
        </aside>
      </div>
    </div>
  );
}
