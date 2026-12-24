import React, { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Search } from 'lucide-react';
import { ColumnStats, DatasetMeta, DatasetPage, portalApi, toPortalError } from '../api';
import { Button, METRIC_LABEL, cx } from '../ui';

const MISSING = new Set(['', 'NA', 'N/A', 'NaN', 'nan', 'null', 'NULL', 'None', '#N/A']);

/** The dataset as a sheet: every row, a page at a time, with search, sort and filter done on the server. */
const Sheet: React.FC<{ attemptId: string; questionId: string; meta: DatasetMeta }> = ({ attemptId, questionId, meta }) => {
  const [part, setPart] = useState<'train' | 'test'>('train');
  const [page, setPage] = useState(0);
  const [sort, setSort] = useState<{ column: string; desc: boolean } | null>(null);
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<{ column: string; value: string } | null>(null);
  const [data, setData] = useState<DatasetPage | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let live = true;
    const t = window.setTimeout(() => {
      portalApi.datasetRows(attemptId, questionId, { part, page, size: 25, sort: sort?.column, desc: sort?.desc, q: q || undefined, filterColumn: filter?.column, filterValue: filter?.value })
        .then(d => { if (live) { setData(d); setError(''); } }).catch(e => { if (live) setError(toPortalError(e).message); });
    }, 200);
    return () => { live = false; window.clearTimeout(t); };
  }, [attemptId, questionId, part, page, sort, q, filter]);

  const pages = data ? Math.max(1, Math.ceil(data.matching / data.size)) : 1;
  const filterable = meta.stats.fields.filter(f => f.bins.length > 0 && f.unique <= 12);

  return (
    <div className="flex h-full flex-col">
      <div className="flex flex-wrap items-center gap-2 pb-2">
        <div role="tablist" aria-label="Which rows" className="flex rounded-lg border border-gray-200 text-xs font-semibold">
          {(['train', 'test'] as const).map(p => (
            <button key={p} role="tab" aria-selected={part === p} onClick={() => { setPart(p); setPage(0); setFilter(null); setSort(null); }}
              className={cx('px-3 py-1.5 first:rounded-l-lg last:rounded-r-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary', part === p ? 'bg-secondary text-white' : 'text-gray-600')}>
              {p === 'train' ? `Training rows (${meta.stats.rows})` : `Rows to predict (${meta.testRows})`}</button>
          ))}
        </div>
        <div className="relative min-w-36 flex-1">
          <Search size={14} className="absolute left-2 top-1/2 -translate-y-1/2 text-gray-400" aria-hidden="true" />
          <input aria-label="Search the rows" value={q} onChange={e => { setQ(e.target.value); setPage(0); }} placeholder="Search"
            className="w-full rounded-lg border border-gray-200 py-1.5 pl-7 pr-2 text-xs focus:outline-none focus:ring-2 focus:ring-primary" />
        </div>
        <select aria-label="Filter by a column's value" value={filter ? `${filter.column}\u0000${filter.value}` : ''} className="max-w-44 rounded-lg border border-gray-200 px-2 py-1.5 text-xs"
          onChange={e => { const [column, value] = e.target.value.split('\u0000'); setFilter(e.target.value ? { column, value } : null); setPage(0); }}>
          <option value="">No filter</option>
          {filterable.filter(f => part === 'train' || f.name !== meta.target).map(f => (
            <optgroup key={f.name} label={f.name}>
              {f.bins.map(b => <option key={b.label} value={`${f.name}\u0000${b.label}`}>{f.name} = {b.label}</option>)}
              {f.missing > 0 && <option value={`${f.name}\u0000(missing)`}>{f.name} is missing</option>}
            </optgroup>
          ))}
        </select>
      </div>
      {error && <p className="rounded-lg bg-red-50 p-2 text-xs text-red-800" role="alert">{error}</p>}
      <div className="min-h-0 flex-1 overflow-auto rounded-xl border border-gray-200 bg-white">
        <table className="w-full text-left text-xs">
          <caption className="sr-only">{part === 'train' ? 'Training data' : 'Rows to predict'}</caption>
          <thead className="sticky top-0 bg-gray-100">
            <tr>{(data?.columns ?? []).map(c => (
              <th key={c} scope="col" aria-sort={sort?.column === c ? (sort.desc ? 'descending' : 'ascending') : 'none'} className="whitespace-nowrap px-2 py-1.5">
                <button type="button" onClick={() => { setSort(s => s?.column === c ? (s.desc ? null : { column: c, desc: true }) : { column: c, desc: false }); setPage(0); }}
                  className={cx('inline-flex items-center gap-1 font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary', c === meta.target ? 'text-primary' : 'text-secondary')}>
                  {c}{c === meta.target ? ' (target)' : ''}{sort?.column === c && (sort.desc ? <ArrowDown size={11} aria-hidden="true" /> : <ArrowUp size={11} aria-hidden="true" />)}
                </button></th>
            ))}</tr>
          </thead>
          <tbody>{(data?.rows ?? []).map((r, i) => (
            <tr key={i} className="border-t border-gray-100">{r.map((v, j) => (
              <td key={j} className="whitespace-nowrap px-2 py-1 font-mono">{MISSING.has(v.trim()) ? <span className="rounded bg-amber-100 px-1 text-[10px] font-semibold uppercase text-amber-800">missing</span> : v}</td>
            ))}</tr>
          ))}</tbody>
        </table>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 text-xs text-gray-600">
        <span>{data ? `Rows ${data.matching ? data.page * data.size + 1 : 0} to ${Math.min(data.matching, (data.page + 1) * data.size)} of ${data.matching}${data.matching !== data.total ? ` matching (${data.total} in all)` : ''}. In code this is ${part === 'train' ? 'df' : 'test'}, complete.` : 'Loading…'}</span>
        <span className="flex items-center gap-1">
          <Button tone="ghost" className="min-h-7 px-2 text-xs" disabled={!data || data.page === 0} onClick={() => setPage(p => p - 1)}>Previous</Button>
          <span>Page {(data?.page ?? 0) + 1} of {pages}</span>
          <Button tone="ghost" className="min-h-7 px-2 text-xs" disabled={!data || data.page >= pages - 1} onClick={() => setPage(p => p + 1)}>Next</Button>
        </span>
      </div>
    </div>
  );
};

const Bars: React.FC<{ field: ColumnStats }> = ({ field }) => {
  const max = Math.max(1, ...field.bins.map(b => b.count));
  if (field.bins.length === 0) return <p className="text-xs text-gray-500">Nearly every value in this column is different, so there is nothing to chart.</p>;
  return (
    <figure>
      <figcaption className="mb-1 text-xs font-semibold text-secondary">{field.name}: {field.type === 'number' ? 'how the values are spread' : 'most common values'}</figcaption>
      <ul className="space-y-1">{field.bins.map(b => (
        <li key={b.label} className="grid grid-cols-[minmax(0,9rem)_1fr_2.5rem] items-center gap-2 text-xs">
          <span className="truncate text-right font-mono text-gray-600" title={b.label}>{b.label}</span>
          <span className="h-4 rounded bg-gray-100"><span className="block h-4 rounded bg-primary" style={{ width: `${(100 * b.count) / max}%` }} /></span>
          <span className="tabular-nums text-gray-700">{b.count}</span>
        </li>
      ))}</ul>
    </figure>
  );
};

/** Everything about the data in one place beside the notebook: the sheet, a summary, the dictionary and charts. */
const DataViewer: React.FC<{ attemptId: string; questionId: string; meta: DatasetMeta }> = ({ attemptId, questionId, meta }) => {
  const [tab, setTab] = useState<'data' | 'summary' | 'dictionary' | 'charts'>('data');
  const [chart, setChart] = useState(meta.stats.fields.find(f => f.name === meta.target)?.name ?? meta.stats.fields[0]?.name ?? '');
  const field = meta.stats.fields.find(f => f.name === chart);
  const meaning = (name: string) => meta.dictionary?.find(d => d.column === name);
  return (
    <div className="flex h-full flex-col">
      <div className="pb-2">
        <p className="text-sm font-bold text-secondary">{meta.name} <span className="font-normal text-gray-500">version {meta.version}</span></p>
        <p className="text-xs text-gray-600">{meta.description} {meta.stats.rows} training rows, {meta.stats.columns} columns{meta.target ? `, target: ${meta.target}` : ''}.
          {meta.metric ? ` Judged by ${METRIC_LABEL[meta.metric] ?? meta.metric} on ${meta.testRows} rows whose answers are hidden; ${meta.higherIsBetter ? 'higher' : 'lower'} is better.` : ''}</p>
      </div>
      <div role="tablist" aria-label="Dataset views" className="flex gap-1 border-b border-gray-200">
        {(['data', 'summary', 'dictionary', 'charts'] as const).map(t => (
          <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)}
            className={cx('-mb-px border-b-2 px-3 py-1.5 text-xs font-semibold capitalize focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary', tab === t ? 'border-primary text-primary' : 'border-transparent text-gray-500')}>{t}</button>
        ))}
      </div>
      <div className="min-h-0 flex-1 overflow-auto pt-2" role="tabpanel">
        {tab === 'data' && <Sheet attemptId={attemptId} questionId={questionId} meta={meta} />}
        {tab === 'summary' && (
          <table className="w-full text-left text-xs">
            <caption className="sr-only">Summary of each column in the training data</caption>
            <thead><tr className="text-gray-500">{['Column', 'Type', 'Missing', 'Different values', 'Min', 'Median', 'Mean', 'Std', 'Max'].map(h => <th key={h} scope="col" className="px-2 py-1 font-medium">{h}</th>)}</tr></thead>
            <tbody>{meta.stats.fields.map(f => (
              <tr key={f.name} className="border-t border-gray-100">
                <th scope="row" className={cx('px-2 py-1 font-mono font-medium', f.name === meta.target && 'text-primary')}>{f.name}</th>
                <td className="px-2 py-1">{f.type}</td>
                <td className={cx('px-2 py-1 tabular-nums', f.missing > 0 && 'font-semibold text-amber-700')}>{f.missing}</td>
                <td className="px-2 py-1 tabular-nums">{f.unique}</td>
                {[f.min, f.median, f.mean, f.std, f.max].map((v, i) => <td key={i} className="px-2 py-1 tabular-nums">{v ?? '–'}</td>)}
              </tr>
            ))}</tbody>
          </table>
        )}
        {tab === 'dictionary' && (
          <dl className="space-y-2 text-sm">{meta.stats.fields.map(f => (
            <div key={f.name}><dt className="font-mono font-semibold text-secondary">{f.name}{meaning(f.name)?.unit ? <span className="ml-2 font-sans text-xs font-normal text-gray-500">{meaning(f.name)?.unit}</span> : null}</dt>
              <dd className="text-gray-700">{meaning(f.name)?.meaning || 'No description.'}</dd></div>
          ))}</dl>
        )}
        {tab === 'charts' && (
          <div className="space-y-3">
            <label className="flex items-center gap-2 text-xs">Column
              <select value={chart} onChange={e => setChart(e.target.value)} className="rounded-lg border border-gray-200 px-2 py-1.5">{meta.stats.fields.map(f => <option key={f.name}>{f.name}</option>)}</select></label>
            {field && <Bars field={field} />}
            <p className="text-xs text-gray-500">For any other chart, plot it in a cell: matplotlib and seaborn are installed.</p>
          </div>
        )}
      </div>
    </div>
  );
};

export default DataViewer;
