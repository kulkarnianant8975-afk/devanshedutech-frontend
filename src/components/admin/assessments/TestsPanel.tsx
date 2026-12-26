import React, { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, Eye, FileUp, ListChecks, Plus, Trash2 } from 'lucide-react';
import { Board, toPortalError } from '../../../portal/api';
import {
  AttemptRow, BankQuestion, ConfigSection, ContentPack, RunnerStatus, StaffCourse, StaffSeries, StaffTest, TestInput, emptyConfig, fromLocalInput, staffApi, toLocalInput,
} from '../../../portal/staffApi';
import { Button, Card, Chip, Empty, ErrorNote, Spinner, KIND_LABEL, TYPE_LABEL, formatDuration, formatWhen } from '../../../portal/ui';
import { useToast } from '../../../lib/toast';
import AttemptReview from './AttemptReview';
import TestInsights from './TestInsights';
import SimpleTest from './SimpleTest';
import ImportTest from './ImportTest';
import AnswerKey from './AnswerKey';

const field = 'w-full rounded-xl border border-gray-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary';
const KINDS = ['DAILY_PRACTICE', 'TOPIC_QUIZ', 'SECTIONAL', 'MOCK', 'FINAL', 'CODING_CHALLENGE', 'SQL_LAB', 'DATA_SCIENCE_PROJECT'];

const statusChip = (t: StaffTest) => {
  if (t.status === 'DRAFT') return <Chip tone="amber">Draft</Chip>;
  if (t.resultsReleasedAt) return <Chip tone="green">Results released</Chip>;
  if (t.closed) return <Chip tone="gray">Closed</Chip>;
  if (t.opensAt && new Date(t.opensAt).getTime() > Date.now()) return <Chip tone="blue">Scheduled</Chip>;
  return <Chip tone="orange">Open</Chip>;
};

// ---------------------------------------------------------------- the builder

const TestEditor: React.FC<{ course: StaffCourse; series: StaffSeries; test: StaffTest | null; onClose: () => void }> = ({ course, series, test, onClose }) => {
  const toast = useToast();
  const [form, setForm] = useState<TestInput>(() => test
    ? { seriesId: test.seriesId, title: test.title, kind: test.kind, policy: test.policy, opensAt: test.opensAt, closesAt: test.closesAt, durationSeconds: test.durationSeconds,
        maxAttempts: test.maxAttempts, releaseAt: test.releaseAt, weight: test.weight, required: test.required, freeAccess: test.freeAccess,
        config: { ...emptyConfig(), ...test.config, sections: test.config.sections?.length ? test.config.sections : emptyConfig().sections } }
    : { seriesId: series.id, title: '', kind: 'TOPIC_QUIZ', policy: 'STANDARD', opensAt: null, closesAt: null, durationSeconds: 1800, maxAttempts: 1,
        releaseAt: null, weight: 1, required: true, freeAccess: false, config: emptyConfig() });
  const [saved, setSaved] = useState<StaffTest | null>(test);
  const [bank, setBank] = useState<BankQuestion[]>([]);
  const [picking, setPicking] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<Awaited<ReturnType<typeof staffApi.preview>> | null>(null);

  useEffect(() => { staffApi.questions(course.id).then(setBank).catch(() => setBank([])); }, [course.id]);

  const locked = !!saved?.locked;
  const cfg = form.config;
  const setCfg = (patch: Partial<typeof cfg>) => setForm(f => ({ ...f, config: { ...f.config, ...patch } }));
  const setSection = (i: number, patch: Partial<ConfigSection>) => setCfg({ sections: cfg.sections.map((s, n) => n === i ? { ...s, ...patch } : s) });
  const used = new Set(cfg.sections.flatMap(s => s.items.map(x => x.questionId)));
  const byId = new Map(bank.map(q => [q.id, q]));
  const total = cfg.sections.reduce((n, s) => n + s.items.reduce((m, x) => m + (Number(x.marks) || 0), 0), 0);

  const save = async (): Promise<StaffTest | null> => {
    setBusy(true);
    try {
      const t = await staffApi.saveTest(saved?.id ?? null, form);
      setSaved(t);
      toast.success('Saved.');
      return t;
    } catch (err) { toast.error(toPortalError(err).message); return null; } finally { setBusy(false); }
  };

  const publish = async () => {
    const t = await save();
    if (!t) return;
    if (t.problems?.length) return toast.error('Fix the points listed before publishing.');
    try { await staffApi.testAction(t.id, 'publish'); toast.success('Published. Students can see it now.'); onClose(); }
    catch (err) { toast.error(toPortalError(err).message); }
  };

  return (
    <div className="space-y-4">
      <button onClick={onClose} className="inline-flex items-center gap-1 text-sm font-semibold text-primary"><ArrowLeft size={16} /> Back to {series.title}</button>
      {locked && <ErrorNote>Students have already started this test, so its questions, marks, time limit and policy are fixed. You can still change the dates.</ErrorNote>}

      <Card className="p-6 space-y-4">
        <h3 className="text-lg font-bold text-secondary">{saved ? 'Edit test' : 'New test'}</h3>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <label className="text-sm sm:col-span-2"><span className="mb-1 block text-gray-500">Name</span><input className={field} value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} /></label>
          <label className="text-sm"><span className="mb-1 block text-gray-500">Kind</span>
            <select className={field} value={form.kind} onChange={e => setForm({ ...form, kind: e.target.value })}>{KINDS.map(k => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}</select></label>
          <label className="text-sm"><span className="mb-1 block text-gray-500">Policy</span>
            <select className={field} disabled={locked} value={form.policy} onChange={e => setForm({ ...form, policy: e.target.value as TestInput['policy'], required: e.target.value !== 'PRACTICE' })}>
              <option value="PRACTICE">Practice: unranked, results at once</option>
              <option value="STANDARD">Standard exam: leaving the page is recorded</option>
              <option value="STRICT">Strict exam: fullscreen, no copy or paste</option>
            </select></label>
          <label className="text-sm"><span className="mb-1 block text-gray-500">Opens (your local time)</span><input type="datetime-local" className={field} value={toLocalInput(form.opensAt)} onChange={e => setForm({ ...form, opensAt: fromLocalInput(e.target.value) })} /></label>
          <label className="text-sm"><span className="mb-1 block text-gray-500">Closes for everyone</span><input type="datetime-local" className={field} value={toLocalInput(form.closesAt)} onChange={e => setForm({ ...form, closesAt: fromLocalInput(e.target.value) })} /></label>
          <label className="text-sm"><span className="mb-1 block text-gray-500">Time limit (minutes)</span><input type="number" min={1} disabled={locked} className={field} value={Math.round(form.durationSeconds / 60)} onChange={e => setForm({ ...form, durationSeconds: Math.max(1, Number(e.target.value)) * 60 })} /></label>
          <label className="text-sm"><span className="mb-1 block text-gray-500">Attempts allowed</span><input type="number" min={1} className={field} value={form.maxAttempts} onChange={e => setForm({ ...form, maxAttempts: Math.max(1, Number(e.target.value)) })} /></label>
          <label className="text-sm"><span className="mb-1 block text-gray-500">Release results on (optional)</span><input type="datetime-local" className={field} value={toLocalInput(form.releaseAt)} onChange={e => setForm({ ...form, releaseAt: fromLocalInput(e.target.value) })} /></label>
          <label className="text-sm"><span className="mb-1 block text-gray-500">Pass mark %</span><input type="number" min={0} max={100} disabled={locked} className={field} value={cfg.passPercent} onChange={e => setCfg({ passPercent: Number(e.target.value) })} /></label>
          <label className="text-sm"><span className="mb-1 block text-gray-500">Weight in the series</span><input type="number" min={0.5} step={0.5} className={field} value={form.weight} onChange={e => setForm({ ...form, weight: Number(e.target.value) })} /></label>
          <label className="text-sm"><span className="mb-1 block text-gray-500">Ranked attempt</span>
            <select className={field} disabled={locked} value={cfg.rankingPolicy} onChange={e => setCfg({ rankingPolicy: e.target.value as 'FIRST' | 'BEST' })}><option value="FIRST">First attempt</option><option value="BEST">Best attempt</option></select></label>
        </div>
        <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
          <label className="flex items-center gap-2"><input type="checkbox" checked={form.required} onChange={e => setForm({ ...form, required: e.target.checked })} className="accent-[#FF6A00]" /> Counts in the series rank (a miss is 0)</label>
          <label className="flex items-center gap-2"><input type="checkbox" checked={form.freeAccess} onChange={e => setForm({ ...form, freeAccess: e.target.checked })} className="accent-[#FF6A00]" /> Open to free-access students</label>
          <label className="flex items-center gap-2"><input type="checkbox" disabled={locked} checked={cfg.shuffleQuestions} onChange={e => setCfg({ shuffleQuestions: e.target.checked })} className="accent-[#FF6A00]" /> Shuffle questions</label>
          <label className="flex items-center gap-2"><input type="checkbox" disabled={locked} checked={cfg.shuffleOptions} onChange={e => setCfg({ shuffleOptions: e.target.checked })} className="accent-[#FF6A00]" /> Shuffle options</label>
          <label className="flex items-center gap-2" title="Each student's own camera is checked on their computer. A phone, a second person or an empty seat gives a warning with a photo and counts like leaving the test. Not used for practice."><input type="checkbox" disabled={locked || form.policy === 'PRACTICE'} checked={!!cfg.camera} onChange={e => setCfg({ camera: e.target.checked })} className="accent-[#FF6A00]" /> Watch by camera</label>
          <label className="flex items-center gap-2"><input type="checkbox" disabled={locked} checked={cfg.showSolutions} onChange={e => setCfg({ showSolutions: e.target.checked })} className="accent-[#FF6A00]" /> Show answers after it closes</label>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <label className="text-sm"><span className="mb-1 block text-gray-500">Syllabus (shown before starting)</span><textarea rows={2} disabled={locked} className={field} value={cfg.syllabus ?? ''} onChange={e => setCfg({ syllabus: e.target.value })} /></label>
          <label className="text-sm"><span className="mb-1 block text-gray-500">Allowed tools</span><textarea rows={2} disabled={locked} className={field} value={cfg.allowedTools ?? ''} onChange={e => setCfg({ allowedTools: e.target.value })} /></label>
          <label className="text-sm"><span className="mb-1 block text-gray-500">Extra rule (optional)</span><textarea rows={2} disabled={locked} className={field} value={cfg.integrityRules ?? ''} onChange={e => setCfg({ integrityRules: e.target.value })} /></label>
        </div>
        {form.policy !== 'PRACTICE' && (
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 rounded-xl bg-gray-50 p-3 text-sm">
            <label className="flex items-center gap-2">Flag for review after
              <input type="number" min={1} max={20} disabled={locked} className={`${field} w-20`} value={cfg.strikeThreshold} onChange={e => setCfg({ strikeThreshold: Math.max(1, Number(e.target.value)) })} /> times leaving the page</label>
            <label className="flex items-center gap-2">Submit the test automatically after
              <input type="number" min={0} max={50} disabled={locked} className={`${field} w-20`}
                value={cfg.autoSubmitAfter ?? (cfg.autoSubmitOnStrikes ? cfg.strikeThreshold : 5)}
                onChange={e => setCfg({ autoSubmitAfter: Math.max(0, Math.min(50, Number(e.target.value) || 0)), autoSubmitOnStrikes: false })} /> times (0 = never)</label>
            <p className="w-full text-xs text-gray-500">Leaving means switching tab or app{form.policy === 'STRICT' ? ', leaving fullscreen,' : ''} or opening the test somewhere else. A lost connection never counts. Students are told this rule before they start, and what they had saved is still marked.</p>
          </div>
        )}
      </Card>

      {cfg.sections.map((s, si) => (
        <Card key={s.id} className="p-6 space-y-3">
          <div className="flex flex-wrap items-center gap-3">
            <input aria-label="Section name" disabled={locked} className={`${field} max-w-xs font-semibold`} value={s.title} onChange={e => setSection(si, { title: e.target.value })} />
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" disabled={locked} checked={s.mandatory} onChange={e => setSection(si, { mandatory: e.target.checked })} className="accent-[#FF6A00]" /> Compulsory</label>
            <label className="flex items-center gap-2 text-sm" title="For a 'solve any 3 of 5' section, put 3. Only the best 3 answers count and the section is worth 3 questions. Leave empty and every question counts.">
              Count only the best
              <input type="number" min={1} max={50} disabled={locked} placeholder="all" className={`${field} w-20`} value={s.countBest ?? ''}
                onChange={e => setSection(si, { countBest: e.target.value === '' ? null : Math.max(1, Number(e.target.value)) })} />
              answers
            </label>
            <label className="flex items-center gap-2 text-sm" title="Leave empty and the section shares the test's time. With a limit, the section locks that long after the student first opens it.">
              Own time limit
              <input type="number" min={1} max={600} disabled={locked} placeholder="none" className={`${field} w-24`} value={s.timeLimitSeconds ? Math.round(s.timeLimitSeconds / 60) : ''}
                onChange={e => setSection(si, { timeLimitSeconds: e.target.value ? Math.max(1, Number(e.target.value)) * 60 : null })} /> min
            </label>
            {cfg.sections.length > 1 && !locked && <button onClick={() => setCfg({ sections: cfg.sections.filter((_, n) => n !== si) })} className="ml-auto text-sm text-red-600">Remove section</button>}
          </div>
          {s.items.length === 0 ? <p className="text-sm text-gray-500">No questions in this section yet.</p> : (
            <table className="w-full text-sm">
              <thead><tr className="text-left text-xs text-gray-500"><th className="py-1 font-medium">Question</th><th className="py-1 font-medium w-24">Marks</th><th className="py-1 font-medium w-28">If wrong, minus</th><th className="py-1 font-medium w-36">Part marks</th><th className="w-8" /></tr></thead>
              <tbody>
                {s.items.map((item, ii) => {
                  const q = byId.get(item.questionId);
                  const setItem = (patch: Partial<typeof item>) => setSection(si, { items: s.items.map((x, n) => n === ii ? { ...x, ...patch } : x) });
                  return (
                    <tr key={item.questionId} className="border-t border-gray-100">
                      <td className="py-2 pr-3"><p className="font-medium text-secondary">{q?.title || q?.body.prompt.slice(0, 60) || 'Removed question'}</p><p className="text-xs text-gray-500">{q ? `${TYPE_LABEL[q.type]} · ${q.topic || 'No topic'}` : ''}</p></td>
                      <td><input type="number" min={0.5} step={0.5} disabled={locked} aria-label="Marks" className={field} value={item.marks} onChange={e => setItem({ marks: Number(e.target.value) })} /></td>
                      <td><input type="number" min={0} step={0.25} disabled={locked} aria-label="Negative marks" className={field} value={item.negative} onChange={e => setItem({ negative: Number(e.target.value) })} /></td>
                      <td>{q?.type === 'MULTIPLE_CHOICE' ? (
                        <select disabled={locked} aria-label="Part marks" className={field} value={item.partial ?? 'NONE'} onChange={e => setItem({ partial: e.target.value })}><option value="NONE">All or nothing</option><option value="PROPORTIONAL">Proportional</option></select>
                      ) : <span className="text-xs text-gray-400">–</span>}</td>
                      <td>{!locked && <button aria-label="Remove question" onClick={() => setSection(si, { items: s.items.filter((_, n) => n !== ii) })} className="p-2 text-gray-400 hover:text-red-600"><Trash2 size={15} /></button>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
          {!locked && (picking === si ? (
            <div className="rounded-xl border border-gray-200 p-3">
              <div className="mb-2 flex items-center justify-between"><p className="text-sm font-semibold">Add from the question bank</p><button className="text-sm text-gray-500" onClick={() => setPicking(null)}>Done</button></div>
              <div className="max-h-64 space-y-1 overflow-y-auto">
                {bank.filter(q => q.status === 'ACTIVE' && !used.has(q.id)).map(q => (
                  <button key={q.id} onClick={() => setSection(si, { items: [...s.items, { questionId: q.id, marks: q.defaultMarks, negative: 0, partial: null }] })}
                    className="flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-sm hover:bg-gray-50">
                    <span className="truncate">{q.title || q.body.prompt.slice(0, 70)}</span><span className="shrink-0 text-xs text-gray-500">{TYPE_LABEL[q.type]} · {q.topic || 'No topic'}</span>
                  </button>
                ))}
                {bank.filter(q => q.status === 'ACTIVE' && !used.has(q.id)).length === 0 && <p className="p-2 text-sm text-gray-500">No more active questions. Add some in the Question bank tab.</p>}
              </div>
            </div>
          ) : <Button tone="ghost" onClick={() => setPicking(si)}><Plus size={14} /> Add questions</Button>)}
        </Card>
      ))}
      {!locked && <Button tone="ghost" onClick={() => setCfg({ sections: [...cfg.sections, { id: `s${Date.now()}`, title: `Section ${String.fromCharCode(65 + cfg.sections.length)}`, mandatory: false, items: [] }] })}><Plus size={14} /> Add a section</Button>}

      <Card className="p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-gray-600">{used.size} question{used.size === 1 ? '' : 's'} · {total} marks · {formatDuration(form.durationSeconds)}</p>
          <div className="flex flex-wrap gap-2">
            {saved && <Button tone="ghost" onClick={async () => { try { setPreview(await staffApi.preview(saved.id)); } catch (err) { toast.error(toPortalError(err).message); } }}><Eye size={15} /> Preview as a student</Button>}
            <Button tone="ghost" busy={busy} onClick={save}>Save</Button>
            {(!saved || saved.status === 'DRAFT') && <Button busy={busy} onClick={publish}>Save and publish</Button>}
          </div>
        </div>
        {saved?.problems && saved.problems.length > 0 && saved.status === 'DRAFT' && (
          <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4" role="status">
            <p className="text-sm font-semibold text-secondary">Before this can be published:</p>
            <ul className="mt-1 list-disc pl-5 text-sm text-gray-700">{saved.problems.map((p, i) => <li key={i}>{p}</li>)}</ul>
          </div>
        )}
        {saved?.problems?.length === 0 && saved.status === 'DRAFT' && <p className="mt-3 text-sm text-emerald-700">Ready to publish.</p>}
      </Card>

      {preview && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/50 p-4" role="dialog" aria-modal="true" aria-label="Preview">
          <Card className="mx-auto max-w-2xl p-6">
            <div className="flex items-center justify-between"><h3 className="text-lg font-bold">{preview.test.title}: what a student sees</h3><Button tone="ghost" onClick={() => setPreview(null)}>Close</Button></div>
            {preview.sections.map(s => (
              <div key={s.id} className="mt-4">
                <p className="text-sm font-semibold text-gray-500">{s.title}</p>
                {s.questions.map((q, i) => (
                  <div key={q.id} className="mt-3 rounded-xl border border-gray-100 p-4">
                    <p className="text-xs text-gray-500">Question {i + 1} · {TYPE_LABEL[q.type]} · +{q.marks}{q.negative ? ` / −${q.negative}` : ''}</p>
                    <p className="mt-1 whitespace-pre-wrap">{q.body.prompt}</p>
                    {q.body.snippet && <pre className="mt-2 overflow-x-auto rounded-xl bg-gray-900 p-3 text-sm text-gray-100"><code>{q.body.snippet}</code></pre>}
                    {q.body.options && <ul className="mt-2 space-y-1 text-sm">{q.body.options.map(o => <li key={o.id} className="rounded-lg border border-gray-100 px-3 py-1.5">{o.text}</li>)}</ul>}
                  </div>
                ))}
              </div>
            ))}
          </Card>
        </div>
      )}
    </div>
  );
};

// ---------------------------------------------------------------- running a test

const BoardTable: React.FC<{ board: Board | null }> = ({ board }) => {
  if (!board) return <Spinner />;
  if (!board.released) return <p className="text-sm text-gray-500">{board.note}</p>;
  return (
    <>
      {board.note && <p className="mb-2 text-xs text-gray-500">{board.note}</p>}
      <table className="w-full text-sm">
        <thead><tr className="text-left text-xs text-gray-500"><th className="py-1 font-medium">Rank</th><th className="py-1 font-medium">Student</th><th className="py-1 text-right font-medium">Score</th><th className="py-1 text-right font-medium">Percentile</th></tr></thead>
        <tbody>{board.top.map((r, i) => <tr key={i} className="border-t border-gray-100"><td className="py-1.5">{r.rank}</td><td>{r.name}</td><td className="text-right">{r.score}{r.max != null ? ` / ${r.max}` : ''}</td><td className="text-right">{r.percentile}</td></tr>)}</tbody>
      </table>
    </>
  );
};

const TestRunner: React.FC<{ course: StaffCourse; test: StaffTest; canManage: boolean; canGrade: boolean; onClose: () => void }> = ({ course, test: initial, canManage, canGrade, onClose }) => {
  const toast = useToast();
  const [test, setTest] = useState(initial);
  const [rows, setRows] = useState<AttemptRow[] | null>(null);
  const [board, setBoard] = useState<Board | null>(null);
  const [batchId, setBatchId] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [round, setRound] = useState(0);

  const load = useCallback(async () => {
    try {
      const [t, a, b] = await Promise.all([staffApi.test(test.id), staffApi.attempts(test.id), staffApi.testBoard(test.id, batchId || undefined)]);
      setTest(t); setRows(a); setBoard(b); setError(''); setRound(n => n + 1);
    } catch (err) { setError(toPortalError(err).message); }
  }, [test.id, batchId]);
  useEffect(() => { load(); }, [load]);
  // While students are sitting it, keep the picture fresh without anyone pressing refresh.
  const live = (rows ?? []).some(r => r.status === 'IN_PROGRESS');
  useEffect(() => {
    if (!live || open) return;
    const t = window.setInterval(load, 15_000);
    return () => window.clearInterval(t);
  }, [live, open, load]);

  const action = async (name: 'close' | 'release' | 'unrelease' | 'unpublish', confirmText: string) => {
    if (!window.confirm(confirmText)) return;
    try { setTest(await staffApi.testAction(test.id, name)); toast.success('Done.'); load(); } catch (err) { toast.error(toPortalError(err).message); }
  };

  if (open) return <AttemptReview attemptId={open} canGrade={canGrade} canManage={canManage} onBack={() => { setOpen(null); load(); }} />;

  return (
    <div className="space-y-4">
      <button onClick={onClose} className="inline-flex items-center gap-1 text-sm font-semibold text-primary"><ArrowLeft size={16} /> Back to tests</button>
      <Card className="p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-lg font-bold text-secondary">{test.title} {statusChip(test)}</h3>
            <p className="text-sm text-gray-500">{test.opensAt ? `Opens ${formatWhen(test.opensAt)} · ` : ''}{test.closesAt ? `closes ${formatWhen(test.closesAt)} · ` : ''}{formatDuration(test.durationSeconds)}</p>
            <p className="mt-1 text-sm text-gray-600">{test.attempts} attempt{test.attempts === 1 ? '' : 's'} · {test.inProgress} in progress · {test.awaitingReview} waiting for marking</p>
          </div>
          {canManage && (
            <div className="flex flex-wrap gap-2">
              {canGrade && (rows ?? []).some(r => r.status !== 'IN_PROGRESS') && (
                <Button tone="ghost" title="Use this after the checker has been corrected. Marks given by hand are kept." onClick={async () => {
                  if (!window.confirm('Mark every program and SQL answer of this test again, for the students who have finished?\n\nUse this after the checker has been corrected. Marks you gave by hand are kept. It takes a minute or two.')) return;
                  try { const r = await staffApi.remarkLabs(test.id); toast.success(r.answers ? `${r.answers} answers of ${r.students} students are being marked again. Refresh in a minute.` : 'There was nothing to mark again.'); load(); }
                  catch (err) { toast.error(toPortalError(err).message); }
                }}>Mark programs again</Button>
              )}
              {test.status === 'PUBLISHED' && !test.closed && <Button tone="ghost" onClick={() => action('close', 'Close this test now? Anyone still sitting it is submitted with what they have saved.')}>Close now</Button>}
              {test.closed && !test.resultsReleasedAt && test.policy !== 'PRACTICE' && <Button onClick={() => action('release', 'Release results and ranks to students now?')}>Release results</Button>}
              {test.resultsReleasedAt && <Button tone="ghost" onClick={() => action('unrelease', 'Hide the results from students again?')}>Withdraw results</Button>}
              {test.status === 'PUBLISHED' && test.attempts === 0 && <Button tone="ghost" onClick={() => action('unpublish', 'Move this test back to draft?')}>Back to draft</Button>}
            </div>
          )}
        </div>
      </Card>
      {error && <ErrorNote onRetry={load}>{error}</ErrorNote>}

      <Card className="p-5">
        <h4 className="mb-2 font-bold text-secondary">Students</h4>
        {!rows ? <Spinner /> : rows.length === 0 ? <p className="text-sm text-gray-500">Nobody has started yet.</p> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="text-left text-xs text-gray-500">
                <th className="py-1 font-medium">Student</th><th className="py-1 font-medium">Status</th><th className="py-1 font-medium">Answered</th>
                <th className="py-1 font-medium">Last save</th><th className="py-1 font-medium">Warnings</th>{rows.some(r => r.camera) && <th className="py-1 font-medium">Camera</th>}<th className="py-1 text-right font-medium">Score</th><th /></tr></thead>
              <tbody>
                {rows.map(r => (
                  <tr key={r.attemptId} className="border-t border-gray-100">
                    <td className="py-2"><p className="font-medium text-secondary">{r.name}{r.voided ? ' (set aside)' : ''}</p><p className="text-xs text-gray-500">{r.batch || 'No batch'}{r.number > 1 ? ` · attempt ${r.number}` : ''}</p></td>
                    <td>{r.status === 'IN_PROGRESS'
                      ? <Chip tone={r.online ? 'green' : 'red'}>{r.online ? 'Online' : 'Not connected'}</Chip>
                      : r.finalizedBy === 'POLICY'
                        ? <Chip tone="red">Auto-submitted after {r.strikes} warnings</Chip>
                        : <Chip tone={r.status === 'GRADED' ? 'gray' : 'amber'}>{r.status === 'GRADED' ? 'Submitted' : r.toMark ? `${r.toMark} to mark` : 'Submitted'}</Chip>}
                      {r.finalizedBy === 'EXPIRY' && <span className="ml-2 text-xs text-gray-500">time ran out</span>}</td>
                    <td>{r.answered} / {r.questions}</td>
                    <td className="text-gray-500">{r.lastSaveAt ? formatWhen(r.lastSaveAt) : '–'}</td>
                    <td>{r.strikes}{r.flagged && <Chip tone="red" className="ml-2">Review</Chip>}</td>
                    {rows.some(x => x.camera) && (
                      <td>{r.camera === 'NONE' ? <Chip tone="amber">No camera</Chip>
                        : r.camera === 'ON' ? ((r.cameraFlags ?? 0) > 0 ? <Chip tone="red">{r.cameraFlags} seen by camera</Chip> : <Chip tone="green">On, nothing seen</Chip>)
                        : <span className="text-xs text-gray-500">Not started yet</span>}</td>
                    )}
                    <td className="text-right font-semibold">{r.status === 'IN_PROGRESS' || r.score == null ? '–' : `${r.score} / ${r.maxScore}`}</td>
                    <td className="text-right"><Button tone="ghost" onClick={() => setOpen(r.attemptId)}>Open</Button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <TestInsights testId={test.id} practice={test.policy === 'PRACTICE'} canManage={canManage} canGrade={canGrade} refreshKey={round} />

      {test.policy !== 'PRACTICE' && (
        <Card className="p-5">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-3">
            <h4 className="font-bold text-secondary">Ranks {test.resultsReleasedAt ? '' : '(only you can see these until results are released)'}</h4>
            <select aria-label="Batch" value={batchId} onChange={e => setBatchId(e.target.value)} className="rounded-xl border border-gray-200 px-3 py-1.5 text-sm">
              <option value="">Whole course</option>{course.batches.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          </div>
          <BoardTable board={board} />
        </Card>
      )}
    </div>
  );
};

// ---------------------------------------------------------------- the list

const TestsPanel: React.FC<{ course: StaffCourse; canManage: boolean; canGrade: boolean; runner?: RunnerStatus }> = ({ course, canManage, canGrade, runner }) => {
  const toast = useToast();
  const [series, setSeries] = useState<StaffSeries[] | null>(null);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState<{ series: StaffSeries; test: StaffTest | null } | null>(null);
  const [running, setRunning] = useState<StaffTest | null>(null);
  /** The one-screen maker. `series` is null when the test goes into the course's own "Class tests" group. */
  const [simple, setSimple] = useState<{ series: StaffSeries | null } | null>(null);
  const [importing, setImporting] = useState(false);
  const [keyOf, setKeyOf] = useState<StaffTest | null>(null);
  const [newSeries, setNewSeries] = useState({ title: '', batchId: '' });
  const [seriesBoard, setSeriesBoard] = useState<{ id: string; board: Board } | null>(null);
  const [packs, setPacks] = useState<ContentPack[]>([]);
  const [packBusy, setPackBusy] = useState('');

  const load = useCallback(async () => {
    try {
      const [list, p] = await Promise.all([staffApi.series(course.id), staffApi.packs(course.id).catch(() => [])]);
      setSeries(list); setPacks(p); setError('');
    } catch (err) { setError(toPortalError(err).message); }
  }, [course.id]);

  const addPack = async (pack: ContentPack) => {
    setPackBusy(pack.id);
    try {
      const r = await staffApi.addPack(course.id, pack.id);
      toast.success(`${pack.title}: ${r.result.join('; ')}`);
      load();
    } catch (err) { toast.error(toPortalError(err).message); } finally { setPackBusy(''); }
  };
  const hidePack = async (pack: ContentPack) => {
    if (!window.confirm(`Hide "${pack.title}" from students? Nothing is deleted; you can show it again.`)) return;
    setPackBusy(pack.id);
    try { await staffApi.hidePack(course.id, pack.id); toast.success(`${pack.title} is hidden from students.`); load(); }
    catch (err) { toast.error(toPortalError(err).message); } finally { setPackBusy(''); }
  };
  useEffect(() => { load(); }, [load]);

  if (simple) {
    return <SimpleTest course={course} series={simple.series} runner={runner} onClose={() => { setSimple(null); load(); }}
      onFullForm={simple.series ? () => { const chosen = simple.series!; setSimple(null); setEditing({ series: chosen, test: null }); } : undefined} />;
  }
  if (keyOf) return <AnswerKey test={keyOf} onClose={() => setKeyOf(null)} />;
  if (importing) return <ImportTest course={course} onClose={() => { setImporting(false); load(); }} />;
  if (editing) return <TestEditor course={course} series={editing.series} test={editing.test} onClose={() => { setEditing(null); load(); }} />;
  if (running) return <TestRunner course={course} test={running} canManage={canManage} canGrade={canGrade} onClose={() => { setRunning(null); load(); }} />;
  if (error) return <ErrorNote onRetry={load}>{error}</ErrorNote>;
  if (!series) return <Spinner />;

  const addSeries = async () => {
    try {
      await staffApi.saveSeries(null, { courseId: course.id, title: newSeries.title, batchId: newSeries.batchId || null, status: 'DRAFT' });
      setNewSeries({ title: '', batchId: '' });
      load();
    } catch (err) { toast.error(toPortalError(err).message); }
  };

  return (
    <div className="space-y-6">
      {canManage && (
        <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-orange-200 bg-orange-50 p-5">
          <div className="min-w-0 flex-1">
            <h3 className="text-lg font-bold text-secondary">Make a test for {course.name}</h3>
            <p className="text-sm text-gray-700">One page: name it, type the questions (choose-the-answer, written, a program or an SQL query), and give it to the students.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button tone="ghost" onClick={() => setImporting(true)}><FileUp size={16} aria-hidden="true" /> Use a ready-made test file</Button>
            <Button onClick={() => setSimple({ series: null })}><Plus size={16} aria-hidden="true" /> New test</Button>
          </div>
        </section>
      )}
      {canManage && packs.some(p => p.state !== 'SHOWN') && (
        <section aria-labelledby="packs-title" className="rounded-2xl border border-sky-200 bg-sky-50 p-4">
          <h3 id="packs-title" className="font-semibold text-secondary">Ready-made practice for {course.name}</h3>
          <p className="text-sm text-gray-700">Added with one press, never counted for ranks, and you can hide it again. Lab questions are checked as they are added, so it can take a minute.</p>
          <ul className="mt-3 space-y-3">
            {packs.filter(p => p.state !== 'SHOWN').map(p => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-white p-3">
                <div className="min-w-0 flex-1"><p className="font-semibold text-secondary">{p.title}</p><p className="text-sm text-gray-600">{p.about}</p></div>
                <Button busy={packBusy === p.id} disabled={!!packBusy} onClick={() => addPack(p)}>{p.state === 'HIDDEN' ? 'Show again' : 'Add to this course'}</Button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {canManage && packs.filter(p => p.state === 'SHOWN').map(p => (
        <p key={p.id} className="flex flex-wrap items-center gap-3 text-sm text-gray-600">
          This course has &ldquo;{p.title}&rdquo;. Students enrolled in it can see it.
          <button type="button" onClick={() => hidePack(p)} disabled={!!packBusy} className="font-semibold text-primary underline">Hide it from students</button>
        </p>
      ))}
      {canManage && (
        <details className="rounded-2xl border border-gray-100 bg-white">
        <summary className="cursor-pointer select-none p-4 text-sm font-semibold text-secondary">Make a new group of tests <span className="font-normal text-gray-500">· optional: “New test” above already puts tests in a group called Class tests</span></summary>
        <Card className="flex flex-wrap items-end gap-3 border-0 p-4 shadow-none">
          <label className="flex-1 min-w-52 text-sm"><span className="mb-1 block text-gray-500">Name of the group</span>
            <input className={field} placeholder="Weekly tests" value={newSeries.title} onChange={e => setNewSeries({ ...newSeries, title: e.target.value })} /></label>
          <label className="text-sm"><span className="mb-1 block text-gray-500">For</span>
            <select className={field} value={newSeries.batchId} onChange={e => setNewSeries({ ...newSeries, batchId: e.target.value })}>
              <option value="">Every batch</option>{course.batches.map(b => <option key={b.id} value={b.id}>{b.name} only</option>)}
            </select></label>
          <Button disabled={!newSeries.title.trim()} onClick={addSeries}><Plus size={16} /> Add group</Button>
        </Card>
        </details>
      )}

      {series.length === 0 && <Empty title="No tests yet">Press &ldquo;New test&rdquo; above to make the first one.</Empty>}

      {series.map(s => (
        <section key={s.id} aria-labelledby={`ts-${s.id}`}>
          <div className="mb-2 flex flex-wrap items-center justify-between gap-3">
            <h3 id={`ts-${s.id}`} className="font-bold text-secondary">{s.title} <span className="text-sm font-normal text-gray-500">{s.batchId ? `· ${course.batches.find(b => b.id === s.batchId)?.name ?? 'one batch'} only` : '· every batch'}</span></h3>
            <div className="flex gap-2">
              <Button tone="ghost" onClick={async () => { try { setSeriesBoard({ id: s.id, board: await staffApi.seriesBoard(s.id) }); } catch (err) { toast.error(toPortalError(err).message); } }}>Series ranks</Button>
              {canManage && <Button tone="ghost" onClick={() => setSimple({ series: s })}><Plus size={16} /> New test here</Button>}
            </div>
          </div>
          {seriesBoard?.id === s.id && <Card className="mb-3 p-5"><div className="mb-2 flex justify-between"><h4 className="font-bold">Series ranks</h4><button className="text-sm text-gray-500" onClick={() => setSeriesBoard(null)}>Hide</button></div><BoardTable board={seriesBoard.board} /></Card>}
          {s.tests.length === 0 ? <Empty title="No tests in this series yet" /> : (
            <Card className="divide-y divide-gray-100">
              {s.tests.map(t => (
                <div key={t.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                  <div className="min-w-0">
                    <p className="font-semibold text-secondary">{t.title}</p>
                    <p className="text-xs text-gray-500">
                      {KIND_LABEL[t.kind]} · {t.policy.toLowerCase()} · {formatDuration(t.durationSeconds)}
                      {t.closesAt ? ` · closes ${formatWhen(t.closesAt)}` : ''} · {t.attempts} attempt{t.attempts === 1 ? '' : 's'}
                      {t.inProgress ? ` · ${t.inProgress} sitting now` : ''}{t.awaitingReview ? ` · ${t.awaitingReview} to mark` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {statusChip(t)}
                    <Button tone="ghost" onClick={() => setKeyOf(t)} title="See every question of this test with its correct answer"><ListChecks size={15} aria-hidden="true" /> Questions &amp; answers</Button>
                    {canManage && <Button tone="ghost" onClick={async () => { try { setEditing({ series: s, test: await staffApi.test(t.id) }); } catch (err) { toast.error(toPortalError(err).message); } }}>Edit</Button>}
                    {t.status !== 'DRAFT' && <Button tone="dark" onClick={() => setRunning(t)}>{t.closed ? 'Results' : 'Monitor'}</Button>}
                  </div>
                </div>
              ))}
            </Card>
          )}
        </section>
      ))}
    </div>
  );
};

export default TestsPanel;
