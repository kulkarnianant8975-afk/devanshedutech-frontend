import React, { useCallback, useEffect, useState } from 'react';
import { toPortalError } from '../../../portal/api';
import { staffApi } from '../../../portal/staffApi';
import { Button, Card, Empty, ErrorNote, Spinner, formatWhen } from '../../../portal/ui';
import AttemptReview from './AttemptReview';
import ReviewRequests from './ReviewRequests';

type Row = Awaited<ReturnType<typeof staffApi.marking>>[number];

/** Written answers waiting for a person, oldest first, and students' requests for a second look. */
const MarkingPanel: React.FC<{ canGrade: boolean; onChanged: () => void }> = ({ canGrade, onChanged }) => {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const [round, setRound] = useState(0);
  const load = useCallback(async () => {
    try { setRows(await staffApi.marking()); setError(''); } catch (err) { setError(toPortalError(err).message); }
  }, []);
  useEffect(() => { load(); }, [load]);

  if (open) return <AttemptReview attemptId={open} canGrade={canGrade} canManage={false} onBack={() => { setOpen(null); load(); setRound(n => n + 1); onChanged(); }} />;
  if (error) return <ErrorNote onRetry={load}>{error}</ErrorNote>;
  if (!rows) return <Spinner />;
  return (
    <div className="space-y-6">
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
