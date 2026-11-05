import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import api, { errorMessage } from '../lib/api.js';
import AuthShell from '../components/AuthShell.jsx';
import Button from '../components/Button.jsx';
import { useToast } from '../context/ToastContext.jsx';

export default function Signup() {
  const navigate = useNavigate();
  const toast = useToast();
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [busy, setBusy] = useState(false);
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const { data } = await api.post('/auth/signup', form);
      toast.info('Code sent. Check your college inbox.');
      navigate('/verify', { state: { email: data.email } });
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell
      title="Create your account"
      subtitle="Use your college email. We will send a code to confirm it."
      footer={<>Already have an account? <Link to="/login" className="font-semibold text-lamp">Log in</Link></>}
    >
      <form onSubmit={submit} className="space-y-4">
        <div>
          <label htmlFor="name" className="label">Name</label>
          <input id="name" className="field" value={form.name} onChange={set('name')} autoComplete="name" required minLength={2} maxLength={60} />
        </div>
        <div>
          <label htmlFor="email" className="label">College email</label>
          <input id="email" type="email" className="field" value={form.email} onChange={set('email')} autoComplete="email" placeholder="you@college.edu" required />
        </div>
        <div>
          <label htmlFor="password" className="label">Password</label>
          <input id="password" type="password" className="field" value={form.password} onChange={set('password')} autoComplete="new-password" required minLength={8} maxLength={72} />
          <p className="mt-1.5 text-xs text-mute">At least 8 characters.</p>
        </div>
        <Button type="submit" loading={busy} className="w-full">Send verification code</Button>
      </form>
    </AuthShell>
  );
}
