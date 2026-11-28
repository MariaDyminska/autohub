import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { Alert, Field } from '../components/ui.jsx';

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [form, setForm] = useState({ email: '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const user = await login(form.email, form.password);
      navigate(location.state?.from || (user.role === 'admin' ? '/admin' : '/profile'), { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="container-page flex justify-center py-16">
      <form onSubmit={submit} className="card w-full max-w-md space-y-4 p-8">
        <h1 className="text-2xl font-bold">Вхід</h1>
        <Alert>{error}</Alert>
        <Field label="Електронна пошта">
          <input className="input" type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
        </Field>
        <Field label="Пароль">
          <input className="input" type="password" required value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
        </Field>
        <button type="submit" className="btn-primary w-full" disabled={busy}>{busy ? 'Вхід…' : 'Увійти'}</button>
        <p className="text-center text-sm text-slate-500">
          Немає облікового запису? <Link to="/register" className="font-semibold text-brand-700">Зареєструватися</Link>
        </p>
        <div className="rounded-xl bg-slate-50 p-3 text-xs text-slate-500">
          Демо-доступ: клієнт <b>user@autohub.ua</b> / user123 · менеджер <b>manager@autohub.ua</b> / admin123
        </div>
      </form>
    </div>
  );
}
