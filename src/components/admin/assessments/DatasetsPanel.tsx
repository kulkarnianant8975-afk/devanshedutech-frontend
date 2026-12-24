import React, { useCallback, useEffect, useState } from 'react';
import { Upload } from 'lucide-react';
import { toPortalError } from '../../../portal/api';
import { DatasetInput, StaffCourse, StaffDataset, staffApi } from '../../../portal/staffApi';
import { Button, Card, Chip, Empty, ErrorNote, Spinner } from '../../../portal/ui';
import { useToast } from '../../../lib/toast';

const field = 'w-full rounded-xl border border-gray-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary';

/** The first line of a CSV, split the simple way: enough to offer the column names in a dropdown. */
const headerOf = (csv: string): string[] => (csv.split(/\r?\n/, 1)[0] ?? '').split(',').map(c => c.trim().replace(/^"|"$/g, '')).filter(Boolean);

/**
 * Datasets for data science questions. An upload is split once into what students see and the
 * answers they do not; that split never changes, and a correction is a new version.
 */
const DatasetsPanel: React.FC<{ course: StaffCourse; canManage: boolean }> = ({ course, canManage }) => {
  const toast = useToast();
  const [list, setList] = useState<StaffDataset[] | null>(null);
  const [error, setError] = useState('');
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState<DatasetInput>({ courseId: course.id, name: '', description: '', task: 'classification', targetColumn: '', idColumn: '', csv: '', testFraction: 0.25 });
  const [meanings, setMeanings] = useState<Record<string, string>>({});
  const columns = headerOf(form.csv);

  const load = useCallback(async () => {
    try { setList(await staffApi.datasets(course.id)); setError(''); } catch (err) { setError(toPortalError(err).message); }
  }, [course.id]);
  useEffect(() => { load(); }, [load]);

  const readFile = (file?: File) => {
    if (!file) return;
    if (file.size > 3_000_000) return toast.error('That file is larger than 3 MB. Use a sample of the data.');
    const reader = new FileReader();
    reader.onload = () => setForm(f => ({ ...f, csv: String(reader.result ?? ''), name: f.name || file.name.replace(/\.csv$/i, '') }));
    reader.readAsText(file);
  };

  const save = async () => {
    setBusy(true);
    try {
      const d = await staffApi.createDataset({ ...form, dictionary: columns.map(c => ({ column: c, meaning: meanings[c] ?? '' })) });
      toast.success(`${d.name} version ${d.version} saved: ${d.stats.rows} rows for training, ${d.testRows} held back for scoring.`);
      setAdding(false);
      setForm({ courseId: course.id, name: '', description: '', task: 'classification', targetColumn: '', idColumn: '', csv: '', testFraction: 0.25 });
      setMeanings({});
      load();
    } catch (err) { toast.error(toPortalError(err).message); } finally { setBusy(false); }
  };

  if (error) return <ErrorNote onRetry={load}>{error}</ErrorNote>;
  if (!list) return <Spinner />;

  return (
    <div className="space-y-4">
      {canManage && !adding && <Button onClick={() => setAdding(true)}><Upload size={16} /> New dataset</Button>}
      {adding && (
        <Card className="space-y-4 p-6">
          <div className="flex items-center justify-between"><h3 className="text-lg font-bold text-secondary">New dataset</h3><Button tone="ghost" onClick={() => setAdding(false)}>Cancel</Button></div>
          <p className="text-sm text-gray-600">Upload one CSV with a header row and the answer column included. It is split, the same way every time, into training rows students can see and test rows whose answers stay here for scoring.</p>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="text-sm"><span className="mb-1 block text-gray-500">CSV file (up to 3 MB)</span><input type="file" accept=".csv,text/csv" onChange={e => readFile(e.target.files?.[0])} className="block w-full text-sm" /></label>
            <label className="text-sm"><span className="mb-1 block text-gray-500">Name</span><input className={field} value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} /></label>
            <label className="text-sm sm:col-span-2"><span className="mb-1 block text-gray-500">What the data is about (students read this)</span><input className={field} value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} /></label>
            <label className="text-sm"><span className="mb-1 block text-gray-500">Kind of task</span>
              <select className={field} value={form.task} onChange={e => setForm({ ...form, task: e.target.value })}>
                <option value="classification">Classification: predict a category</option><option value="regression">Regression: predict a number</option><option value="clustering">Clustering: no answer column, marked by hand</option>
              </select></label>
            {form.task !== 'clustering' && <label className="text-sm"><span className="mb-1 block text-gray-500">Answer column students predict</span>
              <select className={field} value={form.targetColumn} onChange={e => setForm({ ...form, targetColumn: e.target.value })}><option value="">Choose…</option>{columns.map(c => <option key={c}>{c}</option>)}</select></label>}
            <label className="text-sm"><span className="mb-1 block text-gray-500">Row id column</span>
              <select className={field} value={form.idColumn} onChange={e => setForm({ ...form, idColumn: e.target.value })}><option value="">None: number the rows for me</option>{columns.map(c => <option key={c}>{c}</option>)}</select></label>
            {form.task !== 'clustering' && <label className="text-sm"><span className="mb-1 block text-gray-500">Share held back for scoring</span>
              <select className={field} value={form.testFraction} onChange={e => setForm({ ...form, testFraction: Number(e.target.value) })}><option value={0.2}>20%</option><option value={0.25}>25%</option><option value={0.3}>30%</option></select></label>}
          </div>
          {columns.length > 0 && (
            <div><p className="mb-1 text-sm text-gray-500">What each column means (shown to students as the data dictionary)</p>
              <div className="grid gap-2 sm:grid-cols-2">{columns.map(c => (
                <label key={c} className="flex items-center gap-2 text-sm"><span className="w-36 shrink-0 truncate font-mono text-xs">{c}</span>
                  <input className={field} value={meanings[c] ?? ''} onChange={e => setMeanings({ ...meanings, [c]: e.target.value })} /></label>))}</div></div>
          )}
          <div className="flex justify-end"><Button busy={busy} disabled={!form.csv || !form.name.trim()} onClick={save}>Save dataset</Button></div>
        </Card>
      )}
      {list.length === 0 ? <Empty title="No datasets yet">Upload a CSV to use in a data science question.</Empty> : (
        <Card className="divide-y divide-gray-100">
          {list.map(d => (
            <div key={d.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
              <div><p className="font-semibold text-secondary">{d.name} <span className="text-sm font-normal text-gray-500">version {d.version}</span></p>
                <p className="text-xs text-gray-500">{d.task} · {d.stats.rows} training rows, {d.testRows} held back · {d.stats.columns} columns{d.target ? ` · predicts ${d.target}` : ''}</p></div>
              <Chip tone="gray">{d.stats.fields.filter(f => f.missing > 0).length} columns with gaps</Chip>
            </div>
          ))}
        </Card>
      )}
    </div>
  );
};

export default DatasetsPanel;
