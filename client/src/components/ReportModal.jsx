import { useEffect, useState } from 'react';
import api, { errorMessage } from '../lib/api.js';
import { useToast } from '../context/ToastContext.jsx';
import Button from './Button.jsx';

const REASONS = ['Nudity or sexual content', 'Harassment or hate', 'Spam or scams', 'Looks under 18', 'Something else'];

export default function ReportModal({ partner, onClose, onReported }) {
  const toast = useToast();
  const [reason, setReason] = useState(REASONS[0]);
  const [details, setDetails] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api.post('/reports', {
        reportedSocketUserId: partner.id,
        reason: details.trim() ? `${reason}: ${details.trim()}` : reason,
      });
      toast.success('Report sent. Thanks for keeping CampusLoop safe.');
      onReported();
    } catch (err) {
      toast.error(errorMessage(err, 'Could not send the report.'));
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-40 grid place-items-end bg-black/70 p-0 sm:place-items-center sm:p-4" onClick={onClose}>
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby="report-title"
        onSubmit={submit}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md space-y-4 rounded-t-2xl border border-line bg-dusk p-5 sm:rounded-2xl"
      >
        <h2 id="report-title" className="text-xl font-bold">Report {partner.name}</h2>
        <fieldset className="space-y-2">
          <legend className="sr-only">Reason</legend>
          {REASONS.map((r) => (
            <label key={r} className="flex cursor-pointer items-center gap-3 rounded-xl border border-line px-3 py-2.5 has-[:checked]:border-lamp">
              <input type="radio" name="reason" value={r} checked={reason === r} onChange={() => setReason(r)} className="accent-[#FFB84D]" />
              <span className="text-sm">{r}</span>
            </label>
          ))}
        </fieldset>
        <div>
          <label htmlFor="details" className="label">Details (optional)</label>
          <textarea id="details" rows={3} maxLength={300} value={details} onChange={(e) => setDetails(e.target.value)} className="field resize-none" />
        </div>
        <p className="text-xs text-mute">Accounts reported by three different people are banned automatically.</p>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="quiet" onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="danger" loading={busy}>Send report</Button>
        </div>
      </form>
    </div>
  );
}
