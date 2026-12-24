import React, { useCallback, useEffect, useState } from 'react';
import { toPortalError } from '../../../portal/api';
import { Accommodation, StaffCourse, StaffMember, StaffStudent, staffApi } from '../../../portal/staffApi';
import { Button, Card, Empty, ErrorNote, Spinner, useDialogFocus } from '../../../portal/ui';
import { useToast } from '../../../lib/toast';

/** An approved adjustment for one student. It applies to tests they start from now on. */
export const AdjustmentDialog: React.FC<{ userId: string; name: string; canManage: boolean; onClose: () => void }> = ({ userId, name, canManage, onClose }) => {
  const toast = useToast();
  const [form, setForm] = useState<Accommodation | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const boxRef = useDialogFocus<HTMLDivElement>(true, onClose);

  useEffect(() => {
    staffApi.accommodation(userId).then(setForm).catch(err => setError(toPortalError(err).message));
  }, [userId]);

  const save = async () => {
    if (!form) return;
    setBusy(true);
    try {
      await staffApi.setAccommodation(userId, { extraTimePercent: form.extraTimePercent, allowClipboard: form.allowClipboard, note: form.note });
      toast.success('Saved. It applies to tests this student starts from now on.');
      onClose();
    } catch (err) { toast.error(toPortalError(err).message); } finally { setBusy(false); }
  };

  return (
    <div ref={boxRef} tabIndex={-1} className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true" aria-labelledby="adj-title">
      <Card className="w-full max-w-md p-6">
        <h3 id="adj-title" className="text-lg font-bold text-secondary">Adjustments for {name}</h3>
        <p className="mt-1 text-sm text-gray-600">For a student with an approved need, such as a disability or a medical note. Every change is recorded.</p>
        {error ? <div className="mt-3"><ErrorNote>{error}</ErrorNote></div> : !form ? <Spinner /> : (
          <div className="mt-4 space-y-4 text-sm">
            <div>
              <label htmlFor="adj-time" className="font-medium text-secondary">Extra time on every test</label>
              <div className="mt-1 flex items-center gap-2">
                <input id="adj-time" type="number" min={0} max={100} step={5} disabled={!canManage} value={form.extraTimePercent}
                  onChange={e => setForm({ ...form, extraTimePercent: Math.max(0, Math.min(100, Number(e.target.value) || 0)) })}
                  className="w-24 rounded-xl border border-gray-200 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-primary" />
                <span className="text-gray-600">percent {form.extraTimePercent > 0 ? `(a 60 minute test becomes ${Math.round(60 * (1 + form.extraTimePercent / 100))} minutes)` : ''}</span>
              </div>
            </div>
            <label className="flex items-start gap-2">
              <input type="checkbox" disabled={!canManage} checked={form.allowClipboard} onChange={e => setForm({ ...form, allowClipboard: e.target.checked })} className="mt-1 accent-[#FF6A00]" />
              <span><span className="font-medium text-secondary">Allow copy and paste in strict exams</span><br /><span className="text-gray-600">Needed by some screen readers and typing aids.</span></span>
            </label>
            <div>
              <label htmlFor="adj-note" className="font-medium text-secondary">Note for staff (optional)</label>
              <input id="adj-note" disabled={!canManage} value={form.note ?? ''} onChange={e => setForm({ ...form, note: e.target.value })} maxLength={200}
                className="mt-1 w-full rounded-xl border border-gray-200 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-primary" />
            </div>
          </div>
        )}
        <div className="mt-6 flex justify-end gap-3">
          <Button tone="ghost" onClick={onClose}>{canManage ? 'Cancel' : 'Close'}</Button>
          {canManage && <Button busy={busy} disabled={!form} onClick={save}>Save</Button>}
        </div>
      </Card>
    </div>
  );
};

/** Which courses each instructor and reviewer works with. They see nothing outside these. */
export const InstructorCourses: React.FC<{ courses: StaffCourse[] }> = ({ courses }) => {
  const toast = useToast();
  const [staff, setStaff] = useState<StaffMember[] | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try { setStaff(await staffApi.staff()); setError(''); } catch (err) { setError(toPortalError(err).message); }
  }, []);
  useEffect(() => { load(); }, [load]);

  const toggle = async (m: StaffMember, courseId: string) => {
    const has = m.courses.some(c => c.courseId === courseId);
    const next = has ? m.courses.filter(c => c.courseId !== courseId) : [...m.courses, { courseId, batchId: null }];
    setStaff(list => (list ?? []).map(x => x.userId === m.userId ? { ...x, courses: next } : x));
    try { await staffApi.setScope(m.userId, next); toast.success(`${m.name}: courses updated.`); }
    catch (err) { toast.error(toPortalError(err).message); load(); }
  };

  return (
    <section aria-labelledby="ins-title">
      <h3 id="ins-title" className="mb-2 font-bold text-secondary">Instructors and their courses</h3>
      {error ? <ErrorNote onRetry={load}>{error}</ErrorNote> : !staff ? <Spinner /> : staff.length === 0 ? (
        <Empty title="No instructors yet">Add a team member with the role Instructor or Reviewer under Team, then choose their courses here.</Empty>
      ) : (
        <Card className="divide-y divide-gray-100">
          {staff.map(m => (
            <fieldset key={m.userId} className="p-4">
              <legend className="float-left mr-4 font-semibold text-secondary">{m.name} <span className="text-xs font-normal text-gray-500">{m.role}</span></legend>
              <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
                {courses.map(c => (
                  <label key={c.id} className="flex items-center gap-2">
                    <input type="checkbox" checked={m.courses.some(x => x.courseId === c.id)} onChange={() => toggle(m, c.id)} className="accent-[#FF6A00]" /> {c.name}
                  </label>
                ))}
              </div>
              {m.courses.length === 0 && <p className="clear-both pt-2 text-xs text-amber-700">No course chosen yet, so this person sees no tests.</p>}
            </fieldset>
          ))}
        </Card>
      )}
    </section>
  );
};

const input = 'w-full rounded-xl border border-gray-200 px-3 min-h-11 text-sm focus:outline-none focus:ring-2 focus:ring-primary';

/**
 * Corrects a student's details and changes which courses they are on. A student can be on
 * more than one course; taking them off a course keeps what they did there on record.
 */
export const EditStudent: React.FC<{ student: StaffStudent; courses: StaffCourse[]; onClose: (changed: boolean) => void }> = ({ student, courses, onClose }) => {
  const toast = useToast();
  const [name, setName] = useState(student.name);
  const [mobile, setMobile] = useState(student.mobile ?? '');
  const [email, setEmail] = useState(student.email ?? '');
  const [rows, setRows] = useState(() => student.enrolments.filter(e => e.status !== 'REVOKED').map(e => ({ courseId: e.courseId, batchId: e.batchId ?? '' })));
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const box = useDialogFocus<HTMLDivElement>(true, () => onClose(false));
  const manageable = new Set(courses.map(c => c.id));
  const free = courses.filter(c => !rows.some(r => r.courseId === c.id));
  const ready = name.trim().length >= 2 && (mobile.replace(/\D/g, '').length >= 10 || email.trim().length > 3) && rows.length > 0;

  const save = async () => {
    setBusy(true);
    setProblem('');
    try {
      await staffApi.editStudent(student.userId, { name: name.trim(), mobile: mobile.trim() || undefined, email: email.trim() || undefined });
      const before = new Map(student.enrolments.map(e => [e.courseId, e]));
      // Courses kept or added.
      for (const r of rows) {
        const old = before.get(r.courseId);
        if (!old || old.status === 'REVOKED' || (old.batchId ?? '') !== r.batchId) {
          await staffApi.enrol(student.userId, { courseId: r.courseId, batchId: r.batchId || null, accessType: old?.accessType ?? 'PAID', status: 'ACTIVE', expiresOn: old?.expiresOn ?? null });
        }
      }
      // Courses taken away. Only ones this member of staff may manage are touched.
      for (const e of student.enrolments) {
        if (e.status !== 'REVOKED' && manageable.has(e.courseId) && !rows.some(r => r.courseId === e.courseId)) {
          await staffApi.enrol(student.userId, { courseId: e.courseId, batchId: e.batchId ?? null, accessType: e.accessType, status: 'REVOKED', expiresOn: e.expiresOn ?? null });
        }
      }
      toast.success(`${name.trim()}: saved.`);
      onClose(true);
    } catch (err) {
      setProblem(toPortalError(err).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div ref={box} tabIndex={-1} className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true" aria-labelledby="es-title">
      <Card className="max-h-[92vh] w-full max-w-xl overflow-y-auto p-6">
        <h3 id="es-title" className="text-lg font-bold text-secondary">Edit student</h3>
        <p className="mt-1 text-sm text-gray-600">Correct the details or change the course. The student keeps their password, their marks and everything they have handed in.</p>
        <div className="mt-4 space-y-4">
          <div>
            <label htmlFor="es-name" className="mb-1 block text-sm font-semibold text-secondary">Full name</label>
            <input id="es-name" className={input} value={name} maxLength={80} onChange={e => setName(e.target.value)} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="es-mobile" className="mb-1 block text-sm font-semibold text-secondary">Mobile number</label>
              <input id="es-mobile" className={input} value={mobile} inputMode="tel" onChange={e => setMobile(e.target.value)} placeholder="10 digits" />
            </div>
            <div>
              <label htmlFor="es-email" className="mb-1 block text-sm font-semibold text-secondary">Email</label>
              <input id="es-email" type="email" className={input} value={email} onChange={e => setEmail(e.target.value)} placeholder="name@example.com" />
            </div>
          </div>
          <p className="-mt-2 text-xs text-gray-500">The student signs in with the mobile number or the email. Keep at least one. If you change it, tell them the new one.</p>

          <fieldset>
            <legend className="text-sm font-semibold text-secondary">Courses</legend>
            <p className="mb-2 text-xs text-gray-500">To move a student to another course, change the course in the first box. To put them on two courses, press “Add another course”.</p>
            <div className="space-y-2">
              {rows.map((r, i) => {
                const course = courses.find(c => c.id === r.courseId);
                const known = student.enrolments.find(e => e.courseId === r.courseId);
                return (
                  <div key={i} className="flex flex-wrap items-center gap-2 rounded-xl bg-gray-50 p-2.5">
                    {course ? (
                      <select aria-label={`Course ${i + 1}`} className="min-h-10 flex-1 rounded-xl border border-gray-200 bg-white px-3 text-sm" value={r.courseId}
                        onChange={e => setRows(rows.map((x, n) => n === i ? { courseId: e.target.value, batchId: '' } : x))}>
                        {[course, ...free].map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                      </select>
                    ) : <span className="flex-1 px-1 text-sm text-gray-600">{known?.course ?? 'Another course'} <span className="text-xs">(not one you manage)</span></span>}
                    {course && (
                      <select aria-label={`Batch for course ${i + 1}`} className="min-h-10 rounded-xl border border-gray-200 bg-white px-3 text-sm" value={r.batchId}
                        onChange={e => setRows(rows.map((x, n) => n === i ? { ...x, batchId: e.target.value } : x))}>
                        <option value="">No batch</option>{course.batches.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
                      </select>
                    )}
                    {course && rows.length > 1 && <button type="button" onClick={() => setRows(rows.filter((_, n) => n !== i))} className="rounded-lg px-2 text-sm font-semibold text-red-700 underline">Remove</button>}
                  </div>
                );
              })}
            </div>
            {rows.length === 0 && <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">This student is not on any course now, so they see no tests or work. Press “Put on a course”.</p>}
            {free.length > 0 && <button type="button" onClick={() => setRows([...rows, { courseId: free[0].id, batchId: '' }])} className="mt-2 text-sm font-semibold text-primary underline">{rows.length ? '+ Add another course' : '+ Put on a course'}</button>}
          </fieldset>
        </div>
        {problem && <p className="mt-4 rounded-xl border border-red-100 bg-red-50 p-3 text-sm text-red-800" role="alert">{problem}</p>}
        <div className="mt-6 flex justify-end gap-3">
          <Button tone="ghost" onClick={() => onClose(false)}>Cancel</Button>
          <Button busy={busy} disabled={!ready} onClick={save}>Save</Button>
        </div>
      </Card>
    </div>
  );
};
