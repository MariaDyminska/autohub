import { useEffect, useState } from 'react';
import { api } from '../../api/client.js';
import { Alert, Spinner } from '../ui.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { formatDate } from '../../utils/format.js';

export default function AdminUsers() {
  const { user: me } = useAuth();
  const [users, setUsers] = useState(null);
  const [error, setError] = useState('');
  const load = () => api('/admin/users').then(setUsers);
  useEffect(() => { load(); }, []);
  if (!users) return <Spinner />;

  const patch = async (id, body) => {
    setError('');
    try {
      await api(`/admin/users/${id}`, { method: 'PATCH', body });
      load();
    } catch (e) {
      setError(e.message);
    }
  };

  return (
    <div className="space-y-3">
      <Alert>{error}</Alert>
      <div className="card overflow-x-auto">
        <table className="table-base">
          <thead><tr><th>Ім'я</th><th>Контакти</th><th>Роль</th><th className="text-right">Замовлень</th><th className="text-right">Тест-драйвів</th><th>Реєстрація</th><th /></tr></thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id} className={u.blocked ? 'text-slate-400' : ''}>
                <td className="font-medium">{u.name}{u.blocked && ' (заблоковано)'}</td>
                <td>{u.email}<div className="text-xs text-slate-500">{u.phone}</div></td>
                <td>{u.role === 'admin' ? 'Менеджер' : 'Клієнт'}</td>
                <td className="text-right">{u.ordersCount}</td>
                <td className="text-right">{u.testDrivesCount}</td>
                <td>{formatDate(u.createdAt)}</td>
                <td className="whitespace-nowrap text-right">
                  {u.id !== me.id && (
                    <>
                      <button type="button" className="btn-ghost px-2 py-1" onClick={() => patch(u.id, { role: u.role === 'admin' ? 'user' : 'admin' })}>{u.role === 'admin' ? 'Зробити клієнтом' : 'Зробити менеджером'}</button>
                      <button type="button" className="btn-ghost px-2 py-1 text-rose-600" onClick={() => patch(u.id, { blocked: !u.blocked })}>{u.blocked ? 'Розблокувати' : 'Заблокувати'}</button>
                    </>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
