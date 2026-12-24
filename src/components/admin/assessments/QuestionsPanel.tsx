import React, { useCallback, useEffect, useState } from 'react';
import { Copy, Plus, Search, Trash2, Upload } from 'lucide-react';
import { QuestionType, toPortalError } from '../../../portal/api';
import { BankQuestion, QuestionInput, StaffCourse, StaffDataset, staffApi } from '../../../portal/staffApi';
import { Button, Card, Chip, Empty, ErrorNote, Spinner, TYPE_LABEL } from '../../../portal/ui';
import { useToast } from '../../../lib/toast';
import { CodeFields, DsFields, SqlFields, blankCode, blankSql } from './LabEditors';
import QuestionImport from './QuestionImport';

const TYPES: QuestionType[] = ['SINGLE_CHOICE', 'MULTIPLE_CHOICE', 'NUMERIC', 'SHORT_ANSWER', 'OUTPUT_PREDICTION', 'DEBUGGING', 'CASE_STUDY', 'MANUAL', 'CODING', 'SQL', 'DATA_SCIENCE'];
const field = 'w-full rounded-xl border border-gray-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary';

const blank = (courseId: string): QuestionInput => ({
  courseId, type: 'SINGLE_CHOICE', title: '', module: '', topic: '', tags: '', difficulty: 'MEDIUM', status: 'ACTIVE', defaultMarks: 1,
  body: { prompt: '', options: [{ id: 'a', text: '' }, { id: 'b', text: '' }], snippet: '', snippetLanguage: '', unit: '', passage: '' },
  key: { correct: [], value: null, tolerance: 0, accepted: [], explanation: '' },
});

/** Empty strings become nulls so an unused field is not stored as a version difference. */
const tidy = (q: QuestionInput): QuestionInput => {
  const choice = q.type === 'SINGLE_CHOICE' || q.type === 'MULTIPLE_CHOICE';
  const code = q.type === 'CODING' ? q.body.code ?? blankCode().spec : null;
  const codeKey = q.type === 'CODING' ? q.key?.code ?? blankCode().key : null;
  return {
    ...q,
    body: {
      prompt: q.body.prompt.trim(), options: choice ? q.body.options : null, snippet: q.body.snippet?.trim() ? q.body.snippet : null,
      snippetLanguage: q.body.snippet?.trim() ? q.body.snippetLanguage || null : null, unit: q.body.unit?.trim() || null, passage: q.body.passage?.trim() ? q.body.passage : null,
      // The examples in the question are the tests marked as samples, so the two can never disagree.
      code: code && codeKey ? { ...code, samples: codeKey.tests.filter(t => t.visible).map(t => ({ input: t.input, output: t.expected, explanation: null })) } : null,
      sql: q.type === 'SQL' ? q.body.sql ?? blankSql().spec : null, ds: q.type === 'DATA_SCIENCE' ? q.body.ds ?? null : null,
    },
    key: {
      code: codeKey ? { ...codeKey, reference: Object.fromEntries(Object.entries(codeKey.reference).filter(([l, v]) => code!.languages.includes(l) && v?.trim())) } : null,
      sql: q.type === 'SQL' ? q.key?.sql ?? blankSql().key : null, ds: q.type === 'DATA_SCIENCE' ? q.key?.ds ?? null : null,
      correct: choice ? q.key?.correct ?? [] : null,
      value: q.type === 'NUMERIC' ? q.key?.value ?? null : null,
      tolerance: q.type === 'NUMERIC' ? q.key?.tolerance ?? 0 : null,
      accepted: q.type === 'SHORT_ANSWER' || q.type === 'OUTPUT_PREDICTION' ? (q.key?.accepted ?? []).filter(a => a.trim() !== '') : null,
      caseSensitive: q.key?.caseSensitive ?? null, explanation: q.key?.explanation?.trim() || null, hint: q.key?.hint?.trim() || null, rubric: q.key?.rubric?.trim() || null,
    },
  };
};

const Editor: React.FC<{ initial: QuestionInput; id: string | null; runnable: string[]; datasets: StaffDataset[]; onClose: (saved: boolean) => void }> = ({ initial, id, runnable, datasets, onClose }) => {
  const toast = useToast();
  const [q, setQ] = useState<QuestionInput>(initial);
  const [busy, setBusy] = useState(false);
  const [check, setCheck] = useState('');
  const [savedId, setSavedId] = useState<string | null>(id);
  const choice = q.type === 'SINGLE_CHOICE' || q.type === 'MULTIPLE_CHOICE';
  const options = q.body.options ?? [];
  const correct = q.key?.correct ?? [];
  const setBody = (patch: Partial<QuestionInput['body']>) => setQ(x => ({ ...x, body: { ...x.body, ...patch } }));
  const setKey = (patch: Partial<NonNullable<QuestionInput['key']>>) => setQ(x => ({ ...x, key: { ...x.key, ...patch } }));

  const save = async (status: 'DRAFT' | 'ACTIVE') => {
    setBusy(true);
    try {
      const saved = await staffApi.saveQuestion(savedId, tidy({ ...q, status }));
      if (saved.lab && status === 'ACTIVE' && !saved.verified) {
        // Saved, but its own reference solution did not pass: say why and stay on the form.
        setCheck(saved.verifyNote ?? 'The check did not pass.');
        setSavedId(saved.id);
        toast.error('Saved, but the check did not pass. See the note at the bottom.');
        return;
      }
      toast.success(status === 'DRAFT' ? 'Saved as a draft.' : saved.lab ? 'Saved. The reference solution passes every test.' : 'Question saved.');
      onClose(true);
    } catch (err) { toast.error(toPortalError(err).message); } finally { setBusy(false); }
  };

  const toggleCorrect = (optionId: string) => {
    if (q.type === 'SINGLE_CHOICE') return setKey({ correct: [optionId] });
    setKey({ correct: correct.includes(optionId) ? correct.filter(c => c !== optionId) : [...correct, optionId] });
  };

  return (
    <Card className="p-6 space-y-4">
      <div className="flex items-center justify-between"><h3 className="text-lg font-bold text-secondary">{id ? 'Edit question' : 'New question'}</h3>
        <Button tone="ghost" onClick={() => onClose(false)}>Cancel</Button></div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <label className="text-sm"><span className="mb-1 block text-gray-500">Type</span>
          <select className={field} value={q.type} onChange={e => setQ({ ...q, type: e.target.value as QuestionType })}>{TYPES.map(t => <option key={t} value={t}>{TYPE_LABEL[t]}</option>)}</select></label>
        <label className="text-sm"><span className="mb-1 block text-gray-500">Short name</span><input className={field} value={q.title ?? ''} onChange={e => setQ({ ...q, title: e.target.value })} placeholder="List indexing" /></label>
        <label className="text-sm"><span className="mb-1 block text-gray-500">Topic</span><input className={field} value={q.topic ?? ''} onChange={e => setQ({ ...q, topic: e.target.value })} placeholder="Lists" /></label>
        <label className="text-sm"><span className="mb-1 block text-gray-500">Module</span><input className={field} value={q.module ?? ''} onChange={e => setQ({ ...q, module: e.target.value })} /></label>
        <label className="text-sm"><span className="mb-1 block text-gray-500">Difficulty</span>
          <select className={field} value={q.difficulty ?? 'MEDIUM'} onChange={e => setQ({ ...q, difficulty: e.target.value })}><option value="EASY">Easy</option><option value="MEDIUM">Medium</option><option value="HARD">Hard</option></select></label>
        <label className="text-sm"><span className="mb-1 block text-gray-500">Default marks</span><input type="number" min={0.5} step={0.5} className={field} value={q.defaultMarks} onChange={e => setQ({ ...q, defaultMarks: Number(e.target.value) })} /></label>
        <label className="text-sm sm:col-span-2"><span className="mb-1 block text-gray-500">Tags (comma separated)</span><input className={field} value={q.tags ?? ''} onChange={e => setQ({ ...q, tags: e.target.value })} /></label>
      </div>
      <label className="block text-sm"><span className="mb-1 block text-gray-500">Question</span>
        <textarea className={field} rows={3} value={q.body.prompt} onChange={e => setBody({ prompt: e.target.value })} /></label>
      {q.type === 'CASE_STUDY' && <label className="block text-sm"><span className="mb-1 block text-gray-500">Passage or case</span>
        <textarea className={field} rows={5} value={q.body.passage ?? ''} onChange={e => setBody({ passage: e.target.value })} /></label>}
      {q.type !== 'CODING' && q.type !== 'SQL' && q.type !== 'DATA_SCIENCE' && <label className="block text-sm"><span className="mb-1 block text-gray-500">Code shown with the question (optional)</span>
        <textarea className={`${field} font-mono`} rows={4} value={q.body.snippet ?? ''} onChange={e => setBody({ snippet: e.target.value })} spellCheck={false} /></label>}
      {q.type === 'CODING' && (
        <CodeFields spec={q.body.code ?? blankCode().spec} codeKey={q.key?.code ?? blankCode().key} runnable={runnable}
          onSpec={code => setBody({ code })} onKey={code => setKey({ code })} />
      )}
      {q.type === 'DATA_SCIENCE' && (
        <DsFields spec={q.body.ds} dsKey={q.key?.ds} datasets={datasets} onSpec={ds => setBody({ ds })} onKey={ds => setKey({ ds })} />
      )}
      {q.type === 'SQL' && (
        <SqlFields spec={q.body.sql ?? blankSql().spec} sqlKey={q.key?.sql ?? blankSql().key} onSpec={sql => setBody({ sql })} onKey={sql => setKey({ sql })} />
      )}

      {choice && (
        <fieldset className="space-y-2">
          <legend className="text-sm text-gray-500">Options. Tick the correct {q.type === 'SINGLE_CHOICE' ? 'one' : 'ones'}.</legend>
          {options.map((o, i) => (
            <div key={o.id} className="flex items-center gap-2">
              <input type={q.type === 'SINGLE_CHOICE' ? 'radio' : 'checkbox'} name="correct" checked={correct.includes(o.id)} onChange={() => toggleCorrect(o.id)}
                aria-label={`Option ${i + 1} is correct`} className="h-4 w-4 accent-[#FF6A00]" />
              <input className={field} value={o.text} placeholder={`Option ${i + 1}`}
                onChange={e => setBody({ options: options.map(x => x.id === o.id ? { ...x, text: e.target.value } : x) })} />
              <button type="button" aria-label={`Remove option ${i + 1}`} disabled={options.length <= 2}
                onClick={() => { setBody({ options: options.filter(x => x.id !== o.id) }); setKey({ correct: correct.filter(c => c !== o.id) }); }}
                className="rounded-lg p-2 text-gray-400 hover:text-red-600 disabled:opacity-30"><Trash2 size={16} /></button>
            </div>
          ))}
          <Button tone="ghost" onClick={() => {
            const next = 'abcdefghij'.split('').find(l => !options.some(o => o.id === l)) ?? `o${options.length + 1}`;
            setBody({ options: [...options, { id: next, text: '' }] });
          }}><Plus size={14} /> Add option</Button>
        </fieldset>
      )}
      {q.type === 'NUMERIC' && (
        <div className="grid gap-4 sm:grid-cols-3">
          <label className="text-sm"><span className="mb-1 block text-gray-500">Correct number</span><input type="number" step="any" className={field} value={q.key?.value ?? ''} onChange={e => setKey({ value: e.target.value === '' ? null : Number(e.target.value) })} /></label>
          <label className="text-sm"><span className="mb-1 block text-gray-500">Accept within ±</span><input type="number" step="any" min={0} className={field} value={q.key?.tolerance ?? 0} onChange={e => setKey({ tolerance: Number(e.target.value) })} /></label>
          <label className="text-sm"><span className="mb-1 block text-gray-500">Unit shown (optional)</span><input className={field} value={q.body.unit ?? ''} onChange={e => setBody({ unit: e.target.value })} /></label>
        </div>
      )}
      {(q.type === 'SHORT_ANSWER' || q.type === 'OUTPUT_PREDICTION') && (
        <label className="block text-sm"><span className="mb-1 block text-gray-500">
          {q.type === 'OUTPUT_PREDICTION' ? 'Expected output, exactly as printed' : 'Accepted answers, one per line. Leave empty to mark by hand.'}</span>
          <textarea className={`${field} font-mono`} rows={3} spellCheck={false}
            value={q.type === 'OUTPUT_PREDICTION' ? (q.key?.accepted?.[0] ?? '') : (q.key?.accepted ?? []).join('\n')}
            onChange={e => setKey({ accepted: q.type === 'OUTPUT_PREDICTION' ? [e.target.value] : e.target.value.split('\n') })} /></label>
      )}
      {(q.type === 'DEBUGGING' || q.type === 'CASE_STUDY' || q.type === 'MANUAL') && (
        <label className="block text-sm"><span className="mb-1 block text-gray-500">Marking guide (only markers see this)</span>
          <textarea className={field} rows={2} value={q.key?.rubric ?? ''} onChange={e => setKey({ rubric: e.target.value })} /></label>
      )}
      <label className="block text-sm"><span className="mb-1 block text-gray-500">Explanation shown with the result (optional)</span>
        <textarea className={field} rows={2} value={q.key?.explanation ?? ''} onChange={e => setKey({ explanation: e.target.value })} /></label>
      <label className="block text-sm"><span className="mb-1 block text-gray-500">Hint (optional). A student can ask for it in practice only, never in an exam.</span>
        <input className={field} value={q.key?.hint ?? ''} onChange={e => setKey({ hint: e.target.value })} /></label>
      {q.type === 'DATA_SCIENCE' && <p className="rounded-xl bg-gray-50 p-3 text-sm text-gray-700">When you save, the starter notebook is run in the sandbox to check it works from the top.</p>}
      {(q.type === 'CODING' || q.type === 'SQL') && (
        <p className="rounded-xl bg-gray-50 p-3 text-sm text-gray-700">When you save, the reference solution is run in the code runner against every test. The question can go in a published test only once that passes. This takes a few seconds.</p>
      )}
      {check && <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-900" role="alert"><p className="font-semibold">The check did not pass</p><p className="mt-1 whitespace-pre-wrap">{check}</p></div>}
      <div className="flex justify-end gap-3">
        <Button tone="ghost" busy={busy} onClick={() => save('DRAFT')}>Save as draft</Button>
        <Button busy={busy} onClick={() => save('ACTIVE')}>{q.type === 'CODING' || q.type === 'SQL' || q.type === 'DATA_SCIENCE' ? 'Save and check' : 'Save question'}</Button>
      </div>
    </Card>
  );
};

const QuestionsPanel: React.FC<{ course: StaffCourse; canManage: boolean; runnable: string[] }> = ({ course, canManage, runnable }) => {
  const toast = useToast();
  const [list, setList] = useState<BankQuestion[] | null>(null);
  const [error, setError] = useState('');
  const [q, setQ] = useState('');
  const [type, setType] = useState('');
  const [editing, setEditing] = useState<{ id: string | null; value: QuestionInput } | null>(null);
  const [datasets, setDatasets] = useState<StaffDataset[]>([]);
  const [importing, setImporting] = useState(false);
  useEffect(() => { staffApi.datasets(course.id).then(setDatasets).catch(() => setDatasets([])); }, [course.id]);

  const load = useCallback(async () => {
    try { setList(await staffApi.questions(course.id, q || undefined, type || undefined)); setError(''); }
    catch (err) { setError(toPortalError(err).message); }
  }, [course.id, q, type]);
  useEffect(() => { const t = window.setTimeout(load, 250); return () => window.clearTimeout(t); }, [load]);

  if (editing) return <Editor id={editing.id} initial={editing.value} runnable={runnable} datasets={datasets} onClose={saved => { setEditing(null); if (saved) load(); }} />;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-52">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" aria-hidden="true" />
          <input aria-label="Search questions" value={q} onChange={e => setQ(e.target.value)} placeholder="Search by name, topic, tag or wording" className={`${field} pl-9`} />
        </div>
        <select aria-label="Question type" value={type} onChange={e => setType(e.target.value)} className={`${field} w-auto`}>
          <option value="">Every type</option>{TYPES.map(t => <option key={t} value={t}>{TYPE_LABEL[t]}</option>)}
        </select>
        {canManage && <Button tone="ghost" onClick={() => setImporting(true)}><Upload size={16} aria-hidden="true" /> Import from a file</Button>}
        {canManage && <Button onClick={() => setEditing({ id: null, value: blank(course.id) })}><Plus size={16} /> New question</Button>}
      </div>
      {importing && <QuestionImport course={course} onClose={imported => { setImporting(false); if (imported) load(); }} />}
      {error && <ErrorNote onRetry={load}>{error}</ErrorNote>}
      {!list ? <Spinner /> : list.length === 0 ? <Empty title="No questions yet">Write the first question for {course.name}.</Empty> : (
        <Card className="divide-y divide-gray-100">
          {list.map(x => (
            <div key={x.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
              <div className="min-w-0">
                <p className="font-semibold text-secondary truncate">{x.title || x.body.prompt.slice(0, 70)}</p>
                <p className="text-xs text-gray-500 truncate">{TYPE_LABEL[x.type]} · {x.topic || 'No topic'} · {x.defaultMarks} mark{x.defaultMarks === 1 ? '' : 's'} · version {x.version}</p>
              </div>
              <div className="flex items-center gap-2">
                {x.status !== 'ACTIVE' && <Chip tone={x.status === 'DRAFT' ? 'amber' : 'gray'}>{x.status === 'DRAFT' ? 'Draft' : 'Archived'}</Chip>}
                {x.lab && x.status === 'ACTIVE' && (x.verified ? <Chip tone="green">Checked</Chip> : <Chip tone="red">Check failed</Chip>)}
                {x.lab && !x.verified && canManage && <Button tone="ghost" onClick={async () => { try { const r = await staffApi.verifyQuestion(x.id); if (r.verified) toast.success('The check passes.'); else toast.error(r.verifyNote ?? 'The check did not pass.'); load(); } catch (err) { toast.error(toPortalError(err).message); } }}>Check again</Button>}
                {canManage && <>
                  <Button tone="ghost" onClick={() => setEditing({ id: x.id, value: { ...blank(course.id), ...x, key: { ...blank(course.id).key, ...(x.key ?? {}) }, body: { ...blank(course.id).body, ...x.body, options: x.body.options ?? blank(course.id).body.options } } })}>Edit</Button>
                  <button aria-label="Duplicate question" className="rounded-lg p-2 text-gray-400 hover:text-secondary"
                    onClick={async () => { try { await staffApi.duplicateQuestion(x.id); toast.success('Copied as a draft.'); load(); } catch (err) { toast.error(toPortalError(err).message); } }}><Copy size={16} /></button>
                </>}
              </div>
            </div>
          ))}
        </Card>
      )}
    </div>
  );
};

export default QuestionsPanel;
