import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { AnswerKey, toPortalError } from '../../../portal/api';
import { AttemptReview as Review, ReviewQuestion, staffApi } from '../../../portal/staffApi';
import { Button, Card, Chip, ErrorNote, Spinner, TYPE_LABEL, formatWhen, GRADING_LABEL } from '../../../portal/ui';
import { useToast } from '../../../lib/toast';
import { LabReport } from '../../../portal/pages/Result';
import { AnswerFilter, Outcome, PartCards, PartSection, QuestionLine, firstLine, totalOf } from '../../../portal/parts';

const field = 'rounded-xl border border-gray-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary';

const optionText = (q: ReviewQuestion, ids?: string[] | null) => (ids ?? []).map(id => q.body.options?.find(o => o.id === id)?.text ?? id).join(', ');
const answerOf = (q: ReviewQuestion) => q.response?.selected?.length ? optionText(q, q.response.selected) : q.response?.value ?? q.response?.text ?? '';
const keyOf = (q: ReviewQuestion) => {
  const k = q.key;
  if (!k) return '';
  if (k.correct?.length) return optionText(q, k.correct);
  if (k.value != null) return `${k.value}${k.tolerance ? ` (±${k.tolerance})` : ''}`;
  return (k.accepted ?? []).join('  or  ');
};

const PHOTO_LABEL: Record<string, string> = {
  PHONE: 'Phone seen', PEOPLE: 'Another person seen', NO_FACE: 'Nobody at the seat', LOOKING_AWAY: 'Looking to the side', START: 'At the start', ROUTINE: 'Routine photo',
};

const EVENT_LABEL: Record<string, string> = {
  VISIBILITY_HIDDEN: 'Left the page (another tab, or minimised)', WINDOW_LEFT: 'Switched to another window or app', FULLSCREEN_EXIT: 'Left fullscreen', WINDOW_BLUR: 'Window lost focus for a moment (not counted)',
  CLIPBOARD_BLOCKED: 'Copy or paste blocked', CONFLICTING_SESSION: 'Continued on another tab or device',
  RECONNECT: 'Came back after a break', OFFLINE: 'Connection lost', AUTO_SUBMITTED: 'Test submitted automatically',
  CAMERA_PHONE: 'Camera: a phone was seen', CAMERA_PEOPLE: 'Camera: another person was seen', CAMERA_NO_FACE: 'Camera: nobody at the seat',
  CAMERA_OFF: 'Camera switched off or covered', CAMERA_LOOKING_AWAY: 'Camera: looking to the side for a while (not counted)',
  CAMERA_ON: 'Camera on', CAMERA_NONE: 'No camera on this computer, or not allowed', CAMERA_NO_AI: 'Camera on, but this computer could not run the checking (photos only)',
};

const outcomeOf = (q: ReviewQuestion): Outcome => {
  if (q.grading === 'NEEDS_REVIEW' || q.grading === 'QUEUED') return 'PENDING';
  const r = q.response;
  if (!r || !(r.selected?.length || r.value || r.text || r.cells?.length)) return 'SKIPPED';
  const got = q.awarded ?? 0;
  return got >= q.marks ? 'CORRECT' : got > 0 ? 'PARTIAL' : 'WRONG';
};
const lab = (q: ReviewQuestion) => q.type === 'CODING' || q.type === 'SQL' || q.type === 'DATA_SCIENCE';
const short = (text: string) => (text.length > 46 ? `${text.slice(0, 44)}…` : text);

/** One question's marking row. A marker gives marks and a comment; a wrong key can be corrected for everyone. */
const MarkRow: React.FC<{ q: ReviewQuestion; attemptId: string; testId: string; canGrade: boolean; onDone: () => void }> = ({ q, attemptId, testId, canGrade, onDone }) => {
  const toast = useToast();
  const [marks, setMarks] = useState(q.awarded != null && q.grading !== 'NEEDS_REVIEW' ? String(q.awarded) : '');
  const [feedback, setFeedback] = useState(q.feedback ?? '');
  const [busy, setBusy] = useState(false);
  const [fixing, setFixing] = useState(false);
  const [changing, setChanging] = useState(q.grading === 'NEEDS_REVIEW');
  const [newCorrect, setNewCorrect] = useState<string[]>(q.key?.correct ?? []);
  const [newValue, setNewValue] = useState(q.key?.value != null ? String(q.key.value) : '');
  const [newAccepted, setNewAccepted] = useState((q.key?.accepted ?? []).join('\n'));
  const [reason, setReason] = useState('');
  const pending = q.grading === 'NEEDS_REVIEW';
  const choice = q.type === 'SINGLE_CHOICE' || q.type === 'MULTIPLE_CHOICE';
  const auto = choice || q.type === 'NUMERIC' || q.type === 'SHORT_ANSWER' || q.type === 'OUTPUT_PREDICTION';
  const unavailable = q.lab?.kind === 'UNAVAILABLE';

  const save = async () => {
    setBusy(true);
    try {
      await staffApi.mark(attemptId, q.id, Number(marks), feedback, pending ? undefined : 'Mark changed on review');
      toast.success('Marks saved.');
      onDone();
    } catch (err) { toast.error(toPortalError(err).message); } finally { setBusy(false); }
  };

  const regrade = async () => {
    setBusy(true);
    try {
      const key: AnswerKey = { ...(q.key ?? {}), correct: choice ? newCorrect : null, value: q.type === 'NUMERIC' ? Number(newValue) : null,
        accepted: q.type === 'SHORT_ANSWER' || q.type === 'OUTPUT_PREDICTION' ? (q.type === 'OUTPUT_PREDICTION' ? [newAccepted] : newAccepted.split('\n').filter(Boolean)) : null };
      const r = await staffApi.regrade(testId, q.id, key, reason);
      toast.success(`Key corrected. ${r.scoresChanged} score${r.scoresChanged === 1 ? '' : 's'} changed.`);
      setFixing(false);
      onDone();
    } catch (err) { toast.error(toPortalError(err).message); } finally { setBusy(false); }
  };

  return (
    <div>
      <p className="whitespace-pre-wrap text-sm text-secondary">{q.body.prompt}</p>
      {q.body.snippet && <pre className="mt-2 overflow-x-auto rounded-xl bg-gray-900 p-3 text-sm text-gray-100"><code>{q.body.snippet}</code></pre>}
      {(q.type === 'CODING' || q.type === 'SQL' || q.type === 'DATA_SCIENCE') && (
        <div className="mt-3">
          <p className="text-xs text-gray-500">The answer that was marked{q.response?.language ? ` (${q.response.language})` : ''}</p>
          <pre className="mt-1 max-h-72 overflow-auto rounded-xl bg-gray-900 p-3 font-mono text-xs text-gray-100">{q.response?.text || (q.response?.cells ?? []).join('\n\n# ---\n\n') || '— nothing submitted —'}</pre>
          {q.lab && <LabReport lab={q.lab} />}
        </div>
      )}
      <dl className={`mt-3 grid gap-2 text-sm sm:grid-cols-2 ${q.type === 'CODING' || q.type === 'SQL' || q.type === 'DATA_SCIENCE' ? 'hidden' : ''}`}>
        <div className="rounded-xl bg-gray-50 p-3"><dt className="text-xs text-gray-500">Student&apos;s answer</dt><dd className="whitespace-pre-wrap font-medium">{answerOf(q) || '— not answered —'}</dd></div>
        <div className="rounded-xl bg-emerald-50 p-3"><dt className="text-xs text-emerald-700">{auto ? 'Answer key' : 'Marking guide'}</dt>
          <dd className="whitespace-pre-wrap font-medium">{auto ? (keyOf(q) || '—') : (q.key?.rubric || q.key?.explanation || '—')}</dd></div>
      </dl>
      {canGrade && !changing && (
        <button type="button" onClick={() => setChanging(true)} className="mt-3 text-sm font-semibold text-primary underline">Change the marks or add a comment</button>
      )}
      {canGrade && changing && (
        <div className="mt-4 flex flex-wrap items-end gap-3 border-t border-gray-100 pt-4">
          <label className="text-sm"><span className="mb-1 block text-gray-500">Marks (max {q.marks})</span>
            <input type="number" step="0.5" min={-q.negative} max={q.marks} value={marks} onChange={e => setMarks(e.target.value)} className={`${field} w-28`} /></label>
          <label className="flex-1 min-w-52 text-sm"><span className="mb-1 block text-gray-500">Comment for the student</span>
            <input value={feedback} onChange={e => setFeedback(e.target.value)} className={`${field} w-full`} /></label>
          <Button busy={busy} disabled={marks === '' || isNaN(Number(marks))} onClick={save}>{pending ? 'Save marks' : 'Change marks'}</Button>
          {auto && <Button tone="ghost" onClick={() => setFixing(f => !f)}>The key is wrong</Button>}
          {unavailable && <Button tone="ghost" onClick={async () => { try { const r = await staffApi.regradeLabs(attemptId); toast.success(r.requeued ? 'Sent to be graded again.' : 'Nothing to send.'); onDone(); } catch (err) { toast.error(toPortalError(err).message); } }}>Grade automatically again</Button>}
        </div>
      )}
      {fixing && (
        <div className="mt-4 space-y-3 rounded-xl border border-amber-200 bg-amber-50 p-4">
          <p className="text-sm font-semibold text-secondary">Correct the key for everyone who sat this test</p>
          <p className="text-xs text-gray-600">Every attempt is re-marked. Each changed score is recorded with your reason and shown to the student.</p>
          {choice && <div className="space-y-1">{q.body.options?.map(o => (
            <label key={o.id} className="flex items-center gap-2 text-sm">
              <input type={q.type === 'SINGLE_CHOICE' ? 'radio' : 'checkbox'} name={`fix-${q.id}`} checked={newCorrect.includes(o.id)} className="accent-[#FF6A00]"
                onChange={() => setNewCorrect(q.type === 'SINGLE_CHOICE' ? [o.id] : newCorrect.includes(o.id) ? newCorrect.filter(c => c !== o.id) : [...newCorrect, o.id])} />
              {o.text}</label>))}</div>}
          {q.type === 'NUMERIC' && <input type="number" step="any" value={newValue} onChange={e => setNewValue(e.target.value)} className={field} aria-label="Correct number" />}
          {(q.type === 'SHORT_ANSWER' || q.type === 'OUTPUT_PREDICTION') && <textarea rows={3} value={newAccepted} onChange={e => setNewAccepted(e.target.value)} className={`${field} w-full font-mono`} aria-label="Accepted answers" />}
          <input value={reason} onChange={e => setReason(e.target.value)} placeholder="Reason (required, shown to students)" className={`${field} w-full`} />
          <Button busy={busy} disabled={!reason.trim()} onClick={regrade}>Correct the key and re-mark</Button>
        </div>
      )}
    </div>
  );
};

const AttemptReview: React.FC<{ attemptId: string; canGrade: boolean; canManage: boolean; onBack: () => void }> = ({ attemptId, canGrade, canManage, onBack }) => {
  const toast = useToast();
  const [r, setR] = useState<Review | null>(null);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    try { setR(await staffApi.attempt(attemptId)); setError(''); } catch (err) { setError(toPortalError(err).message); }
  }, [attemptId]);
  useEffect(() => { load(); }, [load]);

  const act = async (label: string, run: (reason: string) => Promise<unknown>) => {
    const reason = window.prompt(`${label}\n\nReason (kept in the audit trail):`);
    if (!reason?.trim()) return;
    try { await run(reason.trim()); toast.success('Done.'); load(); } catch (err) { toast.error(toPortalError(err).message); }
  };

  const [tab, setTab] = useState<'answers' | 'happened'>('answers');
  const [filter, setFilter] = useState('ALL');
  const [openParts, setOpenParts] = useState<Record<number, boolean>>({ 0: true });
  const [openQ, setOpenQ] = useState<Record<string, boolean>>({});
  // The paper part by part, in the order this student saw it. An older server sends no parts: then it is one part.
  const parts = useMemo(() => {
    if (!r) return [];
    const byId = new Map(r.questions.map(q => [q.id, q]));
    const groups = r.parts?.length ? r.parts : [{ title: 'Questions', countBest: null, questionIds: r.questions.map(q => q.id) }];
    let n = 0;
    return groups.map((g, gi) => {
      const rows = g.questionIds.map(id => byId.get(id)).filter((q): q is ReviewQuestion => !!q).map(q => ({ q, n: ++n, outcome: outcomeOf(q) }));
      return { rows, total: totalOf(g.title || `Part ${gi + 1}`, rows.map(x => ({ outcome: x.outcome, awarded: x.q.awarded ?? 0, marks: x.q.marks })), g.countBest) };
    });
  }, [r]);
  // What is waiting to be marked is opened for the marker, once, when the attempt arrives.
  useEffect(() => {
    const waiting = parts.flatMap((p, pi) => p.rows.filter(x => x.outcome === 'PENDING').map(x => ({ pi, id: x.q.id })));
    if (waiting.length === 0) return;
    setOpenParts(o => ({ ...o, ...Object.fromEntries(waiting.map(w => [w.pi, true])) }));
    setOpenQ(o => ({ ...o, ...Object.fromEntries(waiting.map(w => [w.id, true])) }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [r?.attemptId]);

  if (error) return <ErrorNote onRetry={load}>{error}</ErrorNote>;
  if (!r) return <Spinner />;
  const running = r.status === 'IN_PROGRESS';
  const all = parts.flatMap(p => p.rows);
  const allOpen = parts.every((_, i) => openParts[i]);

  return (
    <div className="space-y-4">
      <button onClick={onBack} className="inline-flex items-center gap-1 text-sm font-semibold text-primary"><ArrowLeft size={16} /> Back</button>
      <Card className="p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-lg font-bold text-secondary">{r.student}</h3>
            <p className="text-sm text-gray-500">{r.test} · started {formatWhen(r.startedAt)}{r.submittedAt ? ` · submitted ${formatWhen(r.submittedAt)}` : ''}{r.receiptId ? ` · ${r.receiptId}` : ''}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Chip tone={r.status === 'GRADED' ? 'green' : 'amber'}>{running ? 'In progress' : GRADING_LABEL[r.status] ?? r.status}</Chip>
            {r.finalizedBy === 'POLICY' && <Chip tone="red">Auto-submitted</Chip>}
            {r.flagged && r.finalizedBy !== 'POLICY' && <Chip tone="red">Flagged for review</Chip>}
            {r.voided && <Chip tone="gray">Set aside</Chip>}
            {r.score != null && !running && <span className="text-lg font-bold">{r.score} / {r.maxScore} ({r.percent}%)</span>}
          </div>
        </div>
        {r.finalizedBy === 'POLICY' && (
          <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-900" role="status">
            <p className="font-semibold">This test was submitted automatically because the student left it {r.strikes} times.</p>
            <p className="mt-1">It ended at {formatWhen(r.submittedAt)}. The answers saved up to then were marked as usual; nothing was removed. Each time the student left is listed below with its time.
              {!r.voided && ' If it was a genuine accident, such as a power cut, "Set aside and allow a retake" lets the student sit the test again.'}</p>
          </div>
        )}
        {canManage && (
          <div className="mt-4 flex flex-wrap gap-2 border-t border-gray-100 pt-4">
            {running && <Button tone="ghost" onClick={() => { const m = window.prompt('Extra minutes for this student:', '10'); const n = Number(m); if (!n || n <= 0) return; act(`Give ${n} extra minutes`, reason => staffApi.extend(attemptId, Math.round(n * 60), reason)); }}>Give extra time</Button>}
            {running && <Button tone="ghost" onClick={() => act('Let the student carry on from another device without a warning', reason => staffApi.recover(attemptId, reason))}>Recover attempt</Button>}
            {!r.voided && <Button tone="ghost" onClick={() => act('Set this attempt aside so the student can sit the test again', reason => staffApi.voidAttempt(attemptId, reason))}>Set aside and allow a retake</Button>}
          </div>
        )}
      </Card>

      {!running && <PartCards parts={parts.map(p => p.total)} onPick={i => { setTab('answers'); setOpenParts(o => ({ ...o, [i]: true })); window.setTimeout(() => document.getElementById(`ar-part-${i}`)?.scrollIntoView({ behavior: 'smooth' }), 60); }} />}

      <div role="tablist" aria-label="What to look at" className="flex gap-1 border-b border-gray-200">
        {([['answers', `Answers (${r.questions.length})`], ['happened', `What happened (${r.strikes} warning${r.strikes === 1 ? '' : 's'}${(r.photos ?? []).length ? `, ${(r.photos ?? []).length} photos` : ''})`]] as const).map(([id, label]) => (
          <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)}
            className={`-mb-px border-b-2 px-4 py-2 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${tab === id ? 'border-primary text-primary' : 'border-transparent text-gray-600 hover:text-secondary'}`}>{label}</button>
        ))}
      </div>

      {tab === 'happened' && (
        <div className="space-y-4">
          {r.events.length === 0 && !r.camera && <Card className="p-5 text-sm text-gray-600">Nothing was recorded: the student stayed on the test throughout.</Card>}
      {r.camera && (
        <Card className="p-5">
          <h4 className="font-bold text-secondary">Camera photos</h4>
          {(r.photos ?? []).length === 0
            ? <p className="text-sm text-gray-600">{r.events.some(e => e.type.includes('CAMERA_NONE')) ? 'This student had no camera, or did not allow it. Nothing was photographed.' : 'No photo has arrived yet.'}</p>
            : (
              <>
                <p className="text-xs text-gray-500">A red frame is a moment that counted as a warning: look at the picture before you decide anything. The others are routine photos. Photos are deleted after 30 days.</p>
                <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                  {(r.photos ?? []).map(p => (
                    <a key={p.id} href={staffApi.cameraPhotoUrl(p.id)} target="_blank" rel="noopener noreferrer"
                      className={`block overflow-hidden rounded-xl border-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${p.counted ? 'border-red-500' : p.kind === 'LOOKING_AWAY' ? 'border-amber-400' : 'border-gray-200'}`}>
                      <img src={staffApi.cameraPhotoUrl(p.id)} alt={`${PHOTO_LABEL[p.kind] ?? p.kind}, ${new Date(p.at).toLocaleTimeString()}`} loading="lazy" className="aspect-[4/3] w-full bg-gray-100 object-cover" />
                      <span className={`block px-2 py-1 text-xs ${p.counted ? 'bg-red-50 font-semibold text-red-800' : 'text-gray-600'}`}>
                        {PHOTO_LABEL[p.kind] ?? p.kind} · {new Date(p.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                      </span>
                    </a>
                  ))}
                </div>
              </>
            )}
        </Card>
      )}

      {r.events.length > 0 && (
        <Card className="p-5">
          <h4 className="font-bold text-secondary">What happened during the attempt</h4>
          <p className="text-xs text-gray-500">Warnings: {r.strikes}. A window that lost focus for a moment, looking to the side and connection drops are listed but never counted.</p>
          <ul className="mt-2 space-y-1 text-sm">
            {r.events.map((e, i) => (
              <li key={i} className="flex flex-wrap gap-x-2">
                <span className="text-gray-500 tabular-nums">{new Date(e.at).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', second: '2-digit' })}</span>
                <span className={e.category === 'INTEGRITY' ? 'font-semibold text-red-700' : 'text-gray-700'}>{e.type.split('+').map(t => EVENT_LABEL[t] ?? t).join(' + ')}</span>
                {e.durationMs ? <span className="text-gray-500">for {Math.round(e.durationMs / 1000)}s</span> : null}
                {e.merged > 1 && <span className="text-gray-400">({e.merged} browser events, one incident)</span>}
              </li>
            ))}
          </ul>
        </Card>
      )}

      {r.history.length > 0 && (
        <Card className="p-5">
          <h4 className="font-bold text-secondary">Score history</h4>
          <ul className="mt-2 space-y-1 text-sm">
            {r.history.map((h, i) => <li key={i}>{formatWhen(h.at)}: {h.oldScore ?? '–'} → {h.newScore ?? '–'}{h.by ? ` by ${h.by}` : ''}{h.reason ? `. ${h.reason}` : ''}</li>)}
          </ul>
        </Card>
      )}

        </div>
      )}

      {tab === 'answers' && (running ? <ErrorNote>The student is still sitting this test. Answers appear here after it is submitted.</ErrorNote> : (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <AnswerFilter value={filter} onChange={setFilter} options={[
              { id: 'ALL', label: 'All', count: r.questions.length },
              { id: 'PENDING', label: 'To mark', count: all.filter(x => x.outcome === 'PENDING').length },
              { id: 'WRONG', label: 'Wrong', count: all.filter(x => x.outcome === 'WRONG' || x.outcome === 'PARTIAL').length },
              { id: 'SKIPPED', label: 'Not answered', count: all.filter(x => x.outcome === 'SKIPPED').length },
              { id: 'CORRECT', label: 'Correct', count: all.filter(x => x.outcome === 'CORRECT').length },
            ]} />
            <button type="button" className="text-sm font-semibold text-primary underline" onClick={() => setOpenParts(Object.fromEntries(parts.map((_, i) => [i, !allOpen])))}>{allOpen ? 'Close every part' : 'Open every part'}</button>
          </div>
          {parts.map((p, pi) => {
            const shown = p.rows.filter(x => filter === 'ALL' || x.outcome === filter || (filter === 'WRONG' && x.outcome === 'PARTIAL'));
            if (filter !== 'ALL' && shown.length === 0) return null;
            return (
              <PartSection key={pi} id={`ar-part-${pi}`} total={p.total} open={filter !== 'ALL' || !!openParts[pi]} onToggle={() => setOpenParts(o => ({ ...o, [pi]: !o[pi] }))}>
                {shown.map(x => (
                  <QuestionLine key={`${x.q.id}-${x.q.awarded}-${x.q.grading}`} n={x.n} outcome={x.outcome} text={firstLine(x.q.body.prompt, lab(x.q) ? x.q.title : null)}
                    kind={TYPE_LABEL[x.q.type]} marks={`${x.q.awarded == null || x.outcome === 'PENDING' ? '–' : x.q.awarded} / ${x.q.marks}`}
                    answer={lab(x.q) || x.outcome === 'SKIPPED' ? undefined
                      : x.outcome === 'CORRECT' ? <>answered <strong>{short(answerOf(x.q))}</strong></>
                      : <>answered <strong>{short(answerOf(x.q))}</strong>{keyOf(x.q) ? <>, correct is <strong>{short(keyOf(x.q))}</strong></> : null}</>}
                    badge={x.q.grading === 'REVIEWED' ? <Chip tone="blue">Marked by hand</Chip> : x.outcome === 'PENDING' ? <Chip tone="amber">Needs marking</Chip> : undefined}
                    open={!!openQ[x.q.id]} onToggle={() => setOpenQ(o => ({ ...o, [x.q.id]: !o[x.q.id] }))}>
                    <MarkRow q={x.q} attemptId={attemptId} testId={r.testId} canGrade={canGrade} onDone={load} />
                  </QuestionLine>
                ))}
              </PartSection>
            );
          })}
        </div>
      ))}
    </div>
  );
};

export default AttemptReview;
