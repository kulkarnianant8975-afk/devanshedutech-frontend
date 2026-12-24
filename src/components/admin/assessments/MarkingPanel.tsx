import React, { useCallback, useEffect, useState } from 'react';
import { toPortalError } from '../../../portal/api';
import { AttentionRow, staffApi } from '../../../portal/staffApi';
import { Button, Card, Chip, Empty, ErrorNote, Spinner, formatWhen } from '../../../portal/ui';
import AttemptReview from './AttemptReview';
import ReviewRequests from './ReviewRequests';

type Row = Awaited<ReturnType<typeof staffApi.marking>>[number];

/** Written answers waiting for a person, oldest first, and students' requests for a second look. */
const MarkingPanel: React.FC<{ canGrade: boolean; canManage?: boolean; onChanged: () => void }> = ({ canGrade, canManage, onChanged }) => {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const [round, setRound] = useState(0);
  const [watch, setWatch] = useState<AttentionRow[]>([]);
  const load = useCallback(async () => {
    try {
      const [m, a] = await Promise.all([staffApi.marking(), staffApi.attention().catch(() => [])]);
      setRows(m); setWatch(a); setError('');
    } catch (err) { setError(toPortalError(err).message); }
  }, []);
  useEffect(() => { load(); }, [load]);

  if (open) return <AttemptReview attemptId={open} canGrade={canGrade} canManage={canManage ?? false} onBack={() => { setOpen(null); load(); setRound(n => n + 1); onChanged(); }} />;
  if (error) return <ErrorNote onRetry={load}>{error}</ErrorNote>;
  if (!rows) return <Spinner />;
  return (
    <div className="space-y-6">
      {watch.length > 0 && (
        <section aria-labelledby="at-title">
          <h3 id="at-title" className="mb-1 font-bold text-secondary">Students who kept leaving the test ({watch.length})</h3>
          <p className="mb-2 text-xs text-gray-500">From the last 60 days. Open an attempt to see each time the student left, and to allow a retake if it was a genuine accident.</p>
          <Card className="divide-y divide-gray-100">
            {watch.map(w => (
              <div key={w.attemptId} className="flex flex-wrap items-center justify-between gap-3 p-4">
                <div>
                  <p className="font-semibold text-secondary">{w.student}</p>
                  <p className="text-xs text-gray-500">{w.test} · {w.endedAutomatically ? `ended ${formatWhen(w.at)}` : w.inProgress ? 'still in progress' : `started ${formatWhen(w.at)}`}
                    {w.score != null && !w.inProgress ? ` · scored ${w.score} of ${w.maxScore}` : ''}</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {w.endedAutomatically
                    ? <Chip tone="red">Auto-submitted: left the test {w.strikes} times</Chip>
                    : <Chip tone="amber">Left the test {w.strikes} times</Chip>}
                  <Button tone="ghost" onClick={() => setOpen(w.attemptId)}>Open</Button>
                </div>
              </div>
            ))}
          </Card>
        </section>
      )}
      <ReviewRequests onOpenAttempt={setOpen} refreshKey={round} />
      <section aria-labelledby="mk-title">
        <h3 id="mk-title" className="mb-2 font-bold text-secondary">Answers to mark</h3>
        {rows.length === 0 ? <Empty title="Nothing to mark">Written answers appear here as students submit them.</Empty> : (
          <Card className="divide-y divide-gray-100">
            {rows.map(r => (
              <div key={r.attemptId} className="flex flex-wrap items-center justify-between gap-3 p-4">
                <div><p className="font-semibold text-secondary">{r.student}</p><p className="text-xs text-gray-500">{r.test} · submitted {formatWhen(r.submittedAt)} · {r.toMark} answer{r.toMark === 1 ? '' : 's'} to mark</p></div>
                <Button onClick={() => setOpen(r.attemptId)}>Mark</Button>
              </div>
            ))}
          </Card>
        )}
      </section>
    </div>
  );
};

export default MarkingPanel;
