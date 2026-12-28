import React from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { CodeKey, CodeSpec, DsKey, DsSpec, SqlKey, SqlSpec } from '../../../portal/api';
import { StaffDataset } from '../../../portal/staffApi';
import { Button, LANGUAGE_LABEL } from '../../../portal/ui';

const field = 'w-full rounded-xl border border-gray-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary';
const mono = `${field} font-mono`;
const ALL_LANGUAGES = ['python', 'cpp', 'java', 'javascript', 'c'];

export const blankCode = (): { spec: CodeSpec; key: CodeKey } => ({
  spec: { languages: ['python'], starter: {}, samples: [], constraints: '', timeLimitMs: 2000, memoryMb: 256 },
  key: { tests: [{ id: '1', input: '', expected: '', weight: 1, visible: true, group: '' }], compare: 'EXACT', tolerance: 0, reference: {}, maxSubmissions: 20 },
});

export const blankSql = (): { spec: SqlSpec; key: SqlKey } => ({
  spec: { mode: 'read', tables: null },
  key: { fixtures: [{ id: 'sample', name: 'Sample data', setup: '' }], reference: '', orderMatters: false, checkColumnNames: false, numericScale: 2, check: '' },
});

/** The grading side of a coding question: what runs, what is expected, and a solution that proves it. */
export const CodeFields: React.FC<{ spec: CodeSpec; codeKey: CodeKey; runnable: string[]; onSpec: (s: CodeSpec) => void; onKey: (k: CodeKey) => void }> = ({ spec, codeKey, runnable, onSpec, onKey }) => {
  const toggle = (l: string) => onSpec({ ...spec, languages: spec.languages.includes(l) ? spec.languages.filter(x => x !== l) : [...spec.languages, l] });
  const setTest = (i: number, patch: Partial<CodeKey['tests'][number]>) => onKey({ ...codeKey, tests: codeKey.tests.map((t, n) => n === i ? { ...t, ...patch } : t) });
  return (
    <div className="space-y-4">
      <fieldset><legend className="mb-1 text-sm text-gray-500">Languages students may use</legend>
        <div className="flex flex-wrap gap-3">{ALL_LANGUAGES.map(l => (
          <label key={l} className={`flex items-center gap-1.5 text-sm ${runnable.includes(l) ? '' : 'text-gray-400'}`}>
            <input type="checkbox" checked={spec.languages.includes(l)} disabled={!runnable.includes(l)} onChange={() => toggle(l)} className="accent-[#FF6A00]" /> {LANGUAGE_LABEL[l]}{runnable.includes(l) ? '' : ' (cannot run here)'}</label>))}</div>
      </fieldset>
      <div className="grid gap-4 sm:grid-cols-4">
        <label className="text-sm sm:col-span-2"><span className="mb-1 block text-gray-500">Constraints shown to students</span><input className={field} value={spec.constraints ?? ''} onChange={e => onSpec({ ...spec, constraints: e.target.value })} placeholder="1 ≤ n ≤ 10^9" /></label>
        <label className="text-sm"><span className="mb-1 block text-gray-500">Time limit per test (ms)</span><input type="number" min={200} max={10000} step={100} className={field} value={spec.timeLimitMs ?? 2000} onChange={e => onSpec({ ...spec, timeLimitMs: Number(e.target.value) })} /></label>
        <label className="text-sm"><span className="mb-1 block text-gray-500">Memory (MB)</span><input type="number" min={64} max={512} step={32} className={field} value={spec.memoryMb ?? 256} onChange={e => onSpec({ ...spec, memoryMb: Number(e.target.value) })} /></label>
      </div>
      {spec.languages.map(l => (
        <div key={l} className="grid gap-3 lg:grid-cols-2">
          <label className="text-sm"><span className="mb-1 block text-gray-500">Starting code for {LANGUAGE_LABEL[l]} (optional)</span>
            <textarea rows={4} spellCheck={false} className={mono} value={spec.starter?.[l] ?? ''} onChange={e => onSpec({ ...spec, starter: { ...(spec.starter ?? {}), [l]: e.target.value } })} /></label>
          <label className="text-sm"><span className="mb-1 block text-gray-500">Reference solution in {LANGUAGE_LABEL[l]} {Object.values(codeKey.reference).some(v => v?.trim()) ? '(optional)' : '(at least one language)'}</span>
            <textarea rows={4} spellCheck={false} className={mono} value={codeKey.reference[l] ?? ''} onChange={e => onKey({ ...codeKey, reference: { ...codeKey.reference, [l]: e.target.value } })} /></label>
        </div>
      ))}
      <div>
        <p className="mb-1 text-sm text-gray-500">Tests. A sample is shown to students with its input and output; the others are private and only report pass or fail.</p>
        <div className="space-y-2">
          {codeKey.tests.map((t, i) => (
            <div key={i} className="grid gap-2 rounded-xl border border-gray-200 p-3 sm:grid-cols-12">
              <label className="text-xs sm:col-span-4"><span className="mb-1 block text-gray-500">Input (stdin)</span><textarea rows={2} spellCheck={false} className={mono} value={t.input} onChange={e => setTest(i, { input: e.target.value })} /></label>
              <label className="text-xs sm:col-span-4"><span className="mb-1 block text-gray-500">Expected output</span><textarea rows={2} spellCheck={false} className={mono} value={t.expected} onChange={e => setTest(i, { expected: e.target.value })} /></label>
              <label className="text-xs sm:col-span-1"><span className="mb-1 block text-gray-500">Weight</span><input type="number" min={0.5} step={0.5} className={field} value={t.weight} onChange={e => setTest(i, { weight: Number(e.target.value) })} /></label>
              <label className="text-xs sm:col-span-2"><span className="mb-1 block text-gray-500">Group name</span><input className={field} value={t.group ?? ''} disabled={t.visible} placeholder="Speed" onChange={e => setTest(i, { group: e.target.value })} /></label>
              <div className="flex items-end justify-between gap-2 sm:col-span-1">
                <label className="flex items-center gap-1 text-xs"><input type="checkbox" checked={t.visible} onChange={e => setTest(i, { visible: e.target.checked })} className="accent-[#FF6A00]" /> Sample</label>
                <button type="button" aria-label={`Remove test ${i + 1}`} disabled={codeKey.tests.length <= 1} onClick={() => onKey({ ...codeKey, tests: codeKey.tests.filter((_, n) => n !== i) })} className="p-1 text-gray-400 hover:text-red-600 disabled:opacity-30"><Trash2 size={15} /></button>
              </div>
            </div>
          ))}
        </div>
        <Button tone="ghost" className="mt-2" onClick={() => onKey({ ...codeKey, tests: [...codeKey.tests, { id: String(Math.max(0, ...codeKey.tests.map(t => Number(t.id) || 0)) + 1), input: '', expected: '', weight: 1, visible: false, group: '' }] })}><Plus size={14} /> Add a test</Button>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <label className="text-sm"><span className="mb-1 block text-gray-500">Compare output</span>
          <select className={field} value={codeKey.compare} onChange={e => onKey({ ...codeKey, compare: e.target.value as CodeKey['compare'] })}>
            <option value="EXACT">Line by line (trailing spaces ignored)</option><option value="TOKENS">Word by word (any spacing)</option><option value="NUMERIC">Numbers within a tolerance</option>
          </select></label>
        {codeKey.compare === 'NUMERIC' && <label className="text-sm"><span className="mb-1 block text-gray-500">Tolerance</span><input type="number" step="any" min={0} className={field} value={codeKey.tolerance ?? 0} onChange={e => onKey({ ...codeKey, tolerance: Number(e.target.value) })} /></label>}
        <label className="text-sm"><span className="mb-1 block text-gray-500">Graded submissions allowed</span><input type="number" min={1} max={100} className={field} value={codeKey.maxSubmissions ?? 20} onChange={e => onKey({ ...codeKey, maxSubmissions: Number(e.target.value) })} /></label>
      </div>
    </div>
  );
};

const METRICS: Record<string, { id: string; label: string }[]> = {
  classification: [{ id: 'accuracy', label: 'Accuracy (higher is better)' }, { id: 'f1', label: 'F1 score (higher is better)' }, { id: 'roc_auc', label: 'ROC-AUC, from probabilities (higher is better)' }],
  regression: [{ id: 'rmse', label: 'RMSE (lower is better)' }, { id: 'mae', label: 'MAE (lower is better)' }, { id: 'r2', label: 'R² (higher is better)' }],
  clustering: [],
};
const CELL_BREAK = '\n# %%\n';

/** A data science question: which dataset, how the model is judged, and what the notebook starts with. */
export const DsFields: React.FC<{ spec: DsSpec | null | undefined; dsKey: DsKey | null | undefined; datasets: StaffDataset[]; onSpec: (s: DsSpec) => void; onKey: (k: DsKey) => void }> = ({ spec, dsKey, datasets, onSpec, onKey }) => {
  const chosen = datasets.find(d => d.id === spec?.datasetId);
  const s: DsSpec = spec ?? { datasetId: '', guided: true, starterCells: [], maxGraded: 10 };
  const k: DsKey = dsKey ?? { zeroAt: null, fullAt: null, rerun: true };
  const choose = (id: string) => {
    const d = datasets.find(x => x.id === id);
    const metric = d ? METRICS[d.task]?.[0]?.id ?? null : null;
    onSpec({ ...s, datasetId: id, target: d?.target ?? null, idColumn: d?.idColumn ?? null, task: d?.task ?? null, metric, higherIsBetter: metric ? !['rmse', 'mae'].includes(metric) : null });
  };
  return (
    <div className="space-y-4">
      {datasets.length === 0 && <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">The course chosen in the Course box (at the top) has no data file. Data files belong to one course: change the course, or add the file under More → Data projects. Tip: Data projects can make the whole project for you with “Give to students”, so you do not need this form.</p>}
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="text-sm"><span className="mb-1 block text-gray-500">Dataset</span>
          <select className={field} value={s.datasetId} onChange={e => choose(e.target.value)}><option value="">Choose…</option>
            {datasets.map(d => <option key={d.id} value={d.id}>{d.name} v{d.version} ({d.task}, {d.stats.rows} + {d.testRows} rows)</option>)}</select></label>
        {chosen && chosen.task !== 'clustering' && <label className="text-sm"><span className="mb-1 block text-gray-500">Judged by</span>
          <select className={field} value={s.metric ?? ''} onChange={e => onSpec({ ...s, metric: e.target.value, higherIsBetter: !['rmse', 'mae'].includes(e.target.value) })}>
            {(METRICS[chosen.task] ?? []).map(m => <option key={m.id} value={m.id}>{m.label}</option>)}</select></label>}
      </div>
      {chosen && chosen.task !== 'clustering' && (
        <div className="grid gap-4 sm:grid-cols-3">
          <label className="text-sm"><span className="mb-1 block text-gray-500">Score that earns no marks (a baseline)</span><input type="number" step="any" className={field} value={k.zeroAt ?? ''} onChange={e => onKey({ ...k, zeroAt: e.target.value === '' ? null : Number(e.target.value) })} /></label>
          <label className="text-sm"><span className="mb-1 block text-gray-500">Score that earns full marks</span><input type="number" step="any" className={field} value={k.fullAt ?? ''} onChange={e => onKey({ ...k, fullAt: e.target.value === '' ? null : Number(e.target.value) })} /></label>
          <label className="text-sm"><span className="mb-1 block text-gray-500">Graded submissions allowed</span><input type="number" min={1} max={50} className={field} value={s.maxGraded ?? 10} onChange={e => onSpec({ ...s, maxGraded: Number(e.target.value) })} /></label>
        </div>
      )}
      {chosen?.task === 'clustering' && <p className="text-sm text-gray-600">A clustering project has no answer column: the notebook is checked to run from the top, and you mark it by hand using the guide below.</p>}
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="accent-[#FF6A00]" checked={s.guided !== false} onChange={e => onSpec({ ...s, guided: e.target.checked })} /> Offer the guided model builder (turn off for an exam where students must write the code)</label>
      <label className="block text-sm"><span className="mb-1 block text-gray-500">Starter notebook. Separate cells with a line that says <code># %%</code>. <code>df</code> and <code>test</code> are already loaded.</span>
        <textarea rows={7} spellCheck={false} className={mono} value={(s.starterCells ?? []).join(CELL_BREAK)} onChange={e => onSpec({ ...s, starterCells: e.target.value.split(/\n# %%\n/) })} /></label>
    </div>
  );
};

/** The grading side of an SQL question: the data, the reference query, and how results are compared. */
export const SqlFields: React.FC<{ spec: SqlSpec; sqlKey: SqlKey; onSpec: (s: SqlSpec) => void; onKey: (k: SqlKey) => void }> = ({ spec, sqlKey, onSpec, onKey }) => {
  const setFixture = (i: number, patch: Partial<SqlKey['fixtures'][number]>) => onKey({ ...sqlKey, fixtures: sqlKey.fixtures.map((f, n) => n === i ? { ...f, ...patch } : f) });
  return (
    <div className="space-y-4">
      <label className="block text-sm"><span className="mb-1 block text-gray-500">Kind of exercise</span>
        <select className={`${field} max-w-md`} value={spec.mode} onChange={e => onSpec({ ...spec, mode: e.target.value as SqlSpec['mode'] })}>
          <option value="read">Write a query (read-only lab)</option><option value="write">Create or change tables (disposable lab)</option>
        </select></label>
      {sqlKey.fixtures.map((f, i) => (
        <div key={i} className="rounded-xl border border-gray-200 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-semibold text-secondary">{i === 0 ? 'Sample data: what students see and query' : `Hidden data ${i}: used only for grading`}</p>
            {i > 0 && <button type="button" onClick={() => onKey({ ...sqlKey, fixtures: sqlKey.fixtures.filter((_, n) => n !== i) })} className="text-sm text-red-600">Remove</button>}
          </div>
          <textarea rows={6} spellCheck={false} aria-label={i === 0 ? 'SQL that creates the sample data' : `SQL that creates hidden data ${i}`} className={`${mono} mt-2`} value={f.setup}
            placeholder={'create table customers (id int primary key, name text not null);\ninsert into customers values (1, \'Asha\');'} onChange={e => setFixture(i, { setup: e.target.value })} />
        </div>
      ))}
      <Button tone="ghost" onClick={() => onKey({ ...sqlKey, fixtures: [...sqlKey.fixtures, { id: `hidden${sqlKey.fixtures.length}`, name: `Hidden data ${sqlKey.fixtures.length}`, setup: sqlKey.fixtures[0]?.setup ?? '' }] })}>
        <Plus size={14} /> Add hidden data (starts as a copy; change it so a lucky query fails)</Button>
      <label className="block text-sm"><span className="mb-1 block text-gray-500">Reference {spec.mode === 'write' ? 'statements' : 'query'}. Any answer that gives the same result is marked right.</span>
        <textarea rows={4} spellCheck={false} className={mono} value={sqlKey.reference} onChange={e => onKey({ ...sqlKey, reference: e.target.value })} /></label>
      {spec.mode === 'write' && (
        <label className="block text-sm"><span className="mb-1 block text-gray-500">Check query: a SELECT that reads the tables afterwards. The student&apos;s result and the reference&apos;s are compared.</span>
          <textarea rows={2} spellCheck={false} className={mono} value={sqlKey.check ?? ''} placeholder="select id, status from orders order by id" onChange={e => onKey({ ...sqlKey, check: e.target.value })} /></label>
      )}
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
        <label className="flex items-center gap-2"><input type="checkbox" checked={sqlKey.orderMatters} onChange={e => onKey({ ...sqlKey, orderMatters: e.target.checked })} className="accent-[#FF6A00]" /> The order of rows matters (the question asks for ORDER BY)</label>
        <label className="flex items-center gap-2"><input type="checkbox" checked={sqlKey.checkColumnNames} onChange={e => onKey({ ...sqlKey, checkColumnNames: e.target.checked })} className="accent-[#FF6A00]" /> Column names must match</label>
        <label className="flex items-center gap-2">Compare numbers to <input type="number" min={0} max={10} className={`${field} w-20`} value={sqlKey.numericScale ?? 6} onChange={e => onKey({ ...sqlKey, numericScale: Number(e.target.value) })} /> decimal places</label>
      </div>
    </div>
  );
};
