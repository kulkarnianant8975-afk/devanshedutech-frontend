import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Play, Plus, RotateCw, Send, Square, Trash2, Wand2 } from 'lucide-react';
import { CellOutput, DatasetMeta, GradeResult, PaperQuestion, ResponseValue, SavedAnswer, portalApi, toPortalError } from '../api';
import { Button, Chip, METRIC_LABEL, cx } from '../ui';
import CodeEditor from './CodeEditor';
import DataViewer from './DataViewer';
import Split from './Split';
import { ALGORITHMS, GuidedChoice, guidedCode } from './guided';

interface Props {
  q: PaperQuestion;
  response: ResponseValue | null;
  saved?: SavedAnswer;
  onChange: (r: ResponseValue | null) => void;
  attemptId: string;
  lease: string;
  practice: boolean;
  available: boolean | null;
  flushNow: () => void;
}

/** One thing a cell produced. Text is shown as text, a table as cells, a chart as a PNG and nothing else. */
const Output: React.FC<{ o: CellOutput }> = ({ o }) => {
  if (o.type === 'image' && o.png && /^iVBORw0KGgo[A-Za-z0-9+/=]+$/.test(o.png)) {
    return <img src={`data:image/png;base64,${o.png}`} alt="Chart drawn by this cell" className="max-w-full rounded-lg border border-gray-200 bg-white" />;
  }
  if (o.type === 'table' && o.columns && o.rows) {
    return (
      <div className="overflow-auto rounded-lg border border-gray-200 bg-white">
        <table className="text-left text-xs">
          <thead className="bg-gray-100"><tr>{o.columns.map((c, i) => <th key={i} scope="col" className="whitespace-nowrap px-2 py-1 font-semibold">{c}</th>)}</tr></thead>
          <tbody>{o.rows.map((r, i) => <tr key={i} className="border-t border-gray-100">{r.map((v, j) => <td key={j} className={cx('whitespace-nowrap px-2 py-1 font-mono', j === 0 && 'text-gray-500')}>{v === null ? <span className="text-amber-700">NaN</span> : String(v)}</td>)}</tr>)}</tbody>
        </table>
        <p className="px-2 py-1 text-[11px] text-gray-500">{o.shape ? `${o.shape[0]} rows × ${o.shape[1]} columns` : ''}{o.truncated ? ' · first 50 shown' : ''}</p>
      </div>
    );
  }
  return <pre className={cx('overflow-x-auto whitespace-pre-wrap rounded-lg p-2 font-mono text-xs', o.stderr ? 'bg-amber-50 text-amber-900' : 'bg-white text-secondary')}>{o.text}</pre>;
};

interface CellState { running?: boolean; ok?: boolean; error?: string | null; outputs?: CellOutput[]; ran?: number; }

const Guided: React.FC<{ meta: DatasetMeta; onInsert: (code: string) => void; onClose: () => void }> = ({ meta, onInsert, onClose }) => {
  const task = (meta.task as GuidedChoice['task']) ?? 'classification';
  const features = meta.stats.fields.filter(f => f.name !== meta.target && f.name !== meta.idColumn);
  const [numeric, setNumeric] = useState(features.filter(f => f.type === 'number').map(f => f.name));
  const [categorical, setCategorical] = useState(features.filter(f => f.type === 'text' && f.unique <= 20).map(f => f.name));
  const options = Object.entries(ALGORITHMS).filter(([, a]) => a.task === task);
  const [algorithm, setAlgorithm] = useState(options[0]?.[0] ?? 'logistic');
  const [param, setParam] = useState(ALGORITHMS[options[0]?.[0] ?? 'logistic']?.param?.initial ?? 0);
  const [impute, setImpute] = useState<'median' | 'mean'>('median');
  const [scale, setScale] = useState(true);
  const [validation, setValidation] = useState<'holdout' | 'cv'>('holdout');
  const spec = ALGORITHMS[algorithm];
  const code = guidedCode({ task, target: meta.target ?? '', idColumn: meta.idColumn, numeric, categorical, impute, scale, algorithm, param, validation });
  const toggle = (name: string, isNumber: boolean) => {
    const [list, set] = isNumber ? [numeric, setNumeric] as const : [categorical, setCategorical] as const;
    set(list.includes(name) ? list.filter(x => x !== name) : [...list, name]);
  };
  const field = 'rounded-lg border border-gray-200 px-2 py-1.5 text-xs';
  return (
    <div className="rounded-xl border border-violet-200 bg-violet-50 p-3 text-sm">
      <div className="flex items-center justify-between"><p className="font-semibold text-secondary">Guided model builder</p><button className="text-xs text-gray-600 underline" onClick={onClose}>Close</button></div>
      <p className="text-xs text-gray-600">Pick the steps; the Python for them is written below and added to your notebook as a cell you can edit.</p>
      <div className="mt-2 grid gap-3 sm:grid-cols-2">
        <fieldset><legend className="text-xs font-semibold text-gray-600">{meta.target ? `Features used to predict ${meta.target}` : 'Features'}</legend>
          <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1">{features.map(f => {
            const isNumber = f.type === 'number';
            return <label key={f.name} className="flex items-center gap-1 text-xs"><input type="checkbox" className="accent-[#FF6A00]" checked={(isNumber ? numeric : categorical).includes(f.name)} onChange={() => toggle(f.name, isNumber)} /><span className="font-mono">{f.name}</span><span className="text-gray-400">{isNumber ? 'number' : 'category'}</span></label>;
          })}</div></fieldset>
        <div className="space-y-2">
          <label className="flex items-center justify-between gap-2 text-xs">Fill missing numbers with <select className={field} value={impute} onChange={e => setImpute(e.target.value as 'median' | 'mean')}><option value="median">the median</option><option value="mean">the mean</option></select></label>
          <label className="flex items-center gap-2 text-xs"><input type="checkbox" className="accent-[#FF6A00]" checked={scale} onChange={e => setScale(e.target.checked)} /> Scale numbers to the same range</label>
          <label className="flex items-center justify-between gap-2 text-xs">Algorithm <select className={field} value={algorithm} onChange={e => { setAlgorithm(e.target.value); setParam(ALGORITHMS[e.target.value].param?.initial ?? 0); }}>{options.map(([id, a]) => <option key={id} value={id}>{a.label}</option>)}</select></label>
          {spec?.param && <label className="flex items-center justify-between gap-2 text-xs">{spec.param.label} <input type="number" className={`${field} w-24`} min={spec.param.min} max={spec.param.max} value={param} onChange={e => setParam(Number(e.target.value))} /></label>}
          {task !== 'clustering' && <label className="flex items-center justify-between gap-2 text-xs">Check it with <select className={field} value={validation} onChange={e => setValidation(e.target.value as 'holdout' | 'cv')}><option value="holdout">a 20% hold-out</option><option value="cv">5-fold cross-validation</option></select></label>}
        </div>
      </div>
      <pre className="mt-2 max-h-48 overflow-auto rounded-lg bg-gray-900 p-2 font-mono text-[11px] text-gray-100" aria-label="The Python these choices write">{code}</pre>
      <div className="mt-2 flex justify-end"><Button className="min-h-9 px-3" disabled={numeric.length + categorical.length === 0} onClick={() => onInsert(code)}><Plus size={14} aria-hidden="true" /> Add as a cell and run</Button></div>
    </div>
  );
};

const DataStudio: React.FC<Props> = ({ q, response, saved, onChange, attemptId, lease, practice, available, flushNow }) => {
  const spec = q.body.ds;
  const cells = useMemo(() => response?.cells ?? spec?.starterCells ?? [''], [response?.cells, spec?.starterCells]);
  const [meta, setMeta] = useState<DatasetMeta | null>(null);
  const [problem, setProblem] = useState('');
  const [kernel, setKernel] = useState<'off' | 'starting' | 'ready'>('off');
  const [state, setState] = useState<Record<number, CellState>>({});
  const [busy, setBusy] = useState(false);
  const [guided, setGuided] = useState(false);
  const [graded, setGraded] = useState<GradeResult | null>(null);
  const [runs, setRuns] = useState<{ at: string; score: number | null; note: string }[]>([]);
  const counter = useRef(0);
  const kernelRef = useRef<'off' | 'starting' | 'ready'>('off');
  const cellsRef = useRef(cells);
  useEffect(() => { cellsRef.current = cells; }, [cells]);
  const submissions = graded?.submissions ?? saved?.submissions ?? 0;

  useEffect(() => { portalApi.dataset(attemptId, q.id).then(setMeta).catch(e => setProblem(toPortalError(e).message)); }, [attemptId, q.id]);

  const setCells = (next: string[]) => onChange({ cells: next });
  const setKernelState = (k: 'off' | 'starting' | 'ready') => { kernelRef.current = k; setKernel(k); };

  const ensureKernel = useCallback(async (): Promise<boolean> => {
    if (kernelRef.current === 'ready') return true;
    setKernelState('starting');
    try {
      const r = await portalApi.dsOpen(attemptId, lease, q.id);
      if (!r.ok) { setProblem(r.error ?? 'The Python environment did not start.'); setKernelState('off'); return false; }
      setKernelState('ready');
      return true;
    } catch (err) { setProblem(toPortalError(err).message); setKernelState('off'); return false; }
  }, [attemptId, lease, q.id]);

  const runCell = useCallback(async (i: number, code?: string): Promise<boolean> => {
    const source = code ?? cellsRef.current[i] ?? '';
    if (!source.trim()) return true;
    setProblem('');
    setState(s => ({ ...s, [i]: { ...s[i], running: true } }));
    if (!(await ensureKernel())) { setState(s => ({ ...s, [i]: { ...s[i], running: false } })); return false; }
    try {
      const r = await portalApi.dsExec(attemptId, lease, q.id, source);
      counter.current += 1;
      setState(s => ({ ...s, [i]: { running: false, ok: r.ok, error: r.error, outputs: r.outputs, ran: counter.current } }));
      if (r.gone) { setKernelState('off'); setProblem(r.error ?? 'The environment was restarted.'); }
      return r.ok;
    } catch (err) {
      setState(s => ({ ...s, [i]: { ...s[i], running: false } }));
      setProblem(toPortalError(err).message);
      return false;
    }
  }, [attemptId, lease, q.id, ensureKernel]);

  const runAll = async () => {
    setBusy(true);
    flushNow();
    for (let i = 0; i < cellsRef.current.length; i++) if (!(await runCell(i))) break;
    setBusy(false);
  };
  const restart = async () => {
    setKernelState('off'); setState({}); counter.current = 0; setProblem('');
    await ensureKernel();
  };
  const interrupt = () => portalApi.dsInterrupt(attemptId, lease, q.id).catch(() => undefined);
  const grade = async () => {
    setBusy(true); setProblem(''); flushNow();
    try {
      const g = await portalApi.gradeQuestion(attemptId, lease, q.id, { cells: cellsRef.current });
      setGraded(g);
      const f = g.feedback;
      setRuns(r => [{ at: g.submittedAt, score: f?.score ?? null, note: (f?.problems ?? [])[0] ?? (g.graded ? (f?.heldBack ? 'Ran cleanly; score held until release' : '') : g.message ?? '') }, ...r].slice(0, 12));
    } catch (err) { setProblem(toPortalError(err).message); } finally { setBusy(false); }
  };

  if (!spec) return <p className="text-sm text-red-700">This question has no dataset.</p>;

  const left = (
    <div className="flex h-full flex-col pr-1">
      <h1 className="whitespace-pre-wrap pb-2 text-base font-medium text-secondary" id="question-text">{q.body.prompt}</h1>
      <div className="min-h-0 flex-1">{meta ? <DataViewer attemptId={attemptId} questionId={q.id} meta={meta} /> : <p className="text-sm text-gray-500">Opening the data…</p>}</div>
    </div>
  );

  const right = (
    <div className="flex h-full flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white">
      <div className="flex flex-wrap items-center gap-2 border-b border-gray-200 px-3 py-2">
        <span className="text-sm font-semibold text-secondary">Notebook</span>
        <Chip tone={kernel === 'ready' ? 'green' : kernel === 'starting' ? 'amber' : 'gray'}>{kernel === 'ready' ? 'Python ready' : kernel === 'starting' ? 'Starting Python…' : 'Python not started'}</Chip>
        <Button tone="ghost" className="min-h-8 px-2 text-xs" disabled={busy || available === false} onClick={runAll}><Play size={13} aria-hidden="true" /> Run all</Button>
        <Button tone="ghost" className="min-h-8 px-2 text-xs" onClick={interrupt} disabled={kernel !== 'ready'}><Square size={12} aria-hidden="true" /> Interrupt</Button>
        <Button tone="ghost" className="min-h-8 px-2 text-xs" onClick={restart} disabled={available === false}><RotateCw size={13} aria-hidden="true" /> Restart</Button>
        {meta?.guided && <Button tone="ghost" className="min-h-8 px-2 text-xs" onClick={() => setGuided(g => !g)} aria-expanded={guided}><Wand2 size={13} aria-hidden="true" /> Guided builder</Button>}
        <Button tone="dark" className="ml-auto min-h-8 px-3 text-xs" busy={busy} disabled={busy} onClick={grade}><Send size={13} aria-hidden="true" /> Submit for grading</Button>
      </div>
      <div className="flex-1 space-y-3 overflow-auto bg-gray-50 p-3">
        {available === false && <p className="rounded-lg bg-amber-50 p-2 text-sm text-amber-900" role="alert">Running Python is not available right now. Your notebook is saved and will be graded.</p>}
        {problem && <p className="rounded-lg bg-red-50 p-2 text-sm text-red-800" role="alert">{problem}</p>}
        <p className="text-xs text-gray-600">
          <code>df</code> is the training data, <code>test</code> the rows to predict, and <code>reset_data()</code> puts <code>df</code> back as it was. pandas, NumPy, Matplotlib, seaborn and scikit-learn are installed.
          {spec.metric ? ` Finish with a table called predictions holding ${spec.idColumn} and ${spec.target}. When you submit, the whole notebook is run again from the top, so it must work in order.` : ''}
        </p>
        {guided && meta && <Guided meta={meta} onClose={() => setGuided(false)} onInsert={code => { const next = [...cells, code]; setCells(next); setGuided(false); window.setTimeout(() => runCell(next.length - 1, code), 50); }} />}
        {graded && (
          <div className="rounded-xl border border-gray-200 bg-white p-3 text-sm" aria-live="polite">
            <p className="font-semibold text-secondary">Recorded at {new Date(graded.submittedAt).toLocaleTimeString()} · submission {graded.submissions} of {graded.limit}</p>
            {!graded.graded && <p className="mt-1 text-amber-900">{graded.message}</p>}
            {graded.feedback?.problems?.map((p, i) => <p key={i} className="mt-1 rounded-lg bg-amber-50 p-2 text-amber-900">{p}</p>)}
            {practice && graded.feedback?.score != null && <p className="mt-1 font-semibold">{METRIC_LABEL[graded.feedback.metric ?? ''] ?? 'Score'} on the hidden rows: {graded.feedback.score} · marks {graded.awarded} of {graded.marks}</p>}
            {graded.feedback?.heldBack && graded.graded && !(graded.feedback.problems ?? []).length && <p className="mt-1 text-xs text-gray-500">The notebook ran from the top and its predictions were accepted. The score is shown when results are released.</p>}
          </div>
        )}
        {runs.length > 1 && (
          <table className="w-full rounded-xl bg-white text-left text-xs">
            <caption className="px-2 pt-2 text-left font-semibold text-secondary">Your submissions this session</caption>
            <tbody>{runs.map((r, i) => <tr key={i} className="border-t border-gray-100"><td className="px-2 py-1">{new Date(r.at).toLocaleTimeString()}</td><td className="px-2 py-1 font-semibold">{r.score ?? '–'}</td><td className="px-2 py-1 text-gray-600">{r.note}</td></tr>)}</tbody>
          </table>
        )}
        {cells.map((code, i) => {
          const st = state[i];
          return (
            <div key={i} className="overflow-hidden rounded-xl border border-gray-200 bg-white">
              <div className="flex items-center gap-2 border-b border-gray-100 bg-gray-50 px-2 py-1">
                <button type="button" onClick={() => { flushNow(); runCell(i); }} disabled={st?.running || available === false} aria-label={`Run cell ${i + 1}`}
                  className="inline-flex h-7 items-center gap-1 rounded-lg bg-secondary px-2 text-xs font-semibold text-white disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1">
                  <Play size={11} aria-hidden="true" /> {st?.running ? 'Running…' : 'Run'}</button>
                <span className="text-xs text-gray-500">Cell {i + 1}{st?.ran ? ` · run ${st.ran}` : ''}</span>
                <button type="button" aria-label={`Delete cell ${i + 1}`} onClick={() => { setCells(cells.filter((_, n) => n !== i)); setState({}); }} disabled={cells.length <= 1}
                  className="ml-auto rounded p-1 text-gray-400 hover:text-red-600 disabled:opacity-30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"><Trash2 size={13} /></button>
              </div>
              <CodeEditor value={code} onChange={text => setCells(cells.map((c, n) => n === i ? text : c))} language="python" fontSize={13} plain={false}
                label={`Python cell ${i + 1}`} height={`${Math.min(320, Math.max(64, (code.split('\n').length + 1) * 19))}px`} onRun={() => runCell(i)} />
              {(st?.outputs?.length || st?.error) ? (
                <div className="space-y-2 border-t border-gray-100 bg-gray-50 p-2" aria-live="polite">
                  {st.outputs?.map((o, n) => <Output key={n} o={o} />)}
                  {st.error && <pre className="overflow-x-auto whitespace-pre-wrap rounded-lg bg-red-50 p-2 font-mono text-xs text-red-800">{st.error}</pre>}
                </div>
              ) : null}
            </div>
          );
        })}
        <Button tone="ghost" className="min-h-8 px-3 text-xs" onClick={() => setCells([...cells, ''])}><Plus size={13} aria-hidden="true" /> Add a cell</Button>
        <p className="text-xs text-gray-500">{submissions > 0 ? `Submitted ${submissions} time${submissions === 1 ? '' : 's'}. ` : ''}Your most recent submission is the one marked; if you never submit, the notebook saved when the test ends is.</p>
      </div>
    </div>
  );

  return <Split left={left} right={right} initial={44} label="Resize the data and the notebook" />;
};

export default DataStudio;
