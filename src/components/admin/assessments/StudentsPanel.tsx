import React, { useCallback, useEffect, useState } from 'react';
import { Accessibility, KeyRound, Pencil, Search, UserPlus } from 'lucide-react';
import { toPortalError } from '../../../portal/api';
import { Candidate, PracticeRow, StaffCourse, StaffStudent, staffApi } from '../../../portal/staffApi';
import { Button, Card, Chip, Empty, ErrorNote, Spinner } from '../../../portal/ui';
import { useToast } from '../../../lib/toast';
import { AdjustmentDialog, EditStudent, InstructorCourses } from './StaffExtras';
import AddStudent from './AddStudent';

/** A password is shown once, here, and never again: it is stored only as a hash. */
const PasswordNote: React.FC<{ name: string; mobile?: string; password: string; oneTime?: boolean; onClose: () => void }> = ({ name, mobile, password, oneTime = true, onClose }) => (
  <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="alertdialog" aria-modal="true" aria-labelledby="otp-title">
    <Card className="w-full max-w-md p-6">
      <h3 id="otp-title" className="text-lg font-bold text-secondary">Portal login for {name}</h3>
      <p className="mt-1 text-sm text-gray-600">
        Give these to the student. {oneTime ? 'The password works once: they choose their own at first sign-in.' : 'They keep this password until they change it.'} It will not be shown again.
      </p>
      <dl className="mt-4 rounded-xl bg-gray-50 p-4 text-sm">
        <div className="flex justify-between gap-4 py-1"><dt className="text-gray-500">Sign in at</dt><dd className="font-mono font-semibold">{window.location.host}/portal</dd></div>
        {mobile && <div className="flex justify-between gap-4 py-1"><dt className="text-gray-500">Sign in with</dt><dd className="break-all font-mono font-semibold">{mobile}</dd></div>}
        <div className="flex justify-between gap-4 py-1"><dt className="text-gray-500">{oneTime ? 'One-time password' : 'Password'}</dt><dd className="font-mono text-lg font-bold select-all">{password}</dd></div>
      </dl>
      <div className="mt-5 flex justify-end gap-3">
        <Button tone="ghost" onClick={() => navigator.clipboard?.writeText(`Devansh Edu-Tech student portal\n${window.location.origin}/portal\nSign in with: ${mobile ?? ''}\n${oneTime ? 'One-time password' : 'Password'}: ${password}`)}>Copy</Button>
        <Button onClick={onClose}>Done</Button>
      </div>
    </Card>
  </div>
);

const StudentsPanel: React.FC<{ course: StaffCourse; canManage: boolean; courses?: StaffCourse[]; canAssignStaff?: boolean; onBatchesChanged?: () => void }> = ({ course, canManage, courses, canAssignStaff, onBatchesChanged }) => {
  const toast = useToast();
  const [students, setStudents] = useState<StaffStudent[] | null>(null);
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [error, setError] = useState('');
  const [batchFor, setBatchFor] = useState<Record<string, string>>({});
  const [shown, setShown] = useState<{ name: string; mobile?: string; password: string; oneTime?: boolean } | null>(null);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<StaffStudent | null>(null);
  const [practice, setPractice] = useState<Record<string, PracticeRow>>({});
  const [find, setFind] = useState('');
  const [busy, setBusy] = useState('');
  const [adjusting, setAdjusting] = useState<{ userId: string; name: string } | null>(null);

  const load = useCallback(async () => {
    try {
      const [s, c, pr] = await Promise.all([staffApi.students(course.id), canManage ? staffApi.candidates() : Promise.resolve([]),
        staffApi.practice(course.id).catch(() => [] as PracticeRow[])]);
      setPractice(Object.fromEntries(pr.map(r => [r.userId, r])));
      setStudents(s);
      setCandidates(c);
      setError('');
    } catch (err) { setError(toPortalError(err).message); }
  }, [course.id, canManage]);
  useEffect(() => { load(); }, [load]);

  const give = async (c: Candidate) => {
    setBusy(c.leadId);
    try {
      const created = await staffApi.createStudent({ leadId: c.leadId, courseId: course.id, batchId: batchFor[c.leadId] || undefined });
      setShown({ name: created.name, mobile: created.mobile, password: created.oneTimePassword });
      load();
    } catch (err) { toast.error(toPortalError(err).message); } finally { setBusy(''); }
  };

  if (error) return <ErrorNote onRetry={load}>{error}</ErrorNote>;
  if (!students) return <Spinner />;
  // Leads enrolled on this course, plus those with no course matched yet.
  const waiting = candidates.filter(c => !c.courseId || c.courseId === course.id);
  const needle = find.trim().toLowerCase();
  const shownWaiting = waiting.filter(c => !needle || `${c.name ?? ''} ${c.mobile ?? ''} ${c.course ?? ''}`.toLowerCase().includes(needle));

  return (
    <div className="space-y-6">
      {shown && <PasswordNote {...shown} onClose={() => setShown(null)} />}
      {adjusting && <AdjustmentDialog {...adjusting} canManage={canManage} onClose={() => setAdjusting(null)} />}
      {editing && <EditStudent student={editing} courses={courses ?? [course]} onClose={changed => { setEditing(null); if (changed) load(); }} />}

      {adding && (
        <AddStudent course={course} onClose={() => setAdding(false)} onAdded={(added, typed) => {
          setAdding(false);
          if (added.existing) toast.success(`${added.name} already had a portal login and is now on ${course.name}.`);
          else {
            const password = added.oneTimePassword ?? typed;
            if (password) setShown({ name: added.name, mobile: added.signInWith ?? undefined, password, oneTime: !!added.mustChangePassword });
            else toast.success(`${added.name} was added.`);
          }
          load();
          // A batch named in the form is new to the course: fetch the course's batches again.
          if (added.batchId && !course.batches.some(b => b.id === added.batchId)) onBatchesChanged?.();
        }} />
      )}

      <section aria-labelledby="st-have">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-3">
          <h3 id="st-have" className="font-bold text-secondary">Students on {course.name} ({students.length})</h3>
          {canManage && <Button onClick={() => setAdding(true)}><UserPlus size={16} aria-hidden="true" /> Add student</Button>}
        </div>
        {students.length === 0 ? <Empty title="No students on this course yet">Press &ldquo;Add student&rdquo; and type their name and mobile number or email. That is all that is needed.</Empty> : (
          <Card className="divide-y divide-gray-100">
            {students.map(s => {
              const here = s.enrolments.find(e => e.courseId === course.id);
              return (
                <div key={s.userId} className="flex flex-wrap items-center justify-between gap-3 p-4">
                  <div>
                    <p className="font-semibold text-secondary">{s.name}</p>
                    <p className="text-xs text-gray-500">{s.mobile || s.email || 'No mobile or email'} · {here?.batch || 'No batch'} · {s.lastLoginAt ? 'has signed in' : 'has not signed in yet'}</p>
                    {practice[s.userId] && practice[s.userId].attempted > 0 && (
                      <p className="text-xs text-gray-600">Practice: <span className="font-semibold text-secondary">{practice[s.userId].points} points</span> · {practice[s.userId].solved} solved
                        {Object.keys(practice[s.userId].tracks).length > 0 ? ` (${Object.entries(practice[s.userId].tracks).map(([t, n]) => `${t} ${n}`).join(', ')})` : ''}</p>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {here && here.status !== 'ACTIVE' && <Chip tone="red">{here.status === 'EXPIRED' ? 'Access ended' : here.status === 'REVOKED' ? 'Removed from this course' : here.status === 'PAUSED' ? 'Paused' : here.status.toLowerCase()}</Chip>}
                    {here?.accessType === 'FREE' && <Chip tone="blue">Free access</Chip>}
                    {canManage && <Button tone="ghost" onClick={() => setEditing(s)} title="Change the name, mobile, email or course"><Pencil size={15} aria-hidden="true" /> Edit</Button>}
                    <Button tone="ghost" onClick={() => setAdjusting({ userId: s.userId, name: s.name })} title="Extra time or other approved adjustments"><Accessibility size={15} aria-hidden="true" /> Adjustments</Button>
                    {canManage && here && (
                      <>
                        <select aria-label={`Batch for ${s.name}`} value={here.batchId ?? ''} className="rounded-xl border border-gray-200 px-3 py-2 text-sm"
                          onChange={async e => { try { await staffApi.enrol(s.userId, { courseId: course.id, batchId: e.target.value || null, accessType: here.accessType, status: here.status === 'EXPIRED' ? 'ACTIVE' : here.status, expiresOn: here.expiresOn }); toast.success('Batch updated.'); load(); } catch (err) { toast.error(toPortalError(err).message); } }}>
                          <option value="">No batch</option>{course.batches.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
                        </select>
                        <select aria-label={`Access for ${s.name}`} value={here.status === 'EXPIRED' ? 'ACTIVE' : here.status} className="rounded-xl border border-gray-200 px-3 py-2 text-sm"
                          onChange={async e => { try { await staffApi.enrol(s.userId, { courseId: course.id, batchId: here.batchId, accessType: here.accessType, status: e.target.value, expiresOn: here.expiresOn }); toast.success('Access updated.'); load(); } catch (err) { toast.error(toPortalError(err).message); } }}>
                          <option value="ACTIVE">Active</option><option value="PAUSED">Paused</option><option value="REVOKED">Removed</option>
                        </select>
                        <Button tone="ghost" busy={busy === s.userId} onClick={async () => {
                          setBusy(s.userId);
                          try { const r = await staffApi.resetPassword(s.userId); setShown({ name: s.name, mobile: s.mobile ?? undefined, password: r.oneTimePassword }); }
                          catch (err) { toast.error(toPortalError(err).message); } finally { setBusy(''); }
                        }}><KeyRound size={15} /> New password</Button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </Card>
        )}
      </section>

      {canManage && candidates.length > 0 && (
        <details className="rounded-2xl border border-gray-100 bg-white">
          <summary className="cursor-pointer select-none p-4 font-semibold text-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
            Or pick someone marked Enrolled in the CRM ({waiting.length}) <span className="font-normal text-gray-500">· their name and mobile are filled in for you</span>
          </summary>
          <div className="border-t border-gray-100 p-4">
            <div className="relative mb-3 max-w-sm">
              <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" aria-hidden="true" />
              <input aria-label="Find in the CRM list" value={find} onChange={e => setFind(e.target.value)} placeholder="Find by name, mobile or course"
                className="w-full rounded-xl border border-gray-200 py-2 pl-9 pr-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary" />
            </div>
            {shownWaiting.length === 0 ? <p className="text-sm text-gray-500">Nobody matches.</p> : (
              <div className="divide-y divide-gray-100">
                {shownWaiting.map(c => (
                  <div key={c.leadId} className="flex flex-wrap items-center justify-between gap-3 py-3">
                    <div><p className="font-semibold text-secondary">{c.name || 'Unnamed'}</p><p className="text-xs text-gray-500">{c.mobile || 'No mobile number'} · {c.course || 'Course not set'}</p></div>
                    <div className="flex items-center gap-2">
                      <select aria-label={`Batch for ${c.name}`} value={batchFor[c.leadId] ?? ''} onChange={e => setBatchFor({ ...batchFor, [c.leadId]: e.target.value })}
                        className="rounded-xl border border-gray-200 px-3 py-2 text-sm">
                        <option value="">No batch</option>{course.batches.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
                      </select>
                      <Button tone="ghost" busy={busy === c.leadId} onClick={() => give(c)}><UserPlus size={16} aria-hidden="true" /> Add to {course.name}</Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </details>
      )}


      {canAssignStaff && courses && <InstructorCourses courses={courses} />}
    </div>
  );
};

export default StudentsPanel;
