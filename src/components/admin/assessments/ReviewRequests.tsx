import React, { useCallback, useEffect, useState } from 'react';
import { toPortalError } from '../../../portal/api';
import { StaffReview, staffApi } from '../../../portal/staffApi';
import { Button, Card, ErrorNote, formatWhen } from '../../../portal/ui';
import { useToast } from '../../../lib/toast';

/**
 * Students asking for a mark or a result to be looked at again. Replying closes the request;
 * a mark is changed on the attempt itself, where the change and its reason are recorded.
 */
const ReviewRequests: React.FC<{ onOpenAttempt: (attemptId: string) => void; refreshKey: number }> = ({ onOpenAttempt, refreshKey }) => {
  const toast = useToast();
  const [rows, setRows] = useState<StaffReview[] | null>(null);
  const [error, setError] = useState('');
  const [reply, setReply] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState('');

  const load = useCallback(async () => {
    try { setRows(await staffApi.reviews('OPEN')); setError(''); } catch (err) { setError(toPortalError(err).message); }
  }, []);
  useEffect(() => { load(); }, [load, refreshKey]);

  const answer = async (r: StaffReview, accepted: boolean) => {
    setBusy(r.id);
    try {
      await staffApi.resolveReview(r.id, accepted, reply[r.id] ?? '');
      toast.success('Reply sent to the student.');
      load();
    } catch (err) { toast.error(toPortalError(err).message); } finally { setBusy(''); }
  };

  if (error) return <ErrorNote onRetry={load}>{error}</ErrorNote>;
  if (!rows || rows.length === 0) return null;

  return (
    <section aria-labelledby="rv-title">
      <h3 id="rv-title" className="mb-2 font-bold text-secondary">Review requests from students ({rows.length})</h3>
      <Card className="divide-y divide-gray-100">
        {rows.map(r => (
          <div key={r.id} className="space-y-2 p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="font-semibold text-secondary">{r.student}</p>
                <p className="text-xs text-gray-500">{r.test} · {r.question ? `Question: ${r.question}` : 'About the whole result'} · {formatWhen(r.createdAt)}</p>
              </div>
              <Button tone="ghost" onClick={() => onOpenAttempt(r.attemptId)}>Open the attempt</Button>
            </div>
            <p className="whitespace-pre-wrap rounded-xl bg-gray-50 p-3 text-sm text-secondary">{r.message}</p>
            <label htmlFor={`reply-${r.id}`} className="block text-sm font-medium text-secondary">Your reply (the student reads this)</label>
            <textarea id={`reply-${r.id}`} rows={2} value={reply[r.id] ?? ''} onChange={e => setReply({ ...reply, [r.id]: e.target.value })}
              className="w-full rounded-xl border border-gray-200 p-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary" />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-gray-500">To change a mark, open the attempt and change it there first. Then reply here.</p>
              <div className="flex gap-2">
                <Button tone="ghost" busy={busy === r.id} disabled={!(reply[r.id] ?? '').trim()} onClick={() => answer(r, false)}>Reply, no change</Button>
                <Button busy={busy === r.id} disabled={!(reply[r.id] ?? '').trim()} onClick={() => answer(r, true)}>Reply, student was right</Button>
              </div>
            </div>
          </div>
        ))}
      </Card>
    </section>
  );
};

export default ReviewRequests;
