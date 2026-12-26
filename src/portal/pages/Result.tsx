import React, { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Bookmark, MessageSquare } from 'lucide-react';
import { portalApi, toPortalError, ResultQuestion, ReviewRequest } from '../api';
import { Button, Card, Chip, ErrorNote, Spinner, formatDuration, formatWhen, GRADING_LABEL, TYPE_LABEL, LANGUAGE_LABEL } from '../ui';
import { isLab, LabFeedback } from '../api';
import { CaseList } from '../lab/CodeWorkspace';
import Leaderboard from './Leaderboard';
import { AnswerFilter, PartCards, PartSection, QuestionLine, firstLine, totalOf } from '../parts';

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

const REVIEW_STATUS = {
  OPEN: { label: 'Waiting for your instructor', tone: 'amber' as const },
  ACCEPTED: { label: 'Agreed', tone: 'green' as const },
  DECLINED: { label: 'Answered', tone: 'gray' as const },
};

/** A request the student has already made, and the instructor's reply once there is one. */
const ReviewNote: React.FC<{ r: ReviewRequest }> = ({ r }) => (
  <div className="mt-3 rounded-xl border border-gray-200 bg-gray-50 p-3 text-sm">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <p className="text-xs text-gray-500">You asked for a review on {formatWhen(r.createdAt)}</p>
      <Chip tone={REVIEW_STATUS[r.status].tone}>{REVIEW_STATUS[r.status].label}</Chip>
    </div>
    <p className="mt-1 whitespace-pre-wrap text-secondary">{r.message}</p>
    {r.reply && <p className="mt-2 whitespace-pre-wrap text-gray-700"><span className="font-semibold">Instructor: </span>{r.reply}</p>}
  </div>
);

/** Asks for one question, or the whole result, to be looked at again. */
const ReviewAsk: React.FC<{ attemptId: string; questionId: string | null; label: string; onSent: () => void }> = ({ attemptId, questionId, label, onSent }) => {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const fieldId = `review-${questionId ?? 'all'}`;

  const send = async () => {
    setBusy(true);
    setProblem('');
    try {
      await portalApi.askReview(attemptId, questionId, text);
      setOpen(false);
      setText('');
      onSent();
    } catch (err) {
      setProblem(toPortalError(err).message);
    } finally {
      setBusy(false);
    }
  };

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)}
        className="mt-2 inline-flex min-h-9 items-center gap-1.5 rounded-lg text-sm font-semibold text-primary underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
        <MessageSquare size={14} aria-hidden="true" /> {label}
      </button>
    );
  }
  return (
    <div className="mt-3 rounded-xl border border-gray-200 p-3">
      <label htmlFor={fieldId} className="text-sm font-medium text-secondary">What should your instructor look at?</label>
      <textarea id={fieldId} value={text} onChange={e => setText(e.target.value)} rows={3} maxLength={2000}
        className="mt-1 w-full rounded-xl border border-gray-200 p-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary" />
      {problem && <p className="mt-1 text-sm text-red-700" role="alert">{problem}</p>}
      <div className="mt-2 flex justify-end gap-2">
        <Button tone="ghost" onClick={() => setOpen(false)}>Cancel</Button>
        <Button onClick={send} busy={busy} disabled={text.trim().length < 10}>Send request</Button>
      </div>
    </div>
  );
};

const FINALIZED: Record<string, string> = {
  STUDENT: 'Submitted by you', EXPIRY: 'Submitted automatically when time ran out',
  STAFF: 'Closed by your instructor', POLICY: 'Submitted automatically after leaving the test too many times',
};

const Result: React.FC = () => {
  const { attemptId = '' } = useParams();
  const queryClient = useQueryClient();
  const { data: r, isLoading, error, refetch } = useQuery({ queryKey: ['portal', 'result', attemptId], queryFn: () => portalApi.result(attemptId), staleTime: 15_000 });
  const [marked, setMarked] = useState<Record<string, boolean>>({});
  const [filter, setFilter] = useState('ALL');
  const [openParts, setOpenParts] = useState<Record<number, boolean>>({ 0: true });
  const [openQ, setOpenQ] = useState<Record<string, boolean>>({});
  if (isLoading) return <Spinner />;
  if (error || !r) return <ErrorNote onRetry={() => refetch()}>{toPortalError(error).message}</ErrorNote>;

  const reviews = r.reviews ?? [];
  // The paper part by part, numbered straight through.
  let counter = 0;
  const parts = (r.sections ?? []).map((sec, si) => {
    const rows = sec.questions.map(q => ({ q, n: ++counter }));
    return { rows, seconds: sec.seconds, total: totalOf(sec.title ?? `Part ${si + 1}`, rows.map(x => ({ outcome: x.q.outcome, awarded: x.q.awarded ?? 0, marks: x.q.marks })), sec.countBest) };
  });
  const allRows = parts.flatMap(p => p.rows.map(x => x.q));
  const allOpen = parts.length > 0 && parts.every((_, n) => openParts[n]);
  const isBookmarked = (id: string) => marked[id] ?? (r.bookmarks ?? []).includes(id);
  const toggleBookmark = async (id: string) => {
    const on = !isBookmarked(id);
    setMarked(m => ({ ...m, [id]: on }));
    try {
      await portalApi.bookmark(attemptId, id, on);
      queryClient.invalidateQueries({ queryKey: ['portal', 'review'] });
    } catch {
      setMarked(m => ({ ...m, [id]: !on }));
    }
  };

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

          {parts.length > 1 && <PartCards parts={parts.map(p => p.total)} onPick={pi => { setOpenParts(o => ({ ...o, [pi]: true })); window.setTimeout(() => document.getElementById(`res-part-${pi}`)?.scrollIntoView({ behavior: 'smooth' }), 60); }} />}

          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-lg font-bold text-secondary">Your answers</h2>
              <button type="button" className="text-sm font-semibold text-primary underline" onClick={() => setOpenParts(Object.fromEntries(parts.map((_, n) => [n, !allOpen])))}>{allOpen ? 'Close every part' : 'Open every part'}</button>
            </div>
            <AnswerFilter value={filter} onChange={setFilter} options={[
              { id: 'ALL', label: 'All', count: allRows.length },
              { id: 'WRONG', label: 'Wrong', count: allRows.filter(q => q.outcome === 'WRONG' || q.outcome === 'PARTIAL').length },
              { id: 'SKIPPED', label: 'Not answered', count: allRows.filter(q => q.outcome === 'SKIPPED').length },
              { id: 'CORRECT', label: 'Correct', count: allRows.filter(q => q.outcome === 'CORRECT').length },
              { id: 'PENDING', label: 'Being marked', count: allRows.filter(q => q.outcome === 'PENDING').length },
            ]} />
            <p className="text-xs text-gray-500">Press a question to see it in full, with your answer{r.solutionsShown ? ', the correct answer and why' : ''}.</p>
            {parts.map((p, pi) => {
              const shown = p.rows.filter(x => filter === 'ALL' || x.q.outcome === filter || (filter === 'WRONG' && x.q.outcome === 'PARTIAL'));
              if (filter !== 'ALL' && shown.length === 0) return null;
              return (
                <PartSection key={pi} id={`res-part-${pi}`} total={p.total} open={filter !== 'ALL' || !!openParts[pi]} onToggle={() => setOpenParts(o => ({ ...o, [pi]: !o[pi] }))}
                  note={p.seconds ? `${formatDuration(p.seconds)} spent` : undefined}>
                  {shown.map(({ q, n }) => (
                    <QuestionLine key={q.id} n={n} outcome={q.outcome} text={firstLine(q.body.prompt, isLab(q.type) ? q.title : null)} kind={TYPE_LABEL[q.type] ?? q.type}
                      marks={`${q.awarded == null ? '–' : q.awarded} / ${q.marks}`}
                      answer={isLab(q.type) || q.outcome === 'SKIPPED' || !yourAnswer(q) ? undefined : <>you answered <strong>{yourAnswer(q).length > 46 ? `${yourAnswer(q).slice(0, 44)}…` : yourAnswer(q)}</strong></>}
                      badge={isBookmarked(q.id) ? <Bookmark size={14} className="shrink-0 text-sky-600" aria-label="In your review list" /> : undefined}
                      open={!!openQ[q.id]} onToggle={() => setOpenQ(o => ({ ...o, [q.id]: !o[q.id] }))}>
                      <p className="whitespace-pre-wrap text-sm text-secondary">{q.body.prompt}</p>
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
                      {reviews.filter(x => x.questionId === q.id).map(x => <ReviewNote key={x.id} r={x} />)}
                      <div className="flex flex-wrap items-center gap-x-5">
                        <button type="button" onClick={() => toggleBookmark(q.id)} aria-pressed={isBookmarked(q.id)}
                          className={`mt-2 inline-flex min-h-9 items-center gap-1.5 rounded-lg text-sm font-semibold underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${isBookmarked(q.id) ? 'text-sky-700' : 'text-gray-600'}`}>
                          <Bookmark size={14} aria-hidden="true" /> {isBookmarked(q.id) ? 'In your review list' : 'Add to review list'}
                        </button>
                        {!reviews.some(x => x.questionId === q.id && x.status === 'OPEN') && q.outcome !== 'PENDING' && (
                          <ReviewAsk attemptId={attemptId} questionId={q.id} label="Ask for this mark to be reviewed" onSent={() => refetch()} />
                        )}
                      </div>
                    </QuestionLine>
                  ))}
                </PartSection>
              );
            })}
          </div>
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

          {!r.solutionsShown && <p className="text-sm text-gray-500">Correct answers are shown once the test has closed for everyone.</p>}
          <Card className="p-5">
            <h2 className="font-bold text-secondary">Something else about this result?</h2>
            <p className="mt-1 text-sm text-gray-600">
              Use &ldquo;Ask for this mark to be reviewed&rdquo; under a question if a mark looks wrong. For anything about the result as a whole, such as a warning during the test, write here.
              Your instructor replies on this page, and any change to your marks is listed under &ldquo;Score changes&rdquo;.
            </p>
            {reviews.filter(x => !x.questionId).map(x => <ReviewNote key={x.id} r={x} />)}
            {!reviews.some(x => !x.questionId && x.status === 'OPEN') && (
              <ReviewAsk attemptId={attemptId} questionId={null} label="Ask about the whole result" onSent={() => refetch()} />
            )}
          </Card>
        </>
      )}
    </div>
  );
};

export default Result;
