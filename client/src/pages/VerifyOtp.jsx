import { useEffect, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import api, { errorMessage } from '../lib/api.js';
import AuthShell from '../components/AuthShell.jsx';
import Button from '../components/Button.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';

const RESEND_COOLDOWN = 30;

export default function VerifyOtp() {
  const { state } = useLocation();
  const navigate = useNavigate();
  const toast = useToast();
  const { setSession } = useAuth();
  const email = state?.email;
  const [otp, setOtp] = useState('');
  const [busy, setBusy] = useState(false);
  const [cooldown, setCooldown] = useState(state?.needsResend ? 0 : RESEND_COOLDOWN);

  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  // Arriving from a login attempt with an unverified account: send a fresh code once.
  useEffect(() => {
    if (!email || !state?.needsResend) return;
    api
      .post('/auth/resend-otp', { email })
      .then(() => {
        toast.info('We sent you a new code.');
        setCooldown(RESEND_COOLDOWN);
      })
      .catch((err) => toast.error(errorMessage(err)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!email) return <Navigate to="/signup" replace />;

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const { data } = await api.post('/auth/verify-otp', { email, otp });
      setSession(data.user, data.token);
      toast.success('Email verified. Welcome to CampusLoop.');
      navigate('/home', { replace: true });
    } catch (err) {
      toast.error(errorMessage(err));
      setBusy(false);
    }
  };

  const resend = async () => {
    try {
      await api.post('/auth/resend-otp', { email });
      toast.info('New code sent.');
      setCooldown(RESEND_COOLDOWN);
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  return (
    <AuthShell
      title="Check your inbox"
      subtitle={<>We sent a 6-digit code to <span className="font-semibold text-chalk">{email}</span>. It expires in 5 minutes.</>}
      footer={<>Wrong address? <Link to="/signup" className="font-semibold text-lamp">Start over</Link></>}
    >
      <form onSubmit={submit} className="space-y-4">
        <div>
          <label htmlFor="otp" className="label">Verification code</label>
          <input
            id="otp"
            className="field text-center font-display text-3xl font-bold tracking-[0.5em]"
            value={otp}
            onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
            inputMode="numeric"
            autoComplete="one-time-code"
            placeholder="······"
            maxLength={6}
            required
            autoFocus
          />
        </div>
        <Button type="submit" loading={busy} disabled={otp.length !== 6} className="w-full">Verify and continue</Button>
        <Button type="button" variant="quiet" onClick={resend} disabled={cooldown > 0} className="w-full">
          {cooldown > 0 ? `Send a new code in ${cooldown}s` : 'Send a new code'}
        </Button>
      </form>
    </AuthShell>
  );
}
