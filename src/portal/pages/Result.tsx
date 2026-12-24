import React from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { CheckCircle2, CircleDashed, CircleSlash, Clock3, XCircle } from 'lucide-react';
void OUTCOME_LABEL;
import { portalApi, toPortalError, ResultQuestion } from '../api';
import { Card, Chip, ErrorNote, Spinner, formatWhen, GRADING_LABEL, TYPE_LABEL, LANGUAGE_LABEL, OUTCOME_LABEL } from '../ui';
import { isLab, LabFeedback } from '../api';
import { CaseList } from '../lab/CodeWorkspace';
import Leaderboard from './Leaderboard';

const OUTCOME = {
  CORRECT: { label: 'Correct', tone: 'green' as const, Icon: CheckCircle2 },
  PARTIAL: { label: 'Partly right', tone: 'amber' as const, Icon: CircleDashed },
  WRONG: { label: 'Wrong', tone: 'red' as const, Icon: XCircle },
  SKIPPED: { label: 'Not answered', tone: 'gray' as const, Icon: CircleSlash },
  PENDING: { label: 'Being marked', tone: 'amber' as const, Icon: Clock3 },
};

const optionText = (q: ResultQuestion, ids?: string[] | null) =>
  (ids ?? []).map(id => q.body.options?.find(o => o.id === id)?.text ?? id).join(', ');

const yourAnswer = (q: ResultQuestion): string => {
  const r = q.response;
  if (!r) return '';
  if (r.selected?.length) return optionText(q, r.selected);
  return r.value ?? r.text ?? '';
};

const rightAnswer = (q: ResultQuestion): string => {
  const c = q.correct;
  if (!c) return '';
  if (c.correct?.length) return optionText(q, c.correct);
  if (c.value != null) return `${c.value}${c.tolerance ? ` (±${c.tolerance})` : ''}`;
  return (c.accepted ?? []).join('  or  ');
};

/** What the runner found for a code, SQL or notebook answer, as much as the student may now see. */
export const LabReport: React.FC<{ lab: LabFeedback }> = ({ lab }) => (
  <div className="mt-3 space-y-2 text-sm">
    {lab.kind === 'UNAVAILABLE' && <p className="rounded-lg bg-amber-50 p-2 text-amber-900">{lab.message}</p>}
    {lab.compileError && <pre className="overflow-x-auto whitespace-pre-wrap rounded-lg bg-red-50 p-2 font-mono text-xs text-red-800">{lab.compileError}</pre>}
    {lab.kind === 'CODE' && lab.total != null && <p className="font-semibold text-secondary">{lab.passed} of {lab.total} tests passed{lab.language ? ` · ${LANGUAGE_LABEL[lab.language] ?? lab.language}` : ''}</p>}
    {lab.groups && <ul className="flex flex-wrap gap-2">{lab.groups.map(g => <li key={g.group}><Chip tone={g.passed === g.total ? 'green' : g.passed ? 'amber' : 'red'}>{g.group}: {g.passed}/{g.total}</Chip></li>)}</ul>}
    {lab.cases && <CaseList cases={lab.cases.filter(c => c.visible || c.outcome !== 'PASSED')} />}
    {lab.fixtures?.map(f => (
      <p key={f.fixture} className="flex flex-wrap items-center gap-2">
        <Chip tone={f.outcome === 'MATCH' ? 'green' : f.outcome === 'UNDECIDED' ? 'amber' : 'red'}>{f.outcome === 'MATCH' ? 'Correct' : f.outcome === 'ERROR' ? 'Error' : f.outcome === 'UNDECIDED' ? 'Marked by hand' : 'Not the expected result'}</Chip>
        <span>{f.fixture}{f.reason ? `: ${f.reason}` : ''}</span></p>
    ))}
    {lab.kind === 'DS' && lab.metric && <p className="font-semibold text-secondary">{lab.metric}: {lab.score ?? '–'}{lab.rows != null ? ` on ${lab.rows} hidden rows` : ''}</p>}
    {lab.problems?.map((p, i) => <p key={i} className="rounded-lg bg-amber-50 p-2 text-amber-900">{p}</p>)}
  </div>
);

const FINALIZED: Record<string, string> = {
  STUDENT: 'Submitted by you', EXPIRY: 'Submitted automatically when time ran out',
  STAFF: 'Closed by your instructor', POLICY: 'Submitted under the test rules',
};

const Result: React.FC = () => {
  const { attemptId = '' } = useParams();
  const { data: r, isLoading, error, refetch } = useQuery({ queryKey: ['portal', 'result', attemptId], queryFn: () => portalApi.result(attemptId), staleTime: 15_000 });
  if (isLoading) return <Spinner />;
  if (error || !r) return <ErrorNote onRetry={() => refetch()}>{toPortalError(error).message}</ErrorNote>;

  const receipt = (
    <Card className="p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-sm text-gray-500">Submission receipt</p>
          <p className="font-mono text-xl font-bold text-secondary">{r.receiptId}</p>
          <p className="mt-1 text-sm text-gray-600">{formatWhen(r.submittedAt)} · {FINALIZED[r.finalizedBy ?? ''] ?? 'Submitted'}</p>
        </div>
        <Chip tone={r.status === 'GRADED' ? 'green' : 'amber'}>{GRADING_LABEL[r.status] ?? r.status}</Chip>
      </div>
      {r.voided && <p className="mt-3 text-sm text-red-700">This attempt was set aside by your instructor and does not count.</p>}
    </Card>
  );

  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm text-gray-500"><Link to="/portal" className="underline">Dashboard</Link> / <Link to={`/portal/course/${r.courseId}`} className="underline">Course</Link></p>
        <h1 className="text-2xl font-bold text-secondary">{r.title}</h1>
      </div>
      {receipt}

      {!r.released ? (
        <Card className="p-6">
          <h2 className="font-bold text-secondary">Your answers are in</h2>
          <p className="mt-1 text-sm text-gray-600">
            Results and ranks are shown to everyone at the same time, after the test closes
            {r.releaseAt ? ` (planned for ${formatWhen(r.releaseAt)})` : ''}. Keep the receipt number above; you do not need to do anything else.
          </p>
          <Link to="/portal" className="mt-4 inline-block font-semibold text-primary underline">Back to dashboard</Link>
        </Card>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            <Card className="p-5"><p className="text-sm text-gray-500">Score</p><p className="text-3xl font-bold text-secondary">{r.score}<span className="text-lg text-gray-400"> / {r.maxScore}</span></p></Card>
            <Card className="p-5"><p className="text-sm text-gray-500">Percentage</p><p className="text-3xl font-bold text-secondary">{r.percent}%</p><p className="text-xs text-gray-500">Pass mark {r.passPercent}%</p></Card>
            <Card className="p-5"><p className="text-sm text-gray-500">Result</p>
              <p className={`text-3xl font-bold ${r.passed == null ? 'text-amber-600' : r.passed ? 'text-emerald-600' : 'text-red-600'}`}>{r.passed == null ? 'Pending' : r.passed ? 'Pass' : 'Not yet'}</p>
              {r.passed == null && <p className="text-xs text-gray-500">Some answers are still being marked.</p>}
            </Card>
          </div>

          {r.history && r.history.length > 0 && (
            <Card className="p-5">
              <h2 className="font-bold text-secondary">Score changes</h2>
              <ul className="mt-2 space-y-2 text-sm">
                {r.history.map((h, i) => (
                  <li key={i}><span className="font-semibold">{h.oldScore} → {h.newScore}</span> on {formatWhen(h.at)}{h.reason ? `: ${h.reason}` : ''}</li>
                ))}
              </ul>
            </Card>
          )}

          {r.ranked ? (
            <div className="grid gap-4 md:grid-cols-2">
              <Leaderboard board={r.rank} title="Rank in this test" unit="marks" />
              <Leaderboard board={r.batchRank} title="Rank in your batch" unit="marks" />
            </div>
          ) : !r.practice && <p className="text-sm text-gray-500">This attempt is not the one used for ranking.</p>}

          {r.topics && r.topics.length > 0 && (
            <Card className="p-5">
              <h2 className="font-bold text-secondary">By topic</h2>
              <div className="mt-3 space-y-3">
                {r.topics.map(t => (
                  <div key={t.topic}>
                    <div className="flex justify-between text-sm"><span className="font-medium text-secondary">{t.topic}</span><span className="text-gray-500">{t.awarded} / {t.max} · {t.accuracy}%</span></div>
                    <div className="mt-1 h-1.5 rounded-full bg-gray-100"><div className={`h-1.5 rounded-full ${t.accuracy >= 60 ? 'bg-emerald-500' : 'bg-red-400'}`} style={{ width: `${Math.max(0, Math.min(100, t.accuracy))}%` }} /></div>
                  </div>
                ))}
              </div>
              {r.topics.some(t => t.accuracy < 60) && <p className="mt-3 text-sm text-gray-600">Topics under 60% are listed on your dashboard with practice to try next.</p>}
            </Card>
          )}

          {r.sections?.map((s, si) => (
            <section key={si} aria-label={s.title ?? `Section ${si + 1}`}>
              <div className="mb-2 flex items-baseline justify-between">
                <h2 className="text-lg font-bold text-secondary">{s.title ?? `Section ${si + 1}`}</h2>
                <span className="text-sm text-gray-500">{s.awarded} / {s.max}</span>
              </div>
              <div className="space-y-3">
                {s.questions.map((q, qi) => {
                  const o = OUTCOME[q.outcome];
                  return (
                    <Card key={q.id} className="p-5">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <p className="text-xs text-gray-500">Question {qi + 1} · {TYPE_LABEL[q.type] ?? q.type} · {q.topic}</p>
                        <div className="flex items-center gap-2">
                          <Chip tone={o.tone}><o.Icon size={12} aria-hidden="true" /> {o.label}</Chip>
                          <span className="text-sm font-bold text-secondary">{q.awarded == null ? '–' : q.awarded} / {q.marks}</span>
                        </div>
                      </div>
                      <p className="mt-2 whitespace-pre-wrap text-secondary">{q.body.prompt}</p>
                      {q.body.snippet && <pre className="mt-2 overflow-x-auto rounded-xl bg-gray-900 p-3 text-sm text-gray-100"><code>{q.body.snippet}</code></pre>}
                      {isLab(q.type) ? (
                        <div className="mt-3">
                          <p className="text-xs text-gray-500">The answer that was marked{q.response?.language ? ` (${LANGUAGE_LABEL[q.response.language] ?? q.response.language})` : ''}</p>
                          <pre className="mt-1 max-h-72 overflow-auto rounded-xl bg-gray-900 p-3 font-mono text-xs text-gray-100">{q.response?.text || (q.response?.cells ?? []).join('\n\n# ---\n\n') || '— nothing submitted —'}</pre>
                          {q.lab && <LabReport lab={q.lab} />}
                          {q.reference && Object.entries(q.reference).map(([lang, code]) => (
                            <details key={lang} className="mt-3 rounded-xl bg-emerald-50 p-3 text-sm"><summary className="cursor-pointer font-semibold text-emerald-800">A reference solution ({LANGUAGE_LABEL[lang] ?? lang.toUpperCase()})</summary>
                              <pre className="mt-2 overflow-auto whitespace-pre-wrap font-mono text-xs text-secondary">{code}</pre></details>
                          ))}
                        </div>
                      ) : (
                      <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
                        <div className="rounded-xl bg-gray-50 p-3"><dt className="text-xs text-gray-500">Your answer</dt><dd className="whitespace-pre-wrap font-medium text-secondary">{yourAnswer(q) || '—'}</dd></div>
                        {q.correct && <div className="rounded-xl bg-emerald-50 p-3"><dt className="text-xs text-emerald-700">Correct answer</dt><dd className="whitespace-pre-wrap font-medium text-secondary">{rightAnswer(q) || '—'}</dd></div>}
                      </dl>
                      )}
                      {q.explanation && <p className="mt-3 text-sm text-gray-700"><span className="font-semibold">Why: </span>{q.explanation}</p>}
                      {q.feedback && <p className="mt-2 text-sm text-gray-700"><span className="font-semibold">Instructor: </span>{q.feedback}</p>}
                    </Card>
                  );
                })}
              </div>
            </section>
          ))}
          {!r.solutionsShown && <p className="text-sm text-gray-500">Correct answers are shown once the test has closed for everyone.</p>}
          <p className="text-sm text-gray-500">Think a mark is wrong? Tell your instructor the question number and your receipt number, and they will review it.</p>
        </>
      )}
    </div>
  );
};

export default Result;
