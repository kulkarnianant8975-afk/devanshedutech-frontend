import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, CheckCircle2, CircleDot, Code2, Database, FolderOpen, PenLine, Play, Plus, Send, Trash2, Upload } from 'lucide-react';
import { AnswerKey, QuestionBody, SqlTable, toPortalError } from '../../../portal/api';
import {
  BankQuestion, CodeTry, QuickQuestion, QuickTestMade, RunnerStatus, SqlTry, StaffCourse, StaffSeries, TableSet, fromLocalInput, staffApi, toLocalInput,
} from '../../../portal/staffApi';
import { Button, Card, Chip, LANGUAGE_LABEL, TYPE_LABEL, cx } from '../../../portal/ui';
import BatchPicker from './BatchPicker';

const field = 'w-full rounded-xl border border-gray-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary';
const mono = `${field} font-mono`;
const uid = () => Math.random().toString(36).slice(2, 10);

// ---------------------------------------------------------------- what the teacher is typing

interface ChoiceDraft { kind: 'choice'; uid: string; marks: number; prompt: string; options: string[]; correct: number[] }
interface WrittenDraft { kind: 'written'; uid: string; marks: number; prompt: string; accepted: string }
interface CodeDraft {
  kind: 'code'; uid: string; marks: number; prompt: string; language: string; solution: string;
  examples: { input: string; output: string; problem?: string | null }[];
  /** What the answers were worked out from. If the program or an input changes, they are stale. */
  workedFor: string;
}
interface SqlDraft {
  kind: 'sql'; uid: string; marks: number; prompt: string; setId: string; own: TableSet | null; query: string; orderMatters: boolean;
  tried: SqlTry | null; triedFor: string;
}
interface BankDraft { kind: 'bank'; uid: string; marks: number; question: BankQuestion }
type Draft = ChoiceDraft | WrittenDraft | CodeDraft | SqlDraft | BankDraft;

const KIND_NAME: Record<Draft['kind'], string> = {
  choice: 'Choose the answer', written: 'Written answer', code: 'Write a program', sql: 'SQL query', bank: 'From the question bank',
};

const codeSignature = (d: CodeDraft) => JSON.stringify([d.language, d.solution, d.examples.map(e => e.input)]);
const sqlSignature = (d: SqlDraft) => JSON.stringify([d.setId, d.own?.name ?? '', d.query]);

/** What is still missing from a question, in the teacher's words. Empty when it is ready. */
const missing = (d: Draft): string => {
  if (d.kind === 'bank') return '';
  if (!d.prompt.trim()) return 'Write the question.';
  if (d.kind === 'choice') {
    const filled = d.options.filter(o => o.trim()).length;
    if (filled < 2) return 'Type at least two options.';
    if (d.options.some((o, i) => !o.trim() && d.correct.includes(i))) return 'The ticked option is empty.';
    if (d.correct.length === 0) return 'Tick the correct option.';
  }
  if (d.kind === 'code') {
    if (!d.solution.trim()) return 'Paste the correct program.';
    if (d.workedFor !== codeSignature(d)) return 'Press “Work out the answers”.';
    if (d.examples.some(e => e.problem)) return 'The program fails on one of the examples. Fix the program or that example.';
  }
  if (d.kind === 'sql') {
    if (d.setId === 'own' && !d.own) return 'Choose your CSV files.';
    if (!d.query.trim()) return 'Write the correct query.';
    if (d.triedFor !== sqlSignature(d) || !d.tried) return 'Press “Try the query”.';
    if (!d.tried.ok) return 'The correct query has an error. Fix it and try again.';
  }
  return '';
};

const toQuestion = (d: Draft, sets: TableSet[]): QuickQuestion => {
  if (d.kind === 'bank') return { questionId: d.question.id, marks: d.marks };
  const prompt = d.prompt.trim();
  if (d.kind === 'choice') {
    const kept = d.options.map((text, i) => ({ text: text.trim(), was: i })).filter(o => o.text);
    const options = kept.map((o, i) => ({ id: String.fromCharCode(97 + i), text: o.text }));
    const correct = kept.map((o, i) => (d.correct.includes(o.was) ? options[i].id : '')).filter(Boolean);
    return { marks: d.marks, create: { type: correct.length > 1 ? 'MULTIPLE_CHOICE' : 'SINGLE_CHOICE', body: { prompt, options }, key: { correct } } };
  }
  if (d.kind === 'written') {
    const accepted = d.accepted.split('\n').map(a => a.trim()).filter(Boolean);
    return accepted.length
      ? { marks: d.marks, create: { type: 'SHORT_ANSWER', body: { prompt }, key: { accepted, caseSensitive: false } } }
      : { marks: d.marks, create: { type: 'MANUAL', body: { prompt }, key: { rubric: 'Marked by the teacher.' } } };
  }
  if (d.kind === 'code') {
    const body: QuestionBody = { prompt, code: { languages: [d.language], starter: {}, samples: [], constraints: '', timeLimitMs: 2000, memoryMb: 256 } };
    const key: AnswerKey = { code: {
      tests: d.examples.map((e, i) => ({ id: String(i + 1), input: e.input, expected: e.output, weight: 1, visible: i === 0, group: '' })),
      compare: 'EXACT', tolerance: 0, reference: { [d.language]: d.solution }, maxSubmissions: 20,
    } };
    return { marks: d.marks, create: { type: 'CODING', body, key } };
  }
  const set = d.setId === 'own' ? d.own : sets.find(s => s.id === d.setId);
  return { marks: d.marks, create: { type: 'SQL', body: { prompt, sql: { mode: 'read', tables: null } },
    key: { sql: { fixtures: set?.fixtures ?? [], reference: d.query.trim(), orderMatters: d.orderMatters, checkColumnNames: false, numericScale: 2, check: '' } } } };
};

// ---------------------------------------------------------------- small pieces

const Label: React.FC<React.PropsWithChildren<{ htmlFor?: string; help?: string }>> = ({ htmlFor, help, children }) => (
  <>
    <label htmlFor={htmlFor} className="block text-sm font-semibold text-secondary">{children}</label>
    {help && <p className="mb-1.5 text-xs text-gray-500">{help}</p>}
  </>
);

const ResultTable: React.FC<{ columns: string[]; rows: (string | null)[][]; caption: string }> = ({ columns, rows, caption }) => (
  <div className="max-h-56 overflow-auto rounded-lg border border-gray-200 bg-white">
    <table className="w-full text-left text-xs">
      <caption className="sr-only">{caption}</caption>
      <thead className="sticky top-0 bg-gray-50"><tr>{columns.map(c => <th key={c} className="px-2 py-1.5 font-semibold text-secondary">{c}</th>)}</tr></thead>
      <tbody>{rows.map((r, i) => (
        <tr key={i} className="border-t border-gray-100">{r.map((v, n) => <td key={n} className="px-2 py-1 font-mono">{v ?? <span className="text-gray-400">empty</span>}</td>)}</tr>
      ))}</tbody>
    </table>
  </div>
);

const TablesPreview: React.FC<{ tables: SqlTable[] }> = ({ tables }) => (
  <div className="grid gap-3 lg:grid-cols-2">
    {tables.map(t => (
      <div key={t.name} className="rounded-xl border border-gray-200 bg-white p-3">
        <p className="font-mono text-sm font-bold text-secondary">{t.name} <span className="font-sans text-xs font-normal text-gray-500">{t.rowCount ?? '?'} rows</span></p>
        <p className="mb-2 text-xs text-gray-600">{t.columns.map(c => `${c.name} (${c.type})`).join(', ')}</p>
        {t.sampleRows?.length > 0 && <ResultTable columns={t.sampleColumns} rows={t.sampleRows.slice(0, 3)} caption={`First rows of ${t.name}`} />}
      </div>
    ))}
  </div>
);

// ---------------------------------------------------------------- one card per kind of question

const ChoiceCard: React.FC<{ d: ChoiceDraft; set: (p: Partial<ChoiceDraft>) => void; n: number }> = ({ d, set, n }) => (
  <div className="space-y-3">
    <div>
      <Label htmlFor={`q-${d.uid}`} help="Example: Which keyword defines a function in Python?">Question</Label>
      <textarea id={`q-${d.uid}`} rows={2} className={field} value={d.prompt} onChange={e => set({ prompt: e.target.value })} />
    </div>
    <fieldset>
      <legend className="text-sm font-semibold text-secondary">Options</legend>
      <p className="mb-1.5 text-xs text-gray-500">Type the options and tick the correct one. Tick more than one if several are correct.</p>
      <div className="space-y-2">
        {d.options.map((o, i) => (
          <div key={i} className="flex items-center gap-2">
            <input type="checkbox" aria-label={`Option ${i + 1} of question ${n} is correct`} className="h-5 w-5 shrink-0 accent-emerald-600" checked={d.correct.includes(i)}
              onChange={e => set({ correct: e.target.checked ? [...d.correct, i] : d.correct.filter(x => x !== i) })} />
            <input aria-label={`Option ${i + 1} of question ${n}`} className={cx(field, d.correct.includes(i) && 'border-emerald-400 bg-emerald-50')} value={o} placeholder={`Option ${i + 1}`}
              onChange={e => set({ options: d.options.map((x, k) => (k === i ? e.target.value : x)) })} />
            {d.options.length > 2 && (
              <button type="button" aria-label={`Remove option ${i + 1}`} className="p-1 text-gray-400 hover:text-red-600"
                onClick={() => set({ options: d.options.filter((_, k) => k !== i), correct: d.correct.filter(x => x !== i).map(x => (x > i ? x - 1 : x)) })}><Trash2 size={15} /></button>
            )}
          </div>
        ))}
      </div>
      {d.options.length < 8 && <button type="button" className="mt-2 text-sm font-semibold text-primary underline" onClick={() => set({ options: [...d.options, ''] })}>+ Add an option</button>}
    </fieldset>
  </div>
);

const WrittenCard: React.FC<{ d: WrittenDraft; set: (p: Partial<WrittenDraft>) => void }> = ({ d, set }) => (
  <div className="space-y-3">
    <div>
      <Label htmlFor={`q-${d.uid}`} help="Example: Explain the difference between a list and a tuple.">Question</Label>
      <textarea id={`q-${d.uid}`} rows={2} className={field} value={d.prompt} onChange={e => set({ prompt: e.target.value })} />
    </div>
    <div>
      <Label htmlFor={`a-${d.uid}`} help="Leave empty and you mark it yourself (More → Answers to mark). For a one-word answer, type the answers to accept, one per line, and the portal marks it.">Answers the portal may accept (optional)</Label>
      <textarea id={`a-${d.uid}`} rows={2} className={field} value={d.accepted} onChange={e => set({ accepted: e.target.value })} placeholder={'CPU\ncentral processing unit'} />
    </div>
  </div>
);

const CodeCard: React.FC<{ d: CodeDraft; set: (p: Partial<CodeDraft>) => void; courseId: string; languages: string[] }> = ({ d, set, courseId, languages }) => {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const stale = d.workedFor !== codeSignature(d);
  const work = async () => {
    setBusy(true);
    setProblem('');
    try {
      const out: CodeTry[] = await staffApi.quickTryCode(courseId, d.language, d.solution, d.examples.map(e => e.input));
      const examples = d.examples.map((e, i) => ({ input: e.input, output: out[i]?.output ?? '', problem: out[i]?.ok ? null : out[i]?.problem ?? 'It did not run.' }));
      set({ examples, workedFor: codeSignature({ ...d, examples }) });
    } catch (err) { setProblem(toPortalError(err).message); } finally { setBusy(false); }
  };
  return (
    <div className="space-y-3">
      <div>
        <Label htmlFor={`q-${d.uid}`} help="Say what the program reads and what it must print. Example: Read a number n and print the sum of 1 to n.">Question</Label>
        <textarea id={`q-${d.uid}`} rows={3} className={field} value={d.prompt} onChange={e => set({ prompt: e.target.value })} />
      </div>
      <div className="grid gap-3 lg:grid-cols-[10rem_1fr]">
        <div>
          <Label htmlFor={`l-${d.uid}`}>Language</Label>
          <select id={`l-${d.uid}`} className={field} value={d.language} onChange={e => set({ language: e.target.value })}>
            {languages.map(l => <option key={l} value={l}>{LANGUAGE_LABEL[l] ?? l}</option>)}
          </select>
        </div>
        <div>
          <Label htmlFor={`s-${d.uid}`} help="Your own working answer. Students never see it. The portal runs it to find the right outputs.">The correct program</Label>
          <textarea id={`s-${d.uid}`} rows={5} spellCheck={false} className={mono} value={d.solution} onChange={e => set({ solution: e.target.value })} placeholder={'n = int(input())\nprint(n * (n + 1) // 2)'} />
        </div>
      </div>
      <div>
        <p className="text-sm font-semibold text-secondary">Examples to test with</p>
        <p className="mb-1.5 text-xs text-gray-500">Type only what the program is given. Press “Work out the answers” and the portal fills in the outputs from your program. Students see the first example; the others are hidden tests.</p>
        <div className="space-y-2">
          {d.examples.map((e, i) => (
            <div key={i} className="grid gap-2 rounded-xl border border-gray-200 p-2.5 sm:grid-cols-[1fr_1fr_auto]">
              <label className="text-xs"><span className="mb-1 block text-gray-500">Example {i + 1}: the program is given {i === 0 && <Chip tone="blue">students see this one</Chip>}</span>
                <textarea rows={2} spellCheck={false} className={mono} value={e.input} placeholder="5" onChange={ev => set({ examples: d.examples.map((x, k) => (k === i ? { ...x, input: ev.target.value } : x)) })} /></label>
              <div className="text-xs"><span className="mb-1 block text-gray-500">It must print</span>
                {e.problem && !stale ? <p className="rounded-lg bg-red-50 p-2 text-red-800" role="alert">{e.problem}</p>
                  : <pre className={cx('min-h-[3.25rem] whitespace-pre-wrap rounded-xl border border-gray-200 px-3 py-2 font-mono', stale ? 'bg-gray-50 text-gray-400' : 'bg-emerald-50 text-secondary')}>{stale ? 'not worked out yet' : e.output || '(prints nothing)'}</pre>}
              </div>
              <button type="button" aria-label={`Remove example ${i + 1}`} disabled={d.examples.length <= 1} className="self-center p-1 text-gray-400 hover:text-red-600 disabled:opacity-30"
                onClick={() => set({ examples: d.examples.filter((_, k) => k !== i) })}><Trash2 size={15} /></button>
            </div>
          ))}
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-3">
          {d.examples.length < 12 && <button type="button" className="text-sm font-semibold text-primary underline" onClick={() => set({ examples: [...d.examples, { input: '', output: '' }] })}>+ Add an example</button>}
          <Button tone={stale ? 'primary' : 'ghost'} className="min-h-9 px-4" busy={busy} disabled={!d.solution.trim()} onClick={work}><Play size={14} aria-hidden="true" /> Work out the answers</Button>
          {!stale && !d.examples.some(e => e.problem) && <span className="flex items-center gap-1 text-sm text-emerald-700"><CheckCircle2 size={15} aria-hidden="true" /> Answers are ready</span>}
        </div>
        {problem && <p className="mt-2 rounded-xl bg-red-50 p-3 text-sm text-red-800" role="alert">{problem}</p>}
      </div>
    </div>
  );
};

const SqlCard: React.FC<{ d: SqlDraft; set: (p: Partial<SqlDraft>) => void; courseId: string; sets: TableSet[] }> = ({ d, set, courseId, sets }) => {
  const [busy, setBusy] = useState('');
  const [problem, setProblem] = useState('');
  const chosen = d.setId === 'own' ? d.own : sets.find(s => s.id === d.setId) ?? null;
  const stale = d.triedFor !== sqlSignature(d);

  const upload = async (files: FileList | null) => {
    if (!files?.length) return;
    setBusy('upload');
    setProblem('');
    try {
      const tables = await Promise.all(Array.from(files).map(async f => ({ name: f.name, csv: await f.text() })));
      set({ own: await staffApi.quickCsvTables(courseId, tables), tried: null, triedFor: '' });
    } catch (err) { setProblem(toPortalError(err).message); } finally { setBusy(''); }
  };
  const tryIt = async () => {
    if (!chosen) return;
    setBusy('try');
    setProblem('');
    try { set({ tried: await staffApi.quickTrySql(courseId, chosen.fixtures, d.query), triedFor: sqlSignature(d) }); }
    catch (err) { setProblem(toPortalError(err).message); } finally { setBusy(''); }
  };

  return (
    <div className="space-y-3">
      <div>
        <Label htmlFor={`t-${d.uid}`} help="The tables students will write their query on. Pick a ready set, or use your own Excel sheets saved as CSV.">Which tables?</Label>
        <select id={`t-${d.uid}`} className={cx(field, 'max-w-xl')} value={d.setId} onChange={e => set({ setId: e.target.value, tried: null, triedFor: '' })}>
          {sets.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
          <option value="own">My own tables (upload CSV files)</option>
        </select>
        {chosen?.about && <p className="mt-1 text-xs text-gray-600">{chosen.about}</p>}
        {d.setId === 'own' && (
          <div className="mt-2">
            <label className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-xl border border-dashed border-gray-300 px-4 text-sm font-semibold text-secondary hover:border-primary focus-within:ring-2 focus-within:ring-primary">
              <input type="file" accept=".csv,text/csv" multiple className="sr-only" onChange={e => upload(e.target.files)} />
              <Upload size={15} aria-hidden="true" /> {busy === 'upload' ? 'Reading…' : d.own ? 'Choose other files' : 'Choose CSV files'}
            </label>
            <p className="mt-1 text-xs text-gray-500">One file becomes one table, named after the file. The first row must be the column names. In Excel: File → Save As → CSV.</p>
          </div>
        )}
      </div>
      {chosen && chosen.tables.length > 0 && (
        <details className="rounded-xl bg-gray-50 p-3" open>
          <summary className="cursor-pointer text-sm font-semibold text-secondary">The tables and their columns ({chosen.tables.map(t => t.name).join(', ')})</summary>
          <div className="mt-2"><TablesPreview tables={chosen.tables} /></div>
        </details>
      )}
      <div>
        <Label htmlFor={`q-${d.uid}`} help="Say exactly which columns to show. Example: Show each city and how many students live there, in a column called students.">Question</Label>
        <textarea id={`q-${d.uid}`} rows={2} className={field} value={d.prompt} onChange={e => set({ prompt: e.target.value })} />
      </div>
      <div>
        <Label htmlFor={`s-${d.uid}`} help="Your own answer. Students never see it. A student is right when their query gives the same rows as yours.">The correct query</Label>
        <textarea id={`s-${d.uid}`} rows={3} spellCheck={false} className={mono} value={d.query} onChange={e => set({ query: e.target.value })} placeholder="select city, count(*) as students from students group by city" />
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <Button tone={stale ? 'primary' : 'ghost'} className="min-h-9 px-4" busy={busy === 'try'} disabled={!d.query.trim() || !chosen} onClick={tryIt}><Play size={14} aria-hidden="true" /> Try the query</Button>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="accent-[#FF6A00]" checked={d.orderMatters} onChange={e => set({ orderMatters: e.target.checked })} /> The order of the rows matters (tick for ORDER BY questions)</label>
        </div>
      </div>
      {problem && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-800" role="alert">{problem}</p>}
      {d.tried && !stale && (d.tried.ok ? (
        <div>
          <p className="mb-1 flex items-center gap-1 text-sm text-emerald-700"><CheckCircle2 size={15} aria-hidden="true" /> It works. This is what a correct answer gives ({d.tried.rowCount ?? d.tried.rows.length} rows{(d.tried.rowCount ?? 0) > d.tried.rows.length ? `, first ${d.tried.rows.length} shown` : ''}):</p>
          <ResultTable columns={d.tried.columns} rows={d.tried.rows.slice(0, 12)} caption="Result of the correct query" />
        </div>
      ) : <p className="rounded-xl bg-red-50 p-3 text-sm text-red-800" role="alert">The query has an error: {d.tried.problem}</p>)}
    </div>
  );
};

// ---------------------------------------------------------------- the screen

const quickDate = (daysAhead: number, hour: number) => {
  const d = new Date();
  d.setDate(d.getDate() + daysAhead);
  d.setHours(hour, 0, 0, 0);
  return toLocalInput(d.toISOString());
};

interface Settings { title: string; mode: 'PRACTICE' | 'EXAM'; minutes: number; attempts: number; batchIds: string[]; closesAt: string | null; strict: boolean; camera: boolean }
const FRESH: Settings = { title: '', mode: 'PRACTICE', minutes: 30, attempts: 3, batchIds: [], closesAt: null, strict: true, camera: false };

/**
 * A whole test on one screen: name it, type the questions, give it to the students.
 * The question bank, the series and the exam rules are filled in for the teacher.
 */
const SimpleTest: React.FC<{ course: StaffCourse; series: StaffSeries | null; runner?: RunnerStatus; onClose: () => void; onFullForm?: () => void }> = ({ course, series, runner, onClose, onFullForm }) => {
  const storeKey = `portal-simple-test:${course.id}`;
  const restored = useMemo(() => {
    try { return JSON.parse(window.localStorage.getItem(storeKey) ?? 'null') as { settings: Settings; drafts: Draft[] } | null; } catch { return null; }
  }, [storeKey]);
  // Merged over the defaults, so something kept by an older version of this screen still opens.
  const [settings, setSettings] = useState<Settings>({ ...FRESH, ...(restored?.settings ?? {}) });
  const [drafts, setDrafts] = useState<Draft[]>(restored?.drafts ?? []);
  const [kept] = useState(!!restored && (restored.drafts.length > 0 || !!restored.settings.title));
  const [sets, setSets] = useState<TableSet[]>([]);
  const [bank, setBank] = useState<BankQuestion[] | null>(null);
  const [picking, setPicking] = useState(false);
  const [find, setFind] = useState('');
  const [busy, setBusy] = useState<'' | 'draft' | 'publish'>('');
  const [problem, setProblem] = useState('');
  const [checked, setChecked] = useState(false);
  const [made, setMade] = useState<QuickTestMade | null>(null);
  const listEnd = useRef<HTMLDivElement>(null);

  const labsOn = !!runner?.available;
  const languages = runner?.languages?.length ? runner.languages : ['python'];
  const sqlOn = labsOn && !!runner?.sql;

  useEffect(() => { if (sqlOn) staffApi.quickTables(course.id).then(setSets).catch(() => setSets([])); }, [course.id, sqlOn]);
  // What is being typed survives a closed tab or a lost connection.
  useEffect(() => {
    if (made) return;
    try { window.localStorage.setItem(storeKey, JSON.stringify({ settings, drafts })); } catch { /* too large to keep: carry on without it */ }
  }, [settings, drafts, storeKey, made]);

  // A note about what was wrong goes away as soon as the teacher changes something.
  useEffect(() => { setProblem(''); }, [settings, drafts]);

  const patch = (id: string, p: Partial<Draft>) => setDrafts(list => list.map(d => (d.uid === id ? ({ ...d, ...p } as Draft) : d)));
  const add = (d: Draft) => {
    setDrafts(list => [...list, d]);
    setTimeout(() => listEnd.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 50);
  };
  const startFresh = () => { window.localStorage.removeItem(storeKey); setDrafts([]); setSettings(FRESH); setChecked(false); setProblem(''); };

  const total = drafts.reduce((n, d) => n + (Number(d.marks) || 0), 0);
  const gaps = drafts.map(missing);
  const settingsGap = !settings.title.trim() ? 'Give the test a name.'
    : drafts.length === 0 ? 'Add at least one question.'
    : settings.mode === 'EXAM' && !settings.closesAt ? 'Choose when the exam closes.' : '';

  const give = async (publish: boolean) => {
    setChecked(true);
    setProblem('');
    if (!settings.title.trim() || drafts.length === 0 || gaps.some(Boolean) || (publish && settingsGap)) {
      setProblem(settingsGap || 'Some questions are not finished. Each one has a red note saying what is missing.');
      return;
    }
    setBusy(publish ? 'publish' : 'draft');
    try {
      const result = await staffApi.quickTest({
        courseId: course.id, seriesId: series?.id ?? null, batchIds: series ? [] : settings.batchIds, strict: settings.mode === 'EXAM' && settings.strict, camera: settings.mode === 'EXAM' && settings.camera, title: settings.title.trim(), mode: settings.mode,
        minutes: settings.minutes, attempts: settings.attempts, closesAt: settings.mode === 'EXAM' ? settings.closesAt : null, publish,
        questions: drafts.map(d => toQuestion(d, sets)),
      });
      window.localStorage.removeItem(storeKey);
      setMade(result);
    } catch (err) { setProblem(toPortalError(err).message); } finally { setBusy(''); }
  };

  if (made) {
    return (
      <Card className="mx-auto max-w-2xl space-y-4 p-8 text-center">
        <CheckCircle2 size={44} className="mx-auto text-emerald-600" aria-hidden="true" />
        <h3 className="text-xl font-bold text-secondary">{made.status === 'PUBLISHED' ? 'Done. Students have it now.' : 'Saved for later.'}</h3>
        <p className="text-gray-700">
          <strong>{made.title}</strong>: {made.questions} question{made.questions === 1 ? '' : 's'}, {made.marks} marks.{' '}
          {(made.tests ?? 1) > 1 ? `It was given to ${made.tests} batches; each has its own results in the Tests list. ` : ''}{made.status === 'PUBLISHED' ? `Students of ${course.name} see it in their portal under the course.` : 'Students do not see it yet. Open it in the Tests list and press “Save and publish” when you are ready.'}
        </p>
        {made.status === 'PUBLISHED' && <p className="text-sm text-gray-600">{settings.mode === 'EXAM' ? 'When it closes, open it in the Tests list and press “Release results” so students see their marks.' : 'Students see their marks as soon as they finish. You can watch who has done it in the Tests list.'}</p>}
        <div className="flex flex-wrap justify-center gap-3">
          <Button tone="ghost" onClick={() => { setMade(null); startFresh(); }}>Make another test</Button>
          <Button onClick={onClose}>Back to the tests</Button>
        </div>
      </Card>
    );
  }

  const exam = settings.mode === 'EXAM';
  const shownBank = (bank ?? []).filter(q => q.status === 'ACTIVE' && !drafts.some(d => d.kind === 'bank' && d.question.id === q.id))
    .filter(q => !find.trim() || `${q.title ?? ''} ${q.body.prompt} ${q.topic ?? ''}`.toLowerCase().includes(find.trim().toLowerCase()));

  return (
    <div className="space-y-4 pb-6">
      <button onClick={onClose} className="inline-flex items-center gap-1 text-sm font-semibold text-primary"><ArrowLeft size={16} aria-hidden="true" /> Back to the tests</button>

      <Card className="space-y-5 p-6">
        <div>
          <h3 className="text-lg font-bold text-secondary">New test for {course.name}{series ? `, in “${series.title}”` : ''}</h3>
          <p className="text-sm text-gray-600">Three steps: name it, type the questions, press <strong>Give to students</strong>. Nothing else needs setting up.</p>
          {kept && <p className="mt-2 rounded-xl bg-sky-50 p-2.5 text-sm text-sky-900">We kept what you were typing last time. <button type="button" className="font-semibold underline" onClick={startFresh}>Start fresh instead</button></p>}
        </div>
        <div>
          <Label htmlFor="st-name" help="What students see in their list. Example: Week 3 quiz: loops">1. Test name</Label>
          <input id="st-name" className={cx(field, checked && !settings.title.trim() && 'border-red-400')} value={settings.title} maxLength={150} onChange={e => setSettings({ ...settings, title: e.target.value })} />
        </div>
        <fieldset>
          <legend className="text-sm font-semibold text-secondary">2. Practice or exam?</legend>
          <div className="mt-1.5 grid gap-2 sm:grid-cols-2">
            {([['PRACTICE', 'Practice', 'Students can try it 3 times and see their marks at once. Not counted for ranks.'],
               ['EXAM', 'Exam', 'One try. Leaving the page is recorded and the test is submitted after 5 times. Marks show when you release them.']] as const).map(([value, name, help]) => (
              <label key={value} className={cx('flex cursor-pointer items-start gap-2 rounded-xl border p-3 text-sm', settings.mode === value ? 'border-primary bg-orange-50' : 'border-gray-200')}>
                <input type="radio" name="st-mode" className="mt-1 accent-[#FF6A00]" checked={settings.mode === value}
                  onChange={() => setSettings({ ...settings, mode: value, attempts: value === 'EXAM' ? 1 : 3, closesAt: value === 'EXAM' ? settings.closesAt ?? fromLocalInput(quickDate(1, 21)) : null })} />
                <span><span className="font-semibold text-secondary">{name}</span><br /><span className="text-xs text-gray-600">{help}</span></span>
              </label>
            ))}
          </div>
        </fieldset>
        <div className="grid gap-5 md:grid-cols-2">
          <div>
            <Label htmlFor="st-min" help="For one try, in minutes.">3. Time allowed</Label>
            <div className="mb-2 flex flex-wrap gap-2">
              {[10, 20, 30, 45, 60, 90].map(m => (
                <button key={m} type="button" onClick={() => setSettings({ ...settings, minutes: m })}
                  className={cx('rounded-full border px-3 py-1.5 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary', settings.minutes === m ? 'border-primary bg-orange-50 text-primary' : 'border-gray-200 text-gray-700 hover:border-gray-400')}>{m} min</button>
              ))}
            </div>
            <input id="st-min" type="number" min={1} max={600} className={cx(field, 'max-w-32')} value={settings.minutes} onChange={e => setSettings({ ...settings, minutes: Math.max(1, Number(e.target.value) || 1) })} />
          </div>
          {!series && (
            <fieldset>
              <legend className="text-sm font-semibold text-secondary">4. Who is it for?</legend>
              <p className="mb-1.5 text-xs text-gray-500">Everyone in this course, or tick the batches that should get it.</p>
              <BatchPicker course={course} value={settings.batchIds} onChange={ids => setSettings({ ...settings, batchIds: ids })} idPrefix="st" />
            </fieldset>
          )}
          {exam && (
            <div>
              <Label htmlFor="st-close" help="After this nobody can start it, and it can be ranked.">{series ? '4' : '5'}. When does the exam close?</Label>
              <div className="mb-2 flex flex-wrap gap-2">
                {([['Today, 9 pm', quickDate(0, 21)], ['Tomorrow, 9 pm', quickDate(1, 21)], ['In 3 days', quickDate(3, 21)], ['In 1 week', quickDate(7, 21)]] as const).map(([label, value]) => (
                  <button key={label} type="button" onClick={() => setSettings({ ...settings, closesAt: fromLocalInput(value) })}
                    className={cx('rounded-full border px-3 py-1.5 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary', toLocalInput(settings.closesAt) === value ? 'border-primary bg-orange-50 text-primary' : 'border-gray-200 text-gray-700 hover:border-gray-400')}>{label}</button>
                ))}
              </div>
              <input id="st-close" type="datetime-local" className={cx(field, 'max-w-xs')} value={toLocalInput(settings.closesAt)} onChange={e => setSettings({ ...settings, closesAt: fromLocalInput(e.target.value) })} />
            </div>
          )}
        </div>
        {exam && (
          <label className={cx('flex cursor-pointer items-start gap-2 rounded-xl border p-3 text-sm', settings.strict ? 'border-primary bg-orange-50' : 'border-gray-200')}>
            <input type="checkbox" className="mt-1 accent-[#FF6A00]" checked={settings.strict} onChange={e => setSettings({ ...settings, strict: e.target.checked })} />
            <span><span className="font-semibold text-secondary">Strict exam: no copy-paste, and fullscreen</span><br />
              <span className="text-xs text-gray-600">Copy, cut, paste and right-click are switched off, and the exam fills the screen. Students read and accept all the rules before the timer starts.</span></span>
          </label>
        )}
        {exam && (
          <label className={cx('flex cursor-pointer items-start gap-2 rounded-xl border p-3 text-sm', settings.camera ? 'border-primary bg-orange-50' : 'border-gray-200')}>
            <input type="checkbox" className="mt-1 accent-[#FF6A00]" checked={settings.camera} onChange={e => setSettings({ ...settings, camera: e.target.checked })} />
            <span><span className="font-semibold text-secondary">Watch by camera</span><br />
              <span className="text-xs text-gray-600">A phone in the picture, a second person or an empty seat gives a warning with a photo, and counts towards the 5. A computer with no camera can still start and is shown to you as &ldquo;No camera&rdquo;.</span></span>
          </label>
        )}
      </Card>

      <div className="flex flex-wrap items-end justify-between gap-2">
        <h3 className="text-lg font-bold text-secondary">Questions <span className="text-sm font-normal text-gray-500">{drafts.length} added · {total} marks in all</span></h3>
      </div>

      {drafts.map((d, i) => (
        <Card key={d.uid} className="space-y-3 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="font-bold text-secondary">Question {i + 1} <span className="ml-1 text-sm font-normal text-gray-500">{KIND_NAME[d.kind]}</span></p>
            <div className="flex items-center gap-3">
              <label className="flex items-center gap-2 text-sm"><span className="text-gray-600">Marks</span>
                <input type="number" min={0.5} step={0.5} max={1000} aria-label={`Marks for question ${i + 1}`} className="w-20 rounded-xl border border-gray-200 px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
                  value={d.marks} onChange={e => patch(d.uid, { marks: Math.max(0.5, Number(e.target.value) || 0.5) })} /></label>
              <button type="button" className="inline-flex items-center gap-1 text-sm font-semibold text-red-700 underline" onClick={() => setDrafts(list => list.filter(x => x.uid !== d.uid))}><Trash2 size={14} aria-hidden="true" /> Remove</button>
            </div>
          </div>
          {d.kind === 'choice' && <ChoiceCard d={d} n={i + 1} set={p => patch(d.uid, p)} />}
          {d.kind === 'written' && <WrittenCard d={d} set={p => patch(d.uid, p)} />}
          {d.kind === 'code' && <CodeCard d={d} set={p => patch(d.uid, p)} courseId={course.id} languages={languages} />}
          {d.kind === 'sql' && <SqlCard d={d} set={p => patch(d.uid, p)} courseId={course.id} sets={sets} />}
          {d.kind === 'bank' && (
            <div className="rounded-xl bg-gray-50 p-3 text-sm">
              <p className="font-semibold text-secondary">{d.question.title || d.question.body.prompt.slice(0, 90)}</p>
              <p className="text-xs text-gray-600">{TYPE_LABEL[d.question.type]} · already in your question bank</p>
            </div>
          )}
          {checked && gaps[i] && <p className="rounded-xl border border-red-100 bg-red-50 p-2.5 text-sm text-red-800" role="alert">Not finished: {gaps[i]}</p>}
        </Card>
      ))}
      <div ref={listEnd} />

      <Card className="p-5">
        <p className="font-semibold text-secondary">{drafts.length === 0 ? 'Add the first question' : 'Add another question'}</p>
        <p className="mb-3 text-sm text-gray-600">Choose the kind. You can mix kinds in one test.</p>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {([
            ['choice', CircleDot, 'Choose the answer', 'Options with one or more correct. Marked by the portal.', true],
            ['written', PenLine, 'Written answer', 'The student types an answer. You mark it, or the portal does for one-word answers.', true],
            ['code', Code2, 'Write a program', 'The student writes code. The portal runs it and marks it.', labsOn],
            ['sql', Database, 'SQL query', 'The student writes a query on tables you choose. Marked by the portal.', sqlOn],
          ] as const).map(([kind, Icon, name, help, on]) => (
            <button key={kind} type="button" disabled={!on}
              onClick={() => add(kind === 'choice' ? { kind, uid: uid(), marks: 1, prompt: '', options: ['', '', '', ''], correct: [] }
                : kind === 'written' ? { kind, uid: uid(), marks: 5, prompt: '', accepted: '' }
                : kind === 'code' ? { kind, uid: uid(), marks: 10, prompt: '', language: languages.includes('python') ? 'python' : languages[0], solution: '', examples: [{ input: '', output: '' }, { input: '', output: '' }], workedFor: '' }
                : { kind, uid: uid(), marks: 5, prompt: '', setId: sets[0]?.id ?? 'own', own: null, query: '', orderMatters: false, tried: null, triedFor: '' })}
              className="flex items-start gap-3 rounded-xl border border-gray-200 p-3 text-left hover:border-primary hover:bg-orange-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:cursor-not-allowed disabled:opacity-50">
              <Icon size={20} className="mt-0.5 shrink-0 text-primary" aria-hidden="true" />
              <span><span className="flex items-center gap-1 font-semibold text-secondary"><Plus size={14} aria-hidden="true" /> {name}</span>
                <span className="text-xs text-gray-600">{on ? help : 'The code runner is off just now, so this kind cannot be added.'}</span></span>
            </button>
          ))}
        </div>
        <div className="mt-3">
          {picking ? (
            <div className="rounded-xl border border-gray-200 p-3">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-semibold text-secondary">Questions you have used before in {course.name}</p>
                <button type="button" className="text-sm font-semibold text-primary underline" onClick={() => setPicking(false)}>Close</button>
              </div>
              <input aria-label="Search the question bank" className={cx(field, 'mb-2 max-w-sm')} placeholder="Search" value={find} onChange={e => setFind(e.target.value)} />
              <div className="max-h-64 space-y-1 overflow-y-auto">
                {bank === null ? <p className="p-2 text-sm text-gray-500">Loading…</p> : shownBank.length === 0 ? <p className="p-2 text-sm text-gray-500">Nothing here yet. Questions you type in a test are kept here for next time.</p>
                  : shownBank.map(q => (
                    <button key={q.id} type="button" onClick={() => add({ kind: 'bank', uid: uid(), marks: q.defaultMarks, question: q })}
                      className="flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-sm hover:bg-gray-50">
                      <span className="truncate">{q.title || q.body.prompt.slice(0, 80)}</span><span className="shrink-0 text-xs text-gray-500">{TYPE_LABEL[q.type]}</span>
                    </button>
                  ))}
              </div>
            </div>
          ) : (
            <button type="button" className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary underline"
              onClick={() => { setPicking(true); if (bank === null) staffApi.questions(course.id).then(setBank).catch(() => setBank([])); }}>
              <FolderOpen size={15} aria-hidden="true" /> Or reuse a question from an earlier test
            </button>
          )}
        </div>
      </Card>

      <Card className="sticky bottom-3 z-10 flex flex-wrap items-center justify-between gap-3 border border-gray-200 p-4 shadow-lg">
        <div className="min-w-0 flex-1 text-sm">
          {problem ? <p className="text-red-800" role="alert">{problem}</p>
            : busy ? <p className="text-sky-900" role="status">Saving{drafts.some(d => d.kind === 'code' || d.kind === 'sql') ? ' and checking the programs and queries. This can take a minute; keep this page open.' : '…'}</p>
            : <p className="text-gray-600">{drafts.length} question{drafts.length === 1 ? '' : 's'} · {total} marks · {settings.minutes} minutes · {exam ? 'exam' : 'practice'}</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button tone="ghost" busy={busy === 'draft'} disabled={!!busy} onClick={() => give(false)}>Save for later</Button>
          <Button busy={busy === 'publish'} disabled={!!busy} onClick={() => give(true)}><Send size={15} aria-hidden="true" /> Give to students now</Button>
        </div>
      </Card>
      {onFullForm && <p className="text-center text-sm text-gray-500">Need sections, an opening date or strict fullscreen rules? <button type="button" className="font-semibold text-primary underline" onClick={onFullForm}>Use the full form</button></p>}
    </div>
  );
};

export default SimpleTest;
