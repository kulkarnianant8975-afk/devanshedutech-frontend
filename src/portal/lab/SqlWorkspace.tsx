import React, { useEffect, useState } from 'react';
import { Database, History, KeyRound, Link2, Play, RotateCcw, Send } from 'lucide-react';
import { GradeResult, LabApi, PaperQuestion, ResponseValue, SavedAnswer, SqlRunResult, SqlTable, portalApi, toPortalError } from '../api';
import { Button, Chip, cx } from '../ui';
import CodeEditor from './CodeEditor';
import Split from './Split';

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
  api?: LabApi;
  arena?: boolean;
  onGraded?: (g: GradeResult) => void;
}

/** NULL and an empty string look the same in a plain table. Here they never do. */
export const Cell: React.FC<{ value: string | null }> = ({ value }) =>
  value === null ? <span className="rounded bg-gray-200 px-1.5 py-0.5 font-mono text-[11px] font-semibold uppercase text-gray-600">null</span>
    : value === '' ? <span className="rounded border border-dashed border-gray-300 px-1.5 py-0.5 font-mono text-[11px] text-gray-500" title="An empty string, not NULL">empty text</span>
    : <span className="whitespace-pre-wrap">{value}</span>;

export const ResultGrid: React.FC<{ result: SqlRunResult }> = ({ result }) => {
  const [page, setPage] = useState(0);
  const size = 25;
  const rows = result.rows ?? [];
  const pages = Math.max(1, Math.ceil(rows.length / size));
  const shown = rows.slice(page * size, page * size + size);
  if (!result.ok) {
    const e = result.error;
    return (
      <div className="rounded-xl bg-red-50 p-3 text-sm text-red-900" role="alert">
        <p className="font-semibold">{e?.line ? `Line ${e.line}, column ${e.column}: ` : ''}{e?.message ?? 'The query failed.'}</p>
        {e?.detail && <p className="mt-1">{e.detail}</p>}
        {e?.hint && <p className="mt-1 text-red-800">Hint: {e.hint}</p>}
      </div>
    );
  }
  if (!result.columns?.length) return <p className="text-sm text-gray-700">{result.command ?? 'Done.'} · {result.timeMs} ms</p>;
  return (
    <div>
      <p className="mb-2 text-xs text-gray-600">
        {result.rowCount} row{result.rowCount === 1 ? '' : 's'} · {result.timeMs} ms
        {result.truncated && <span className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 font-semibold text-amber-900">Only the first {result.rowCount} are shown. Grading uses every row.</span>}
      </p>
      <div className="overflow-auto rounded-xl border border-gray-200 bg-white">
        <table className="w-full text-left text-sm">
          <caption className="sr-only">Query result</caption>
          <thead className="sticky top-0 bg-gray-100"><tr>{result.columns.map((c, i) => <th key={i} scope="col" className="whitespace-nowrap px-3 py-1.5 font-semibold text-secondary">{c.name}<span className="ml-1 font-normal text-gray-500">{c.type}</span></th>)}</tr></thead>
          <tbody>{shown.map((r, i) => <tr key={i} className="border-t border-gray-100">{r.map((v, j) => <td key={j} className="px-3 py-1.5 font-mono text-xs"><Cell value={v} /></td>)}</tr>)}</tbody>
        </table>
      </div>
      {pages > 1 && (
        <div className="mt-2 flex items-center gap-2 text-xs">
          <Button tone="ghost" className="min-h-8 px-3" disabled={page === 0} onClick={() => setPage(p => p - 1)}>Previous</Button>
          <span>Page {page + 1} of {pages}</span>
          <Button tone="ghost" className="min-h-8 px-3" disabled={page >= pages - 1} onClick={() => setPage(p => p + 1)}>Next</Button>
        </div>
      )}
    </div>
  );
};

const SchemaExplorer: React.FC<{ tables: SqlTable[] }> = ({ tables }) => {
  const [open, setOpen] = useState<string | null>(tables[0]?.name ?? null);
  const links = tables.flatMap(t => t.foreignKeys.map(f => ({ from: `${t.name}.${f.column}`, to: `${f.refTable}.${f.refColumn}` })));
  return (
    <section aria-labelledby="schema-title">
      <h2 id="schema-title" className="flex items-center gap-2 text-sm font-bold text-secondary"><Database size={15} className="text-primary" aria-hidden="true" /> Tables</h2>
      <ul className="mt-2 space-y-2">
        {tables.map(t => (
          <li key={t.name} className="rounded-xl border border-gray-200">
            <button type="button" aria-expanded={open === t.name} onClick={() => setOpen(open === t.name ? null : t.name)}
              className="flex w-full items-center justify-between px-3 py-2 text-left text-sm font-semibold text-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
              <span className="font-mono">{t.name}</span><span className="text-xs font-normal text-gray-500">{t.rowCount} rows</span>
            </button>
            {open === t.name && (
              <div className="border-t border-gray-100 px-3 py-2">
                <table className="w-full text-xs">
                  <caption className="sr-only">Columns of {t.name}</caption>
                  <tbody>{t.columns.map(c => {
                    const fk = t.foreignKeys.find(f => f.column === c.name);
                    return (
                      <tr key={c.name}>
                        <th scope="row" className="py-0.5 pr-2 text-left font-mono font-medium text-secondary">
                          {c.primaryKey && <KeyRound size={11} className="mr-1 inline text-amber-600" aria-label="Primary key" />}
                          {fk && <Link2 size={11} className="mr-1 inline text-sky-600" aria-label="Foreign key" />}{c.name}</th>
                        <td className="py-0.5 pr-2 font-mono text-gray-600">{c.type}{c.nullable ? '' : ' · not null'}</td>
                        <td className="py-0.5 text-gray-500">{c.primaryKey ? 'primary key' : ''}{fk ? `→ ${fk.refTable}.${fk.refColumn}` : ''}</td>
                      </tr>
                    );
                  })}</tbody>
                </table>
                <p className="mt-2 text-[11px] font-semibold uppercase tracking-wide text-gray-500">First rows</p>
                <div className="overflow-x-auto"><table className="text-xs">
                  <thead><tr>{t.sampleColumns.map(c => <th key={c} scope="col" className="pr-3 text-left font-mono font-medium text-gray-500">{c}</th>)}</tr></thead>
                  <tbody>{t.sampleRows.map((r, i) => <tr key={i}>{r.map((v, j) => <td key={j} className="pr-3 font-mono"><Cell value={v} /></td>)}</tr>)}</tbody>
                </table></div>
              </div>
            )}
          </li>
        ))}
      </ul>
      {links.length > 0 && (
        <div className="mt-3">
          <h3 className="text-xs font-bold uppercase tracking-wide text-gray-500">How the tables connect</h3>
          <ul className="mt-1 space-y-1 text-xs">{links.map(l => <li key={l.from} className="font-mono"><span className="text-sky-700">{l.from}</span> → <span className="text-amber-700">{l.to}</span></li>)}</ul>
        </div>
      )}
    </section>
  );
};

const SqlWorkspace: React.FC<Props> = ({ q, response, saved, onChange, attemptId, lease, practice, available, flushNow, api, arena, onGraded }) => {
  const spec = q.body.sql ?? { mode: 'read' as const, tables: [] };
  const sql = response?.text ?? '';
  const historyKey = `portal-sql:${attemptId}:${q.id}`;
  const [result, setResult] = useState<SqlRunResult | null>(null);
  const [graded, setGraded] = useState<GradeResult | null>(null);
  const [busy, setBusy] = useState<'' | 'run' | 'grade' | 'reset'>('');
  const [problem, setProblem] = useState('');
  const [fontSize, setFontSize] = useState(14);
  const [plain, setPlain] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [history, setHistory] = useState<string[]>(() => { try { return JSON.parse(sessionStorage.getItem(historyKey) ?? '[]'); } catch { return []; } });
  const submissions = graded?.submissions ?? saved?.submissions ?? 0;

  // History belongs to this attempt and this tab; it is gone when the attempt is.
  useEffect(() => { try { sessionStorage.setItem(historyKey, JSON.stringify(history.slice(0, 30))); } catch { /* private mode */ } }, [history, historyKey]);

  const run = async () => {
    if (!sql.trim()) return;
    setBusy('run'); setProblem(''); flushNow();
    try {
      setResult(api ? await api.runSql(sql) : await portalApi.runSql(attemptId, lease, q.id, sql));
      setHistory(h => [sql, ...h.filter(x => x !== sql)].slice(0, 30));
    } catch (err) { setProblem(toPortalError(err).message); } finally { setBusy(''); }
  };
  const reset = async () => {
    if (!window.confirm('Reset the lab? The tables go back to how they started. Your query text is kept.')) return;
    setBusy('reset'); setProblem('');
    try { if (api) await api.runSql('', true); else await portalApi.runSql(attemptId, lease, q.id, '', true); setResult(null); } catch (err) { setProblem(toPortalError(err).message); } finally { setBusy(''); }
  };
  const grade = async () => {
    setBusy('grade'); setProblem(''); flushNow();
    try { const g = api ? await api.grade({ text: sql }) : await portalApi.gradeQuestion(attemptId, lease, q.id, { text: sql }); setGraded(g); onGraded?.(g); } catch (err) { setProblem(toPortalError(err).message); } finally { setBusy(''); }
  };

  const left = (
    <div className="space-y-4 pr-1">
      <h1 className="whitespace-pre-wrap text-lg font-medium text-secondary" id="question-text">{q.body.prompt}</h1>
      <p className="text-sm text-gray-600">
        PostgreSQL. {spec.mode === 'write' ? 'This lab is yours alone: you can create and change tables, and Reset Lab puts everything back.' : 'This lab is read-only: write one SELECT.'}
        {' '}Your answer is checked by its result on this data and on other data you cannot see, so any query that gives the right rows is right.
      </p>
      <SchemaExplorer tables={spec.tables ?? []} />
      {arena ? (
        <div className="rounded-xl bg-orange-50 p-3 text-sm text-gray-800">
          <p className="font-semibold text-secondary">How it is judged</p>
          <p><strong>Submit</strong> compares your rows with the right answer on this data and on a second set you cannot see. Both must match for the points. Submit as often as you like.</p>
        </div>
      ) : (
        <div className="rounded-xl bg-orange-50 p-3 text-sm text-gray-800">
          <p className="font-semibold text-secondary">What gets marked</p>
          <p><strong>Submit</strong> marks this question only. Your most recent submission counts; if you never submit, the query saved when the test ends is marked.
            {submissions > 0 ? ` Submitted ${submissions} time${submissions === 1 ? '' : 's'} so far.` : ''}</p>
        </div>
      )}
    </div>
  );

  const right = (
    <div className="flex h-full flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white">
      <div className="flex flex-wrap items-center gap-2 border-b border-gray-200 px-3 py-2">
        <span className="text-sm font-semibold text-secondary">SQL editor</span>
        <div className="flex items-center gap-1" role="group" aria-label="Editor text size">
          <button type="button" onClick={() => setFontSize(s => Math.max(11, s - 1))} aria-label="Smaller text" className="h-8 w-8 rounded-lg border border-gray-200 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">A−</button>
          <button type="button" onClick={() => setFontSize(s => Math.min(24, s + 1))} aria-label="Larger text" className="h-8 w-8 rounded-lg border border-gray-200 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">A+</button>
        </div>
        <label className="flex items-center gap-1.5 text-xs text-gray-600"><input type="checkbox" checked={plain} onChange={e => setPlain(e.target.checked)} className="accent-[#FF6A00]" /> Plain text editor</label>
        <button type="button" aria-expanded={showHistory} onClick={() => setShowHistory(s => !s)} className="ml-auto inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-semibold text-gray-600 hover:text-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
          <History size={13} aria-hidden="true" /> History ({history.length})</button>
      </div>
      {showHistory && (
        <ul className="max-h-36 overflow-y-auto border-b border-gray-200 bg-gray-50 p-2 text-xs" aria-label="Queries you have run in this attempt">
          {history.length === 0 && <li className="p-1 text-gray-500">Queries you run appear here.</li>}
          {history.map((h, i) => <li key={i}><button type="button" onClick={() => { onChange({ text: h }); setShowHistory(false); }}
            className="block w-full truncate rounded px-2 py-1 text-left font-mono hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">{h.replace(/\s+/g, ' ')}</button></li>)}
        </ul>
      )}
      <div className="h-40 shrink-0 overflow-hidden border-b border-gray-200 lg:h-52">
        <CodeEditor value={sql} onChange={text => onChange(text ? { text } : null)} language="sql" fontSize={fontSize} plain={plain} label="SQL editor" onRun={run} />
      </div>
      <div className="flex flex-wrap items-center gap-2 border-b border-gray-200 px-3 py-2">
        <Button tone="ghost" className="min-h-9 px-3" busy={busy === 'run'} disabled={!!busy || !sql.trim() || available === false} onClick={run}><Play size={14} aria-hidden="true" /> Run query</Button>
        <Button tone="ghost" className="min-h-9 px-3" busy={busy === 'reset'} disabled={!!busy || available === false} onClick={reset}><RotateCcw size={14} aria-hidden="true" /> Reset lab</Button>
        <span className="text-xs text-gray-500">Ctrl + Enter runs</span>
        <Button tone="dark" className="ml-auto min-h-9 px-3" busy={busy === 'grade'} disabled={!!busy || !sql.trim()} onClick={grade}><Send size={14} aria-hidden="true" /> Submit</Button>
      </div>
      <div className="flex-1 overflow-auto bg-gray-50 p-3" aria-live="polite">
        {available === false && <p className="mb-2 rounded-lg bg-amber-50 p-2 text-sm text-amber-900" role="alert">The SQL lab is not available right now. Your query is saved and will be marked.</p>}
        {problem && <p className="mb-2 rounded-lg bg-red-50 p-2 text-sm text-red-800" role="alert">{problem}</p>}
        {graded && (
          <div className="mb-3 rounded-xl border border-gray-200 bg-white p-3 text-sm">
            {arena
              ? <p className="flex flex-wrap items-center gap-2 font-semibold text-secondary"><Chip tone={graded.verdict === 'ACCEPTED' ? 'green' : 'red'}>{graded.verdict === 'ACCEPTED' ? 'Solved' : 'Not yet'}</Chip> {graded.awarded} of {graded.marks} points</p>
              : <p className="font-semibold text-secondary">Recorded at {new Date(graded.submittedAt).toLocaleTimeString()} · submission {graded.submissions} of {graded.limit}</p>}
            {!graded.graded && <p className="mt-1 text-amber-900">{graded.message}</p>}
            {graded.feedback?.fixtures?.map(f => (
              <p key={f.fixture} className="mt-1 flex flex-wrap items-center gap-2">
                <Chip tone={f.outcome === 'MATCH' || f.outcome === 'RAN' ? 'green' : f.outcome === 'UNDECIDED' ? 'amber' : 'red'}>
                  {f.outcome === 'MATCH' ? 'Correct' : f.outcome === 'RAN' ? 'Ran without errors' : f.outcome === 'ERROR' ? 'Error' : f.outcome === 'UNDECIDED' ? 'Needs a person' : 'Not the expected result'}</Chip>
                <span>{f.fixture}{f.reason ? `: ${f.reason}` : ''}</span></p>
            ))}
            {practice && !arena && graded.awarded != null && <p className="mt-1 font-semibold">Marks: {graded.awarded} of {graded.marks}</p>}
            {graded.feedback?.heldBack && <p className="mt-1 text-xs text-gray-500">Whether the rows are right is shown when results are released.</p>}
          </div>
        )}
        {result ? <ResultGrid result={result} /> : <p className={cx('text-sm text-gray-500', graded && 'mt-2')}>Run a query to see its rows here.</p>}
      </div>
    </div>
  );

  return <Split left={left} right={right} initial={38} label="Resize the tables and the editor" />;
};

export default SqlWorkspace;
