import React, { useCallback, useEffect, useState } from 'react';
import { toPortalError } from '../../../portal/api';
import { Accommodation, StaffCourse, StaffMember, staffApi } from '../../../portal/staffApi';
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
