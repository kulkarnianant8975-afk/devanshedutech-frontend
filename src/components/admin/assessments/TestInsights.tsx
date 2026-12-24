import React, { useCallback, useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { toPortalError } from '../../../portal/api';
import { TestAnalytics, staffApi } from '../../../portal/staffApi';
import { Button, Card, Chip, ErrorNote, Spinner, TYPE_LABEL } from '../../../portal/ui';
import { useToast } from '../../../lib/toast';

const Stat: React.FC<{ label: string; value: React.ReactNode; note?: string }> = ({ label, value, note }) => (
  <div className="rounded-xl bg-gray-50 p-3">
    <dt className="text-xs text-gray-500">{label}</dt>
    <dd className="text-xl font-bold text-secondary">{value}</dd>
    {note && <p className="text-xs text-gray-500">{note}</p>}
  </div>
);

const pct = (v?: number | null) => (v == null ? '–' : `${v}%`);

/**
 * What a test showed, and who is still to take it. One colour for the bars, the number written
 * next to each one, so nothing depends on telling shades apart.
 */
const TestInsights: React.FC<{ testId: string; practice: boolean; canManage: boolean; canGrade: boolean; refreshKey: number }> = ({ testId, practice, canManage, canGrade, refreshKey }) => {
  const toast = useToast();
  const [data, setData] = useState<TestAnalytics | null>(null);
  const [waiting, setWaiting] = useState<{ userId: string; name: string; batch?: string | null }[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const [a, n] = await Promise.all([staffApi.analytics(testId), staffApi.notStarted(testId)]);
      setData(a); setWaiting(n); setError('');
    } catch (err) { setError(toPortalError(err).message); }
  }, [testId]);
  useEffect(() => { load(); }, [load, refreshKey]);

  const download = async () => {
    setBusy(true);
    try { await staffApi.exportResults(testId); } catch (err) { toast.error(toPortalError(err).message); } finally { setBusy(false); }
  };

  const excuse = async (userId: string, name: string) => {
    const reason = window.prompt(`Why is ${name} excused from this test? (It will not count against their rank.)`);
    if (!reason || !reason.trim()) return;
    try { await staffApi.exempt(testId, userId, reason.trim()); toast.success(`${name} is excused from this test.`); load(); }
    catch (err) { toast.error(toPortalError(err).message); }
  };

  if (error) return <ErrorNote onRetry={load}>{error}</ErrorNote>;
  if (!data) return <Spinner />;
  const tallest = Math.max(1, ...data.distribution.map(b => b.count));

  return (
    <>
      <Card className="p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h4 className="font-bold text-secondary">How it went</h4>
          {canGrade && <Button tone="ghost" busy={busy} onClick={download}><Download size={15} aria-hidden="true" /> Download results (CSV)</Button>}
        </div>
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Stat label="Took it" value={`${data.submitted} of ${data.eligible}`} note={data.completion == null ? undefined : `${data.completion}% of the students it is for`} />
          <Stat label="Average" value={pct(data.average)} note={data.graded ? `Middle score ${pct(data.median)}` : 'No marked attempts yet'} />
          <Stat label="Highest / lowest" value={data.graded ? `${data.highest}% / ${data.lowest}%` : '–'} />
          <Stat label="Passed" value={pct(data.passRate)} note={data.graded ? `of ${data.graded} marked` : undefined} />
        </dl>

        {data.graded > 0 && (
          <div className="mt-5 grid gap-6 lg:grid-cols-2">
            <section aria-label="Spread of scores">
              <h5 className="text-sm font-semibold text-secondary">Spread of scores (percent)</h5>
              <table className="mt-2 w-full text-xs">
                <tbody>
                  {data.distribution.map(b => (
                    <tr key={b.label}>
                      <th scope="row" className="w-20 py-0.5 pr-2 text-right font-normal text-gray-500">{b.label}</th>
                      <td className="py-0.5"><div className="h-4 rounded-sm bg-sky-600" style={{ width: `${(b.count / tallest) * 100}%`, minWidth: b.count ? 4 : 0 }} /></td>
                      <td className="w-8 py-0.5 pl-2 font-semibold text-secondary">{b.count}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>

            <section aria-label="Topics">
              <h5 className="text-sm font-semibold text-secondary">By topic, weakest first</h5>
              <table className="mt-2 w-full text-xs">
                <tbody>
                  {data.topics.map(t => (
                    <tr key={t.topic}>
                      <th scope="row" className="w-32 truncate py-0.5 pr-2 text-right font-normal text-gray-500">{t.topic}</th>
                      <td className="py-0.5"><div className="h-4 rounded-sm bg-sky-600" style={{ width: `${Math.max(0, Math.min(100, t.accuracy))}%`, minWidth: 2 }} /></td>
                      <td className="w-12 py-0.5 pl-2 font-semibold text-secondary">{t.accuracy}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {data.batches.length > 1 && (
                <>
                  <h5 className="mt-4 text-sm font-semibold text-secondary">By batch</h5>
                  <table className="mt-1 w-full text-xs">
                    <thead><tr className="text-left text-gray-500"><th className="py-1 font-medium">Batch</th><th className="py-1 font-medium">Students</th><th className="py-1 font-medium">Average</th><th className="py-1 font-medium">Passed</th></tr></thead>
                    <tbody>{data.batches.map(b => <tr key={b.batch} className="border-t border-gray-100"><td className="py-1">{b.batch}</td><td>{b.students}</td><td>{b.average}%</td><td>{b.passRate}%</td></tr>)}</tbody>
                  </table>
                </>
              )}
            </section>
          </div>
        )}

        {data.questions.length > 0 && (
          <section aria-label="Questions" className="mt-5">
            <h5 className="text-sm font-semibold text-secondary">Question by question, hardest first</h5>
            <div className="overflow-x-auto">
              <table className="mt-2 w-full text-sm">
                <thead><tr className="text-left text-xs text-gray-500">
                  <th className="py-1 font-medium">Question</th><th className="py-1 font-medium">Marks earned</th><th className="py-1 font-medium">Full marks</th><th className="py-1 font-medium">Left blank</th></tr></thead>
                <tbody>
                  {data.questions.map(q => (
                    <tr key={q.id} className="border-t border-gray-100">
                      <td className="py-1.5"><p className="font-medium text-secondary">{q.title}</p><p className="text-xs text-gray-500">{TYPE_LABEL[q.type] ?? q.type}{q.topic ? ` · ${q.topic}` : ''}</p></td>
                      <td>{q.average}% {q.average < 40 && <Chip tone="red" className="ml-1">Hard</Chip>}</td>
                      <td>{q.fullMarks} of {q.answeredBy}</td>
                      <td>{q.skipped}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-2 text-xs text-gray-500">A question nearly everyone got wrong is worth a second look: open any attempt to correct its answer key, and every student is re-marked.</p>
          </section>
        )}
      </Card>

      {!practice && waiting.length > 0 && (
        <Card className="p-5">
          <h4 className="font-bold text-secondary">Not started ({waiting.length})</h4>
          <p className="text-xs text-gray-500">A required test that is missed counts as zero in the series rank, unless the student is excused.</p>
          <ul className="mt-2 divide-y divide-gray-100 text-sm">
            {waiting.map(w => (
              <li key={w.userId} className="flex items-center justify-between gap-3 py-2">
                <span><span className="font-medium text-secondary">{w.name}</span> <span className="text-xs text-gray-500">{w.batch || 'No batch'}</span></span>
                {canManage && <Button tone="ghost" onClick={() => excuse(w.userId, w.name)}>Excuse</Button>}
              </li>
            ))}
          </ul>
        </Card>
      )}
    </>
  );
};

export default TestInsights;
