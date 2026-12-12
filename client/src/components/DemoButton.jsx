import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Button from './Button.jsx';
import { DEMO_MODE } from '../lib/config.js';
import { errorMessage } from '../lib/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';

/**
 * One-click login as a demo account. Each click hands out the next demo account, so opening
 * a second tab (or an incognito window) and clicking again gives you someone to call.
 */
export default function DemoButton({ className = '', variant = 'ghost', withHint = false }) {
  const { demoLogin } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const [busy, setBusy] = useState(false);

  if (!DEMO_MODE) return null;

  const start = async () => {
    setBusy(true);
    try {
      const user = await demoLogin();
      toast.success(`Signed in as ${user.name}. Open a second tab and click "Try live demo" again to call yourself.`);
      navigate('/home', { replace: true });
    } catch (err) {
      toast.error(errorMessage(err));
      setBusy(false);
    }
  };

  return (
    <div className={withHint ? 'space-y-2' : ''}>
      <Button type="button" variant={variant} loading={busy} onClick={start} className={className}>
        Try live demo
      </Button>
      {withHint && (
        <p className="text-sm text-mute">
          No college email needed. Open two tabs and click it in both to video-chat with yourself.
        </p>
      )}
    </div>
  );
}
