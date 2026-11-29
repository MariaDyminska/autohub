import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { api } from "../api/client.js";
import { useAuth } from "../context/AuthContext.jsx";
import CarCard from "../components/CarCard.jsx";
import StatusBadge from "../components/StatusBadge.jsx";
import {
  Alert,
  EmptyState,
  Field,
  Spinner,
  StatCard,
  Tabs,
} from "../components/ui.jsx";
import TelegramCard from "../components/TelegramCard.jsx";
import {
  formatDate,
  formatDateTime,
  formatDayLabel,
  formatNumber,
  formatUsd,
  LABELS,
} from "../utils/format.js";

function OrdersTab() {
  const [items, setItems] = useState(null);
  const [error, setError] = useState("");
  const load = () => api("/orders/my").then(setItems);
  useEffect(() => {
    load();
  }, []);
  if (!items) return <Spinner />;
  if (!items.length)
    return (
      <EmptyState
        title="Замовлень ще немає"
        action={
          <Link to="/catalog" className="btn-primary">
            Обрати авто
          </Link>
        }
      />
    );
  const cancel = async (id) => {
    setError("");
    try {
      await api(`/orders/${id}/cancel`, { method: "PATCH", body: {} });
      load();
    } catch (e) {
      setError(e.message);
    }
  };
  return (
    <div className="space-y-3">
      <Alert>{error}</Alert>
      {items.map((o) => (
        <div
          key={o.id}
          className="card flex flex-col gap-4 p-4 md:flex-row md:items-center md:justify-between"
        >
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-sm text-slate-500">
                {o.number}
              </span>
              <Link
                to={`/cars/${o.carId}`}
                className="font-semibold hover:text-brand-700"
              >
                {o.car?.title} {o.car?.year}
              </Link>
              <StatusBadge status={o.status} kind="order" />
            </div>
            <div className="mt-1 text-sm text-slate-600">
              До сплати <b>{formatUsd(o.toPay)}</b> ·{" "}
              {LABELS.payment[o.payment]}
              {o.credit &&
                ` (${o.credit.bank}, ${formatUsd(o.credit.monthly)}/міс.)`}
              {o.tradeIn && ` · trade-in ${formatUsd(o.tradeIn.value)}`} ·{" "}
              {formatDateTime(o.createdAt)}
            </div>
            {o.status === "confirmed" && o.reservedUntil && (
              <div className="mt-1 text-xs text-brand-700">
                Авто зарезервоване до {formatDate(o.reservedUntil)}
              </div>
            )}
          </div>
          <div className="flex shrink-0 gap-2">
            <Link
              to={`/orders/${o.id}/document`}
              className="btn-secondary py-2"
            >
              Специфікація
            </Link>
            {["new", "confirmed"].includes(o.status) && (
              <button
                type="button"
                className="btn-ghost py-2 text-rose-600"
                onClick={() => cancel(o.id)}
              >
                Скасувати
              </button>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

function DrivesTab() {
  const [items, setItems] = useState(null);
  const load = () => api("/test-drives/my").then(setItems);
  useEffect(() => {
    load();
  }, []);
  if (!items) return <Spinner />;
  if (!items.length)
    return (
      <EmptyState
        title="Ви ще не записувались на тест-драйв"
        text="Оберіть авто в каталозі та вільний час на його сторінці."
        action={
          <Link to="/catalog" className="btn-primary">
            До каталогу
          </Link>
        }
      />
    );
  const cancel = async (id) => {
    await api(`/test-drives/${id}/cancel`, { method: "PATCH", body: {} });
    load();
  };
  return (
    <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
      {items.map(
        (t) =>
          t.car && (
            <CarCard
              key={t.id}
              car={t.car}
              compact
              footer={
                <div className="space-y-2 border-t border-slate-100 pt-3 text-sm">
                  <div className="flex items-center justify-between">
                    <b>
                      {formatDayLabel(t.date).day}, {t.time}
                    </b>
                    <StatusBadge status={t.status} kind="drive" />
                  </div>
                  {t.status === "booked" && (
                    <button
                      type="button"
                      className="btn-ghost w-full py-1.5 text-rose-600"
                      onClick={() => cancel(t.id)}
                    >
                      Скасувати запис
                    </button>
                  )}
                </div>
              }
            />
          ),
      )}
    </div>
  );
}

function TradeInTab() {
  const [items, setItems] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => {
    api("/trade-in/my").then(setItems);
  }, []);
  if (!items) return <Spinner />;
  if (!items.length)
    return (
      <EmptyState
        title="Немає оцінок trade-in"
        action={
          <Link to="/trade-in" className="btn-primary">
            Оцінити авто
          </Link>
        }
      />
    );
  const remove = async (id) => {
    setError("");
    try {
      await api(`/trade-in/${id}`, { method: "DELETE" });
      setItems(items.filter((v) => v.id !== id));
    } catch (e) {
      setError(e.message);
    }
  };
  return (
    <div className="space-y-3">
      <Alert>{error}</Alert>
      <div className="card overflow-x-auto">
        <table className="table-base">
          <thead>
            <tr>
              <th>Дата</th>
              <th>Авто</th>
              <th>Рік / пробіг</th>
              <th>Стан</th>
              <th className="text-right">Ринкова</th>
              <th className="text-right">Пропозиція</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {items.map((v) => (
              <tr key={v.id}>
                <td className="text-slate-500">{formatDate(v.createdAt)}</td>
                <td className="font-medium">{v.title}</td>
                <td>
                  {v.input.year} · {formatNumber(v.input.mileage)} тис. км
                </td>
                <td>{LABELS.condition[v.input.condition]}</td>
                <td className="text-right">{formatUsd(v.result.value)}</td>
                <td className="text-right font-semibold text-brand-700">
                  {formatUsd(v.result.offer)}
                </td>
                <td className="text-right">
                  <button
                    type="button"
                    className="btn-ghost px-2 py-1 text-rose-600"
                    onClick={() => remove(v.id)}
                  >
                    Видалити
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function SettingsTab() {
  const { user, setUser } = useAuth();
  const [form, setForm] = useState({
    name: user.name,
    phone: user.phone || "",
  });
  const [msg, setMsg] = useState("");
  const save = async (e) => {
    e.preventDefault();
    const d = await api("/auth/me", { method: "PUT", body: form });
    setUser(d.user);
    setMsg("Зміни збережено");
  };
  return (
    <div className="grid items-start gap-6 lg:grid-cols-2">
      <form onSubmit={save} className="card space-y-4 p-6">
        <Alert tone="success">{msg}</Alert>
        <Field label="Ім'я та прізвище">
          <input
            className="input"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
          />
        </Field>
        <Field label="Телефон">
          <input
            className="input"
            value={form.phone}
            onChange={(e) => setForm({ ...form, phone: e.target.value })}
          />
        </Field>
        <Field label="Електронна пошта">
          <input className="input bg-slate-50" value={user.email} disabled />
        </Field>
        <button type="submit" className="btn-primary">
          Зберегти
        </button>
      </form>
      <div className="space-y-6">
        <TelegramCard />
        <PrivacyCard />
      </div>
    </div>
  );
}

/** Згода на обробку персональних даних і видалення акаунта (відкликання згоди). */
function PrivacyCard() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState("");
  const remove = async () => {
    setError("");
    try {
      await api("/auth/me", { method: "DELETE" });
      logout();
      navigate("/", { replace: true });
    } catch (e) {
      setError(e.message);
      setConfirm(false);
    }
  };
  return (
    <div className="card space-y-3 p-6">
      <h3 className="font-semibold">Персональні дані</h3>
      <p className="text-sm text-slate-600">
        {user.consentAt
          ? `Згоду на обробку персональних даних надано ${new Date(user.consentAt).toLocaleDateString("uk-UA")} (редакція ${user.consentVersion}).`
          : "Згоду на обробку персональних даних буде запитано під час першого замовлення."}{" "}
        <Link to="/privacy" className="text-brand-700 hover:underline">Політика конфіденційності</Link>
      </p>
      <Alert>{error}</Alert>
      {!confirm ? (
        <button type="button" className="btn-ghost px-0 text-rose-600" onClick={() => setConfirm(true)}>Видалити акаунт і відкликати згоду</button>
      ) : (
        <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
          Ім'я, пошту й телефон буде знеособлено, майбутні тест-драйви скасовано. Історія замовлень залишиться без ваших даних. Продовжити?
          <div className="mt-2 flex gap-2">
            <button type="button" className="btn-danger py-1.5" onClick={remove}>Так, видалити</button>
            <button type="button" className="btn-secondary py-1.5" onClick={() => setConfirm(false)}>Скасувати</button>
          </div>
        </div>
      )}
    </div>
  );
}

export default function Profile() {
  const { user } = useAuth();
  const location = useLocation();
  const [params, setParams] = useSearchParams();
  const tab = params.get("tab") || "orders";
  const [summary, setSummary] = useState(null);

  useEffect(() => {
    Promise.all([
      api("/orders/my"),
      api("/test-drives/my"),
      api("/trade-in/my"),
    ]).then(([o, t, v]) =>
      setSummary({
        orders: o.length,
        active: o.filter((x) => ["new", "confirmed", "paid"].includes(x.status))
          .length,
        drives: t.filter((x) => x.status === "booked").length,
        tradeIn: v.length,
      }),
    );
  }, [tab]);

  return (
    <div className="container-page py-10">
      <h1 className="text-3xl font-bold">Особистий кабінет</h1>
      <p className="mt-1 text-slate-600">
        {user.name} · {user.email}
      </p>
      {location.state?.notice && (
        <div className="mt-4">
          <Alert tone="success">{location.state.notice}</Alert>
        </div>
      )}
      {summary && (
        <div className="mt-6 grid gap-4 sm:grid-cols-4">
          <StatCard
            label="Замовлень"
            value={summary.orders}
            hint={`${summary.active} в роботі`}
          />
          <StatCard
            label="Тест-драйви"
            value={summary.drives}
            hint="заплановано"
            accent={summary.drives > 0}
          />
          <StatCard label="Оцінок trade-in" value={summary.tradeIn} />
          <StatCard label="Клієнт з" value={formatDate(user.createdAt)} />
        </div>
      )}
      <div className="mt-6">
        <Tabs
          active={tab}
          onChange={(t) => setParams({ tab: t })}
          tabs={[
            { id: "orders", label: "Замовлення" },
            { id: "drives", label: "Тест-драйви" },
            { id: "tradein", label: "Trade-in" },
            { id: "settings", label: "Профіль і сповіщення" },
          ]}
        />
      </div>
      <div className="mt-6">
        {tab === "orders" && <OrdersTab />}
        {tab === "drives" && <DrivesTab />}
        {tab === "tradein" && <TradeInTab />}
        {tab === "settings" && <SettingsTab />}
      </div>
    </div>
  );
}
