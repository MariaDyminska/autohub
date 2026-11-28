import { useEffect, useState } from 'react';
import { api } from '../../api/client.js';
import { ColumnChart, HBarChart } from '../BarChart.jsx';
import { Spinner, StatCard } from '../ui.jsx';
import { formatUsd } from '../../utils/format.js';

const kUsd = (v) => (v >= 1000 ? `$${Math.round(v / 1000)}k` : `$${v}`);

export default function AdminDashboard() {
  const [s, setS] = useState(null);
  useEffect(() => { api('/admin/stats').then(setS); }, []);
  if (!s) return <Spinner />;
  const t = s.totals;
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Нові замовлення" value={t.ordersNew} hint={`${t.ordersInProgress} в роботі`} accent={t.ordersNew > 0} />
        <StatCard label="Продано авто" value={t.sold} hint={`Середній чек ${formatUsd(t.avgCheck)}`} />
        <StatCard label="Виручка" value={formatUsd(t.revenue)} hint={`${t.creditShare} % продажів у кредит`} />
        <StatCard label="Авто на складі" value={t.carsAvailable} hint={`${t.carsReserved} у резерві · ${formatUsd(t.stockValue)}`} />
        <StatCard label="Тест-драйви попереду" value={t.testDrivesUpcoming} />
        <StatCard label="Тест-драйвів проведено" value={t.testDrivesCompleted} hint={`Неявка ${t.noShowRate} %`} />
        <StatCard label="Клієнтів" value={t.clients} />
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="card p-5">
          <h3 className="mb-4 font-semibold">Продажі за місяцями, шт.</h3>
          <ColumnChart data={s.monthly} valueKey="sales" />
        </div>
        <div className="card p-5">
          <h3 className="mb-4 font-semibold">Виручка за місяцями</h3>
          <ColumnChart data={s.monthly} valueKey="revenue" format={kUsd} color="bg-emerald-500" />
        </div>
        <div className="card p-5">
          <h3 className="mb-4 font-semibold">Продажі за марками, шт.</h3>
          <HBarChart data={s.salesByBrand} />
        </div>
        <div className="card p-5">
          <h3 className="mb-4 font-semibold">Найпопулярніші моделі (за тест-драйвами)</h3>
          <HBarChart data={s.topModels} />
        </div>
      </div>
    </div>
  );
}
