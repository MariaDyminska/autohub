import { useSearchParams } from 'react-router-dom';
import { Tabs } from '../components/ui.jsx';
import AdminDashboard from '../components/admin/AdminDashboard.jsx';
import AdminCars from '../components/admin/AdminCars.jsx';
import AdminOrders from '../components/admin/AdminOrders.jsx';
import AdminTestDrives from '../components/admin/AdminTestDrives.jsx';
import AdminBrands from '../components/admin/AdminBrands.jsx';
import AdminCredit from '../components/admin/AdminCredit.jsx';
import AdminSettings from '../components/admin/AdminSettings.jsx';
import AdminUsers from '../components/admin/AdminUsers.jsx';

const TABS = [
  { id: 'dashboard', label: 'Статистика', Component: AdminDashboard },
  { id: 'orders', label: 'Замовлення', Component: AdminOrders },
  { id: 'drives', label: 'Тест-драйви', Component: AdminTestDrives },
  { id: 'cars', label: 'Склад авто', Component: AdminCars },
  { id: 'brands', label: 'Марки та моделі', Component: AdminBrands },
  { id: 'credit', label: 'Кредити й обладнання', Component: AdminCredit },
  { id: 'settings', label: 'Параметри', Component: AdminSettings },
  { id: 'users', label: 'Клієнти', Component: AdminUsers },
];

export default function Admin() {
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') || 'dashboard';
  const Current = (TABS.find((t) => t.id === tab) || TABS[0]).Component;
  return (
    <div className="container-page py-10">
      <h1 className="text-3xl font-bold">Панель менеджера салону</h1>
      <div className="mt-6"><Tabs tabs={TABS} active={tab} onChange={(t) => setParams({ tab: t })} /></div>
      <div className="mt-6"><Current /></div>
    </div>
  );
}
