import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { Alert, Field } from '../components/ui.jsx';
import ConsentCheckbox from '../components/ConsentCheckbox.jsx';

export default function Register() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: '', email: '', phone: '', password: '', consent: false });
  const [errors, setErrors] = useState({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    setErrors({});
    try {
      await register(form);
      navigate('/profile', { replace: true });
    } catch (err) {
      setError(err.message);
      setErrors(err.errors);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="container-page flex justify-center py-16">
      <form onSubmit={submit} className="card w-full max-w-md space-y-4 p-8" noValidate>
        <h1 className="text-2xl font-bold">Реєстрація</h1>
        <Alert>{error}</Alert>
        <Field label="Ім'я та прізвище" error={errors.name}>
          <input className="input" value={form.name} onChange={set('name')} />
        </Field>
        <Field label="Електронна пошта" error={errors.email}>
          <input className="input" type="email" value={form.email} onChange={set('email')} />
        </Field>
        <Field label="Телефон" error={errors.phone} hint="Менеджер зателефонує для підтвердження замовлення">
          <input className="input" placeholder="+380 67 123 45 67" value={form.phone} onChange={set('phone')} />
        </Field>
        <Field label="Пароль" error={errors.password} hint="Щонайменше 6 символів">
          <input className="input" type="password" value={form.password} onChange={set('password')} />
        </Field>
        <ConsentCheckbox checked={form.consent} onChange={(v) => { setForm({ ...form, consent: v }); setErrors({ ...errors, consent: '' }); }} error={errors.consent} />
        <button type="submit" className="btn-primary w-full" disabled={busy || !form.consent}>{busy ? 'Створення…' : 'Створити обліковий запис'}</button>
        <p className="text-center text-sm text-slate-500">
          Вже маєте обліковий запис? <Link to="/login" className="font-semibold text-brand-700">Увійти</Link>
        </p>
      </form>
    </div>
  );
}
