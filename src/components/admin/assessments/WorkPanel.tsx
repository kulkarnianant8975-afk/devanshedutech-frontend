import React, { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, CalendarCheck, ClipboardList, Download, ExternalLink, Paperclip, Plus } from 'lucide-react';
import { toPortalError } from '../../../portal/api';
import { StaffCourse, StaffWork, WorkInput, WorkRow, fromLocalInput, staffApi, toLocalInput } from '../../../portal/staffApi';
import { Button, Card, Chip, Empty, ErrorNote, Spinner, cx, formatWhen } from '../../../portal/ui';
import { useToast } from '../../../lib/toast';

const field = 'w-full rounded-xl border border-gray-200 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary';
const KIND = { DAILY: 'Daily test', ASSIGNMENT: 'Assignment' } as const;
const num = (v?: number | null) => (v == null ? '' : String(v));
const size = (bytes?: number | null) => (bytes == null ? '' : bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / (1024 * 1024)).toFixed(1)} MB`);

/** A due time a teacher would pick by hand, as the browser's date field wants it. */
const dueAt = (daysAhead: number, hour: number) => {
  const d = new Date();
  d.setDate(d.getDate() + daysAhead);
  d.setHours(hour, 0, 0, 0);
  return toLocalInput(d.toISOString());
};

/** A field with its label and a line that says, in plain words, what to put in it. */
const Field: React.FC<React.PropsWithChildren<{ label: string; help: string; htmlFor?: string }>> = ({ label, help, htmlFor, children }) => (
  <div>
    <label htmlFor={htmlFor} className="block text-sm font-semibold text-secondary">{label}</label>
    <p className="mb-1.5 text-xs text-gray-500">{help}</p>
    {children}
  </div>
);

// ---------------------------------------------------------------- the form

const WorkForm: React.FC<{ course: StaffCourse; kind: 'DAILY' | 'ASSIGNMENT'; existing: StaffWork | null; onClose: (changed: boolean) => void }> = ({ course, kind, existing, onClose }) => {
  const toast = useToast();
  const daily = kind === 'DAILY';
  const [form, setForm] = useState<WorkInput>(() => existing
    ? { courseId: existing.courseId, batchId: existing.batchId ?? null, kind: existing.kind, title: existing.title, instructions: existing.instructions, link: existing.link ?? '',
        dueAt: existing.dueAt, maxMarks: existing.maxMarks, allowText: existing.allowText, allowLink: existing.allowLink, allowFile: existing.allowFile, acceptLate: existing.acceptLate }
    : { courseId: course.id, batchId: null, kind, title: '', instructions: '', link: '', dueAt: fromLocalInput(daily ? dueAt(0, 21) : dueAt(7, 21)), maxMarks: 10,
        allowText: true, allowLink: true, allowFile: true, acceptLate: true });
  const [file, setFile] = useState<File | null>(null);
  const [removeFile, setRemoveFile] = useState(false);
  const [busy, setBusy] = useState<'' | 'draft' | 'publish'>('');
  const [problem, setProblem] = useState('');
  const set = (patch: Partial<WorkInput>) => setForm(f => ({ ...f, ...patch }));
  const live = existing?.status === 'PUBLISHED';
  const ready = form.title.trim().length > 0 && form.instructions.trim().length > 0 && !!form.dueAt && (form.allowText || form.allowLink || form.allowFile);

  const save = async (publish: boolean) => {
    setBusy(publish ? 'publish' : 'draft');
    setProblem('');
    try {
      const saved = await staffApi.saveWork(existing?.id ?? null, { ...form, link: form.link?.trim() || null });
      if (file) await staffApi.attachToWork(saved.id, file);
      else if (removeFile && existing?.attachmentName) await staffApi.detachFromWork(saved.id);
      if (publish && !live) await staffApi.workAction(saved.id, 'publish');
      toast.success(publish && !live ? `Given to the students of ${course.name}. They have been told in the portal.` : 'Saved.');
      onClose(true);
    } catch (err) {
      setProblem(toPortalError(err).message);
    } finally {
      setBusy('');
    }
  };

  const quick: { label: string; value: string }[] = [
    { label: 'Today, 9 pm', value: dueAt(0, 21) }, { label: 'Tomorrow, 9 am', value: dueAt(1, 9) }, { label: 'Tomorrow, 9 pm', value: dueAt(1, 21) },
    { label: 'In 3 days', value: dueAt(3, 21) }, { label: 'In 1 week', value: dueAt(7, 21) },
  ];

  return (
    <div className="space-y-4">
      <button onClick={() => onClose(false)} className="inline-flex items-center gap-1 text-sm font-semibold text-primary"><ArrowLeft size={16} aria-hidden="true" /> Back</button>
      <Card className="space-y-6 p-6">
        <div>
          <h3 className="text-lg font-bold text-secondary">{existing ? `Edit this ${KIND[kind].toLowerCase()}` : `New ${KIND[kind].toLowerCase()} for ${course.name}`}</h3>
          <p className="text-sm text-gray-600">
            {daily ? 'A daily test is the task for one day. Students hand it in from their portal and you check it by hand.'
                   : 'An assignment is a bigger piece of work, usually with a few days to finish. Students hand it in from their portal and you check it by hand.'}
          </p>
        </div>

        <Field label="1. Title" htmlFor="wf-title" help={daily ? 'A short name students will recognise. Example: Day 12: Loops practice' : 'A short name students will recognise. Example: Mini project: Student marks calculator'}>
          <input id="wf-title" className={field} value={form.title} maxLength={150} onChange={e => set({ title: e.target.value })} />
        </Field>

        <Field label="2. What should the student do?" htmlFor="wf-what" help="Write it as you would say it in class: the task, and what exactly they must hand in. Students read this on their phone.">
          <textarea id="wf-what" className={field} rows={6} value={form.instructions} onChange={e => set({ instructions: e.target.value })}
            placeholder={daily ? 'Write a program that reads a number and prints its multiplication table from 1 to 10.\nHand in your code and a screenshot of it running.' : 'Build a small program that stores the marks of 5 students and prints the average, the highest and the lowest.\nHand in your code as a ZIP file or a GitHub link.'} />
        </Field>

        <div className="grid gap-6 md:grid-cols-2">
          <Field label="3. Who is it for?" htmlFor="wf-batch" help="Every student of this course, or only one batch.">
            <select id="wf-batch" className={field} value={form.batchId ?? ''} onChange={e => set({ batchId: e.target.value || null })}>
              <option value="">Every batch of {course.name}</option>
              {course.batches.map(b => <option key={b.id} value={b.id}>Only {b.name}</option>)}
            </select>
          </Field>
          <Field label="4. Marks" htmlFor="wf-marks" help="Out of how many marks you will check it. Put 0 if you only want to tick it as done.">
            <input id="wf-marks" type="number" min={0} max={1000} className={`${field} max-w-32`} value={form.maxMarks} onChange={e => set({ maxMarks: Math.max(0, Number(e.target.value) || 0) })} />
          </Field>
        </div>

        <Field label="5. When is it due?" htmlFor="wf-due" help="The last date and time to hand it in. Press a button or pick your own.">
          <div className="mb-2 flex flex-wrap gap-2">
            {quick.map(qk => (
              <button key={qk.label} type="button" onClick={() => set({ dueAt: fromLocalInput(qk.value) })}
                className={cx('rounded-full border px-3 py-1.5 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
                  toLocalInput(form.dueAt) === qk.value ? 'border-primary bg-orange-50 text-primary' : 'border-gray-200 text-gray-700 hover:border-gray-400')}>{qk.label}</button>
            ))}
          </div>
          <input id="wf-due" type="datetime-local" className={`${field} max-w-xs`} value={toLocalInput(form.dueAt)} onChange={e => set({ dueAt: fromLocalInput(e.target.value) })} />
          <label className="mt-2 flex items-start gap-2 text-sm">
            <input type="checkbox" className="mt-1 accent-[#FF6A00]" checked={form.acceptLate} onChange={e => set({ acceptLate: e.target.checked })} />
            <span>Still take work after the due time <span className="text-gray-500">(it is shown to you as late). Untick to refuse late work.</span></span>
          </label>
        </Field>

        <fieldset>
          <legend className="text-sm font-semibold text-secondary">6. How can students hand it in?</legend>
          <p className="mb-1.5 text-xs text-gray-500">Tick every way you will accept. A student needs to use only one.</p>
          <div className="grid gap-2 sm:grid-cols-3">
            {([['allowText', 'Type the answer', 'A box in the portal. Good for short answers and code.'], ['allowLink', 'Paste a link', 'GitHub, Google Drive or a website.'], ['allowFile', 'Upload a file', 'PDF, ZIP, picture or document, up to 10 MB.']] as const).map(([key, label, help]) => (
              <label key={key} className={cx('flex cursor-pointer items-start gap-2 rounded-xl border p-3 text-sm', form[key] ? 'border-primary bg-orange-50' : 'border-gray-200')}>
                <input type="checkbox" className="mt-1 accent-[#FF6A00]" checked={form[key]} onChange={e => set({ [key]: e.target.checked } as Partial<WorkInput>)} />
                <span><span className="font-semibold text-secondary">{label}</span><br /><span className="text-xs text-gray-600">{help}</span></span>
              </label>
            ))}
          </div>
        </fieldset>

        <div className="grid gap-6 md:grid-cols-2">
          <Field label="7. A link to help them (optional)" htmlFor="wf-link" help="A video, a web page or a document they should look at. Leave empty if there is none.">
            <input id="wf-link" type="url" className={field} value={form.link ?? ''} onChange={e => set({ link: e.target.value })} placeholder="https://…" />
          </Field>
          <Field label="8. A file to give them (optional)" help="A question paper, a data file or notes, up to 20 MB. Students can download it.">
            {existing?.attachmentName && !removeFile && !file && (
              <p className="mb-2 flex flex-wrap items-center gap-2 rounded-xl bg-gray-50 p-2.5 text-sm"><Paperclip size={14} aria-hidden="true" /> {existing.attachmentName} <span className="text-gray-500">{size(existing.attachmentSize)}</span>
                <button type="button" className="ml-auto font-semibold text-red-700 underline" onClick={() => setRemoveFile(true)}>Remove</button></p>
            )}
            <label className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-xl border border-dashed border-gray-300 px-4 text-sm font-semibold text-secondary hover:border-primary focus-within:ring-2 focus-within:ring-primary">
              <input type="file" className="sr-only" onChange={e => setFile(e.target.files?.[0] ?? null)} />
              <Paperclip size={15} aria-hidden="true" /> {file ? file.name : 'Choose a file'}
            </label>
          </Field>
        </div>

        {problem && <p className="rounded-xl border border-red-100 bg-red-50 p-3 text-sm text-red-800" role="alert">{problem}</p>}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-gray-100 pt-4">
          <p className="text-sm text-gray-600">{live ? 'Students can already see this. Your changes show to them at once.' : 'Students see nothing until you press “Give to students”.'}</p>
          <div className="flex flex-wrap gap-2">
            {!live && <Button tone="ghost" busy={busy === 'draft'} disabled={!ready || !!busy} onClick={() => save(false)}>Save for later</Button>}
            <Button busy={busy === 'publish'} disabled={!ready || !!busy} onClick={() => save(true)}>{live ? 'Save changes' : 'Give to students now'}</Button>
          </div>
        </div>
      </Card>
    </div>
  );
};

// ---------------------------------------------------------------- checking what was handed in

const ROW: Record<WorkRow['status'], { label: string; tone: 'green' | 'amber' | 'red' | 'blue' | 'gray' }> = {
  SUBMITTED: { label: 'To check', tone: 'blue' }, REDO: { label: 'Sent back', tone: 'amber' }, NOT_SUBMITTED: { label: 'Not handed in', tone: 'gray' }, CHECKED: { label: 'Checked', tone: 'green' },
};

const CheckRow: React.FC<{ work: StaffWork; r: WorkRow; canGrade: boolean; onDone: () => void }> = ({ work, r, canGrade, onDone }) => {
  const toast = useToast();
  const [open, setOpen] = useState(r.status === 'SUBMITTED');
  const [marks, setMarks] = useState(num(r.marks));
  const [feedback, setFeedback] = useState(r.feedback ?? '');
  const [busy, setBusy] = useState('');
  const act = async (redo: boolean) => {
    if (!r.submissionId) return;
    setBusy(redo ? 'redo' : 'check');
    try {
      await staffApi.checkWork(r.submissionId, { marks: redo || work.maxMarks === 0 ? null : Number(marks), feedback, redo });
      toast.success(redo ? `${r.name} has been asked to do it again.` : `${r.name}: checked.`);
      onDone();
    } catch (err) { toast.error(toPortalError(err).message); } finally { setBusy(''); }
  };
  const marksOk = work.maxMarks === 0 || (marks !== '' && Number(marks) >= 0 && Number(marks) <= work.maxMarks);

  return (
    <div className="p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-semibold text-secondary">{r.name}</p>
          <p className="text-xs text-gray-500">{r.batch || 'No batch'}{r.submittedAt ? ` · handed in ${formatWhen(r.submittedAt)}` : ''}{r.late ? ' · ' : ''}{r.late && <span className="font-semibold text-red-700">late</span>}{r.times > 1 ? ` · version ${r.times}` : ''}</p>
        </div>
        <div className="flex items-center gap-2">
          {r.status === 'CHECKED' && work.maxMarks > 0 && <span className="text-sm font-bold tabular-nums">{num(r.marks)} / {num(work.maxMarks)}</span>}
          <Chip tone={ROW[r.status].tone}>{ROW[r.status].label}</Chip>
          {r.submissionId && <Button tone="ghost" className="min-h-9 px-3" aria-expanded={open} onClick={() => setOpen(o => !o)}>{open ? 'Hide' : 'Open'}</Button>}
        </div>
      </div>
      {open && r.submissionId && (
        <div className="mt-3 space-y-3 rounded-xl bg-gray-50 p-4">
          {r.text && <pre className="max-h-80 overflow-auto whitespace-pre-wrap rounded-lg bg-white p-3 font-sans text-sm text-secondary">{r.text}</pre>}
          {r.link && <p className="text-sm"><ExternalLink size={14} className="mr-1 inline text-gray-400" aria-hidden="true" /><a href={r.link} target="_blank" rel="noopener noreferrer" className="break-all font-semibold text-primary underline">{r.link}</a></p>}
          {r.fileName && <p className="text-sm"><Download size={14} className="mr-1 inline text-gray-400" aria-hidden="true" /><a href={staffApi.workFileUrl(r.submissionId)} className="font-semibold text-primary underline">{r.fileName}</a> <span className="text-gray-500">{size(r.fileSize)}</span></p>}
          {!r.text && !r.link && !r.fileName && <p className="text-sm text-gray-500">Nothing readable was handed in.</p>}
          {canGrade && (
            <div className="grid gap-3 border-t border-gray-200 pt-3 sm:grid-cols-[auto_1fr]">
              {work.maxMarks > 0 && (
                <label className="text-sm"><span className="mb-1 block font-semibold text-secondary">Marks out of {num(work.maxMarks)}</span>
                  <input type="number" min={0} max={work.maxMarks} step="0.5" value={marks} onChange={e => setMarks(e.target.value)} className="w-28 rounded-xl border border-gray-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary" /></label>
              )}
              <label className="text-sm"><span className="mb-1 block font-semibold text-secondary">Comment for the student <span className="font-normal text-gray-500">(optional, but needed if you send it back)</span></span>
                <textarea rows={2} value={feedback} onChange={e => setFeedback(e.target.value)} className="w-full rounded-xl border border-gray-200 p-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary" placeholder="What was good, and what to improve." /></label>
              <div className="flex flex-wrap justify-end gap-2 sm:col-span-2">
                <Button tone="ghost" busy={busy === 'redo'} disabled={!!busy || !feedback.trim()} onClick={() => act(true)}>Send back to redo</Button>
                <Button busy={busy === 'check'} disabled={!!busy || !marksOk} onClick={() => act(false)}>{r.status === 'CHECKED' ? 'Save the change' : work.maxMarks > 0 ? 'Save marks' : 'Mark as checked'}</Button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

const Checking: React.FC<{ id: string; canGrade: boolean; onBack: () => void }> = ({ id, canGrade, onBack }) => {
  const [data, setData] = useState<{ work: StaffWork; rows: WorkRow[] } | null>(null);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    try { setData(await staffApi.workSubmissions(id)); setError(''); } catch (err) { setError(toPortalError(err).message); }
  }, [id]);
  useEffect(() => { load(); }, [load]);
  if (error) return <ErrorNote onRetry={load}>{error}</ErrorNote>;
  if (!data) return <Spinner />;
  const { work, rows } = data;
  return (
    <div className="space-y-4">
      <button onClick={onBack} className="inline-flex items-center gap-1 text-sm font-semibold text-primary"><ArrowLeft size={16} aria-hidden="true" /> Back</button>
      <Card className="p-5">
        <h3 className="text-lg font-bold text-secondary">{work.title}</h3>
        <p className="text-sm text-gray-600">{KIND[work.kind]} · due {formatWhen(work.dueAt)} · {work.batch ? `only ${work.batch}` : 'every batch'}</p>
        <dl className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[['Given to', work.students], ['Handed in', work.submitted], ['To check', work.toCheck], ['Checked', work.checked]].map(([l, n]) => (
            <div key={l as string} className="rounded-xl bg-gray-50 p-3"><dt className="text-xs text-gray-500">{l}</dt><dd className="text-xl font-bold tabular-nums text-secondary">{n as number}</dd></div>
          ))}
        </dl>
      </Card>
      {rows.length === 0 ? <Empty title="Nobody has this yet">It was given to a batch with no students. Add students in the Students tab.</Empty>
        : <Card className="divide-y divide-gray-100">{rows.map(r => <CheckRow key={r.userId} work={work} r={r} canGrade={canGrade} onDone={load} />)}</Card>}
    </div>
  );
};

// ---------------------------------------------------------------- the list

const WorkPanel: React.FC<{ course: StaffCourse; canManage: boolean; canGrade: boolean }> = ({ course, canManage, canGrade }) => {
  const toast = useToast();
  const [list, setList] = useState<StaffWork[] | null>(null);
  const [error, setError] = useState('');
  const [form, setForm] = useState<{ kind: 'DAILY' | 'ASSIGNMENT'; existing: StaffWork | null } | null>(null);
  const [checking, setChecking] = useState<string | null>(null);

  const load = useCallback(async () => {
    try { setList(await staffApi.work(course.id)); setError(''); } catch (err) { setError(toPortalError(err).message); }
  }, [course.id]);
  useEffect(() => { load(); }, [load]);

  if (form) return <WorkForm course={course} kind={form.kind} existing={form.existing} onClose={changed => { setForm(null); if (changed) load(); }} />;
  if (checking) return <Checking id={checking} canGrade={canGrade} onBack={() => { setChecking(null); load(); }} />;
  if (error) return <ErrorNote onRetry={load}>{error}</ErrorNote>;
  if (!list) return <Spinner />;

  const action = async (w: StaffWork, what: 'publish' | 'close' | 'delete') => {
    const ask = what === 'close' ? 'Close this? Students can no longer hand it in. What they handed in stays.' : what === 'delete' ? 'Delete this draft?' : '';
    if (ask && !window.confirm(ask)) return;
    try {
      if (what === 'delete') await staffApi.deleteWork(w.id); else await staffApi.workAction(w.id, what);
      toast.success(what === 'publish' ? 'Given to the students. They have been told in the portal.' : 'Done.');
      load();
    } catch (err) { toast.error(toPortalError(err).message); }
  };

  const section = (kind: 'DAILY' | 'ASSIGNMENT') => {
    const items = list.filter(w => w.kind === kind);
    const Icon = kind === 'DAILY' ? CalendarCheck : ClipboardList;
    return (
      <section aria-labelledby={`wk-${kind}`}>
        <div className="mb-2 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 id={`wk-${kind}`} className="flex items-center gap-2 font-bold text-secondary"><Icon size={18} className="text-primary" aria-hidden="true" /> {kind === 'DAILY' ? 'Daily tests' : 'Assignments'} ({items.length})</h3>
            <p className="text-xs text-gray-500">{kind === 'DAILY' ? 'The task for one day. Students hand it in and you check it.' : 'Bigger work with a few days to finish.'}</p>
          </div>
          {canManage && <Button onClick={() => setForm({ kind, existing: null })}><Plus size={16} aria-hidden="true" /> New {KIND[kind].toLowerCase()}</Button>}
        </div>
        {items.length === 0 ? <Empty title={kind === 'DAILY' ? 'No daily test yet' : 'No assignment yet'}>{canManage ? `Press “New ${KIND[kind].toLowerCase()}”. It takes about a minute.` : 'Nothing has been set for this course.'}</Empty> : (
          <Card className="divide-y divide-gray-100">
            {items.map(w => (
              <div key={w.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                <div className="min-w-0">
                  <p className="font-semibold text-secondary">{w.title}</p>
                  <p className="text-xs text-gray-500">Due {formatWhen(w.dueAt)} · {w.batch ? `only ${w.batch}` : 'every batch'} · {w.maxMarks > 0 ? `${num(w.maxMarks)} marks` : 'no marks'}</p>
                  {w.status !== 'DRAFT' && <p className="text-xs text-gray-700">{w.submitted} of {w.students} handed in{w.toCheck > 0 ? <> · <span className="font-semibold text-sky-700">{w.toCheck} to check</span></> : ''}{w.checked > 0 ? ` · ${w.checked} checked` : ''}</p>}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Chip tone={w.status === 'DRAFT' ? 'amber' : w.status === 'CLOSED' ? 'gray' : w.overdue ? 'blue' : 'green'}>{w.status === 'DRAFT' ? 'Not given yet' : w.status === 'CLOSED' ? 'Closed' : w.overdue ? 'Due time passed' : 'With students'}</Chip>
                  {w.status !== 'DRAFT' && <Button tone="dark" className="min-h-9 px-4" onClick={() => setChecking(w.id)}>{w.toCheck > 0 ? `Check (${w.toCheck})` : 'See work'}</Button>}
                  {canManage && w.status === 'DRAFT' && <Button className="min-h-9 px-4" onClick={() => action(w, 'publish')}>Give to students</Button>}
                  {canManage && w.status !== 'CLOSED' && <Button tone="ghost" className="min-h-9 px-4" onClick={() => setForm({ kind: w.kind, existing: w })}>Edit</Button>}
                  {canManage && w.status === 'PUBLISHED' && <Button tone="ghost" className="min-h-9 px-4" onClick={() => action(w, 'close')}>Close</Button>}
                  {canManage && w.status === 'DRAFT' && <Button tone="ghost" className="min-h-9 px-4" onClick={() => action(w, 'delete')}>Delete</Button>}
                </div>
              </div>
            ))}
          </Card>
        )}
      </section>
    );
  };

  return <div className="space-y-8">{section('DAILY')}{section('ASSIGNMENT')}</div>;
};

export default WorkPanel;
