import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Send, Upload } from 'lucide-react';
import { toPortalError } from '../../../portal/api';
import { DatasetInput, ProjectMade, StaffCourse, StaffDataset, staffApi } from '../../../portal/staffApi';
import { Button, Card, Chip, Empty, ErrorNote, Spinner, useDialogFocus } from '../../../portal/ui';
import { useToast } from '../../../lib/toast';

const field = 'w-full rounded-xl border border-gray-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary';

/** The first line of a CSV, split the simple way: enough to offer the column names in a dropdown. */
const headerOf = (csv: string): string[] => (csv.split(/\r?\n/, 1)[0] ?? '').split(',').map(c => c.trim().replace(/^"|"$/g, '')).filter(Boolean);

/**
 * One step from a dataset to a project students can open. The server writes the question, the
 * starter notebook and the test, and sets the marking by running a standard model once.
 */
const GiveProject: React.FC<{ dataset: StaffDataset; course: StaffCourse; onClose: (made: boolean) => void }> = ({ dataset, course, onClose }) => {
  const [title, setTitle] = useState(`Project: ${dataset.name}`);
  const [marks, setMarks] = useState(20);
  const [minutes, setMinutes] = useState(90);
  const [batchId, setBatchId] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const [made, setMade] = useState<ProjectMade | null>(null);
  const box = useDialogFocus<HTMLDivElement>(true, () => { if (!busy) onClose(!!made); });
  const number = dataset.task === 'regression';

  const give = async () => {
    setBusy(true);
    setProblem('');
    try { setMade(await staffApi.datasetProject(dataset.id, { title: title.trim(), marks, minutes, batchId: batchId || null })); }
    catch (err) { setProblem(toPortalError(err).message); }
    finally { setBusy(false); }
  };

  return (
    <div ref={box} tabIndex={-1} className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true" aria-labelledby="gp-title">
      <Card className="max-h-[92vh] w-full max-w-xl overflow-y-auto p-6">
        {made ? (
          <div className="space-y-4">
            <h3 id="gp-title" className="flex items-center gap-2 text-lg font-bold text-secondary"><CheckCircle2 size={22} className="text-emerald-600" aria-hidden="true" /> Done. Students have it now.</h3>
            <p className="text-sm text-gray-700">Students of <strong>{course.name}</strong> will see <strong>{made.title}</strong> in their portal, under the course. They get {made.minutes} minutes and can try it 5 times; the best try counts.</p>
            <div className="rounded-xl bg-gray-50 p-4 text-sm text-gray-800">
              <p className="font-semibold text-secondary">How it is marked (out of {made.marks})</p>
              <ul className="mt-1 list-disc space-y-1 pl-5">
                <li>A student who only guesses scores about <strong>{made.guessScore}</strong> and gets <strong>0 marks</strong>.</li>
                <li>A student who builds a proper model scores <strong>{made.modelScore}</strong> or more and gets <strong>full marks</strong>.</li>
                <li>In between, the marks rise step by step.</li>
              </ul>
              <p className="mt-2 text-xs text-gray-500">{number ? 'The score is R²: 1 is perfect, 0 is no better than always saying the average.' : 'The score is accuracy: the share of hidden rows the student gets right (1 is all of them).'}</p>
            </div>
            <p className="text-sm text-gray-600">You do not need to do anything else. Results appear in the <strong>Tests</strong> tab under “Data science projects”.</p>
            <div className="flex justify-end"><Button onClick={() => onClose(true)}>Close</Button></div>
          </div>
        ) : (
          <div className="space-y-4">
            <div>
              <h3 id="gp-title" className="text-lg font-bold text-secondary">Give “{dataset.name}” to students</h3>
              <p className="mt-1 text-sm text-gray-600">The portal makes the project for you: it writes the task, a starter notebook and the marking. Students of <strong>{course.name}</strong> predict <strong>{dataset.target}</strong>.</p>
            </div>
            <div>
              <label htmlFor="gp-name" className="block text-sm font-semibold text-secondary">1. Project name</label>
              <p className="mb-1.5 text-xs text-gray-500">What students see in their list.</p>
              <input id="gp-name" className={field} value={title} maxLength={150} onChange={e => setTitle(e.target.value)} />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="gp-marks" className="block text-sm font-semibold text-secondary">2. Marks</label>
                <p className="mb-1.5 text-xs text-gray-500">Out of how many. 20 is usual.</p>
                <input id="gp-marks" type="number" min={1} max={1000} className={field} value={marks} onChange={e => setMarks(Math.max(1, Number(e.target.value) || 1))} />
              </div>
              <div>
                <label htmlFor="gp-minutes" className="block text-sm font-semibold text-secondary">3. Time allowed (minutes)</label>
                <p className="mb-1.5 text-xs text-gray-500">For one try. 90 is usual.</p>
                <input id="gp-minutes" type="number" min={10} max={600} className={field} value={minutes} onChange={e => setMinutes(Math.max(10, Number(e.target.value) || 10))} />
              </div>
            </div>
            <div>
              <label htmlFor="gp-batch" className="block text-sm font-semibold text-secondary">4. Who is it for?</label>
              <select id="gp-batch" className={field} value={batchId} onChange={e => setBatchId(e.target.value)}>
                <option value="">Every student of {course.name}</option>
                {course.batches.map(b => <option key={b.id} value={b.id}>Only {b.name}</option>)}
              </select>
            </div>
            {problem && <p className="rounded-xl border border-red-100 bg-red-50 p-3 text-sm text-red-800" role="alert">{problem}</p>}
            {busy && <p className="rounded-xl bg-sky-50 p-3 text-sm text-sky-900" role="status">Making the project and checking the marking. This takes about half a minute; please keep this page open.</p>}
            <div className="flex justify-end gap-3">
              <Button tone="ghost" disabled={busy} onClick={() => onClose(false)}>Not now</Button>
              <Button busy={busy} disabled={!title.trim()} onClick={give}><Send size={15} aria-hidden="true" /> Give to students now</Button>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
};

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
  const [giving, setGiving] = useState<StaffDataset | null>(null);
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
      // Saving is only half of it: students see nothing until it is given to them.
      if (d.task !== 'clustering') setGiving(d);
    } catch (err) { toast.error(toPortalError(err).message); } finally { setBusy(false); }
  };

  if (error) return <ErrorNote onRetry={load}>{error}</ErrorNote>;
  if (!list) return <Spinner />;

  return (
    <div className="space-y-4">
      {giving && <GiveProject dataset={giving} course={course} onClose={made => { setGiving(null); if (made) load(); }} />}
      <div className="rounded-xl bg-sky-50 p-4 text-sm text-gray-800">
        <p className="font-semibold text-secondary">Datasets of {course.name}</p>
        <p>Two steps: <strong>1.</strong> add the data file, <strong>2.</strong> press <strong>Give to students</strong>. The portal then makes the project for you. Each course has its own datasets: to use another course, change the <strong>Course</strong> box at the top right.</p>
      </div>
      {canManage && !adding && <Button onClick={() => setAdding(true)}><Upload size={16} /> New dataset</Button>}
      {adding && (
        <Card className="space-y-4 p-6">
          <div className="flex items-center justify-between"><h3 className="text-lg font-bold text-secondary">New dataset</h3><Button tone="ghost" onClick={() => setAdding(false)}>Cancel</Button></div>
          <div className="rounded-xl bg-sky-50 p-4 text-sm text-gray-800">
            <p className="font-semibold text-secondary">What is this for?</p>
            <p>A dataset is a spreadsheet of data for a <strong>data science project</strong>, where students build a model that predicts one column from the others
              (for example: predict <em>rent</em> from area and locality). You upload the full sheet <strong>with</strong> the answers; the portal hides the answers of some rows and scores students on those.
              You only need this tab for data science questions, not for ordinary tests or assignments.</p>
          </div>
          <div className="space-y-5">
            <div>
              <label htmlFor="ds-file" className="block text-sm font-semibold text-secondary">1. The data file</label>
              <p className="mb-1.5 text-xs text-gray-500">A CSV file (in Excel: File → Save As → CSV), up to 3 MB. The first row must be the column names, and the column to predict must be in it.</p>
              <input id="ds-file" type="file" accept=".csv,text/csv" onChange={e => readFile(e.target.files?.[0])} className="block w-full text-sm" />
              {columns.length > 0 && <p className="mt-1 text-xs text-emerald-700">Read {columns.length} columns: {columns.join(', ')}</p>}
            </div>
            <div className="grid gap-5 sm:grid-cols-2">
              <div>
                <label htmlFor="ds-name" className="block text-sm font-semibold text-secondary">2. Name</label>
                <p className="mb-1.5 text-xs text-gray-500">A short name you and the students will recognise. Example: House rent in Pune</p>
                <input id="ds-name" className={field} value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} />
              </div>
              <div>
                <label htmlFor="ds-about" className="block text-sm font-semibold text-secondary">3. What the data is about</label>
                <p className="mb-1.5 text-xs text-gray-500">One line students read first. Example: 500 flats in four localities, with their monthly rent.</p>
                <input id="ds-about" className={field} value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} />
              </div>
              <div>
                <label htmlFor="ds-task" className="block text-sm font-semibold text-secondary">4. What do students predict?</label>
                <p className="mb-1.5 text-xs text-gray-500">A category is a word or yes/no (will the customer leave?). A number is an amount (what is the rent?).</p>
                <select id="ds-task" className={field} value={form.task} onChange={e => setForm({ ...form, task: e.target.value })}>
                  <option value="classification">A category (yes/no, a type, a grade)</option><option value="regression">A number (price, marks, rent)</option><option value="clustering">Nothing: they group the rows, and I mark by hand</option>
                </select>
              </div>
              {form.task !== 'clustering' && (
                <div>
                  <label htmlFor="ds-target" className="block text-sm font-semibold text-secondary">5. Which column is the answer?</label>
                  <p className="mb-1.5 text-xs text-gray-500">{columns.length ? 'The column students must predict. It is hidden from them for the scoring rows.' : 'Choose the file first; its columns will appear here.'}</p>
                  <select id="ds-target" className={field} value={form.targetColumn} onChange={e => setForm({ ...form, targetColumn: e.target.value })} disabled={columns.length === 0}>
                    <option value="">Choose…</option>{columns.map(c => <option key={c}>{c}</option>)}</select>
                </div>
              )}
              <div>
                <label htmlFor="ds-id" className="block text-sm font-semibold text-secondary">6. Which column numbers the rows?</label>
                <p className="mb-1.5 text-xs text-gray-500">A column like id or roll_no that is different on every row. If the file has none, leave this and the portal numbers the rows itself.</p>
                <select id="ds-id" className={field} value={form.idColumn} onChange={e => setForm({ ...form, idColumn: e.target.value })}>
                  <option value="">The file has none: number the rows for me</option>{columns.map(c => <option key={c}>{c}</option>)}</select>
              </div>
              {form.task !== 'clustering' && (
                <div>
                  <label htmlFor="ds-share" className="block text-sm font-semibold text-secondary">7. How much to keep hidden for scoring?</label>
                  <p className="mb-1.5 text-xs text-gray-500">These rows are used only to score students. 25% is the usual choice; leave it if unsure.</p>
                  <select id="ds-share" className={field} value={form.testFraction} onChange={e => setForm({ ...form, testFraction: Number(e.target.value) })}><option value={0.2}>20%</option><option value={0.25}>25% (usual)</option><option value={0.3}>30%</option></select>
                </div>
              )}
            </div>
          </div>
          {columns.length > 0 && (
            <div><p className="text-sm font-semibold text-secondary">8. What each column means (optional)</p>
              <p className="mb-1.5 text-xs text-gray-500">A few words per column, shown to students next to the data. Example for area_sqft: Carpet area in square feet.</p>
              <div className="grid gap-2 sm:grid-cols-2">{columns.map(c => (
                <label key={c} className="flex items-center gap-2 text-sm"><span className="w-36 shrink-0 truncate font-mono text-xs">{c}</span>
                  <input className={field} value={meanings[c] ?? ''} onChange={e => setMeanings({ ...meanings, [c]: e.target.value })} /></label>))}</div></div>
          )}
          <div className="flex flex-wrap items-center justify-between gap-3"><p className="text-sm text-gray-600">Next you will be asked to give it to students of {course.name}.</p><Button busy={busy} disabled={!form.csv || !form.name.trim()} onClick={save}>Save dataset</Button></div>
        </Card>
      )}
      {list.length === 0 ? <Empty title={`No dataset in ${course.name} yet`}>Press “New dataset” and choose a CSV file. If you added one under another course, change the Course box at the top right.</Empty> : (
        <Card className="divide-y divide-gray-100">
          {list.map(d => {
            const used = (d.projects ?? []).filter(p => p.status === 'PUBLISHED');
            const drafts = (d.projects ?? []).filter(p => p.status !== 'PUBLISHED');
            return (
              <div key={d.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                <div className="min-w-0">
                  <p className="font-semibold text-secondary">{d.name} <span className="text-sm font-normal text-gray-500">version {d.version}</span></p>
                  <p className="text-xs text-gray-500">{d.stats.rows + d.testRows} rows · {d.stats.columns} columns{d.target ? ` · students predict “${d.target}”` : ' · no answer column'}</p>
                  {used.length > 0 && <p className="mt-1 text-xs text-emerald-800">With students as: {used.map(p => p.title).join(', ')}</p>}
                  {drafts.length > 0 && <p className="mt-1 text-xs text-amber-800">In a test that is not published yet: {drafts.map(p => p.title).join(', ')} (finish it under Tests → Not given to students yet)</p>}
                  {d.task === 'clustering' && <p className="mt-1 text-xs text-gray-600">This one has no answer column, so you mark it by hand: add it as a question under More → Question bank.</p>}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {used.length > 0 ? <Chip tone="green">With students</Chip> : <Chip tone="amber">Not with students yet</Chip>}
                  {canManage && d.task !== 'clustering' && (
                    <Button tone={used.length > 0 ? 'ghost' : undefined} className="min-h-9 px-4" onClick={() => setGiving(d)}><Send size={15} aria-hidden="true" /> {used.length > 0 ? 'Give again' : 'Give to students'}</Button>
                  )}
                </div>
              </div>
            );
          })}
        </Card>
      )}
    </div>
  );
};

export default DatasetsPanel;
