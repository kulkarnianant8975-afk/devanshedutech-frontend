import React, { useCallback, useEffect, useState } from 'react';
import { Accessibility, KeyRound, UserPlus } from 'lucide-react';
import { toPortalError } from '../../../portal/api';
import { Candidate, StaffCourse, StaffStudent, staffApi } from '../../../portal/staffApi';
import { Button, Card, Chip, Empty, ErrorNote, Spinner } from '../../../portal/ui';
import { useToast } from '../../../lib/toast';
import { AdjustmentDialog, InstructorCourses } from './StaffExtras';

/** A one-time password is shown once, here, and never again: it is stored only as a hash. */
const PasswordNote: React.FC<{ name: string; mobile?: string; password: string; onClose: () => void }> = ({ name, mobile, password, onClose }) => (
  <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="alertdialog" aria-modal="true" aria-labelledby="otp-title">
    <Card className="w-full max-w-md p-6">
      <h3 id="otp-title" className="text-lg font-bold text-secondary">Portal login for {name}</h3>
      <p className="mt-1 text-sm text-gray-600">Give these to the student. The password works once: they choose their own at first sign-in. It will not be shown again.</p>
      <dl className="mt-4 rounded-xl bg-gray-50 p-4 text-sm">
        {mobile && <div className="flex justify-between py-1"><dt className="text-gray-500">Sign in with</dt><dd className="font-mono font-semibold">{mobile}</dd></div>}
        <div className="flex justify-between py-1"><dt className="text-gray-500">One-time password</dt><dd className="font-mono text-lg font-bold select-all">{password}</dd></div>
      </dl>
      <div className="mt-5 flex justify-end gap-3">
        <Button tone="ghost" onClick={() => navigator.clipboard?.writeText(`Devansh Edu-Tech student portal\nSign in with: ${mobile ?? ''}\nOne-time password: ${password}`)}>Copy</Button>
        <Button onClick={onClose}>Done</Button>
      </div>
    </Card>
  </div>
);

const StudentsPanel: React.FC<{ course: StaffCourse; canManage: boolean; courses?: StaffCourse[]; canAssignStaff?: boolean }> = ({ course, canManage, courses, canAssignStaff }) => {
  const toast = useToast();
  const [students, setStudents] = useState<StaffStudent[] | null>(null);
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [error, setError] = useState('');
  const [batchFor, setBatchFor] = useState<Record<string, string>>({});
  const [shown, setShown] = useState<{ name: string; mobile?: string; password: string } | null>(null);
  const [busy, setBusy] = useState('');
  const [adjusting, setAdjusting] = useState<{ userId: string; name: string } | null>(null);

  const load = useCallback(async () => {
    try {
      const [s, c] = await Promise.all([staffApi.students(course.id), canManage ? staffApi.candidates() : Promise.resolve([])]);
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

  return (
    <div className="space-y-6">
      {shown && <PasswordNote {...shown} onClose={() => setShown(null)} />}
      {adjusting && <AdjustmentDialog {...adjusting} canManage={canManage} onClose={() => setAdjusting(null)} />}

      {canManage && (
        <section aria-labelledby="st-waiting">
          <h3 id="st-waiting" className="mb-2 font-bold text-secondary">Enrolled in the CRM, no portal login yet</h3>
          {waiting.length === 0 ? <Empty title="Nobody is waiting">Students appear here once their lead is marked Enrolled.</Empty> : (
            <Card className="divide-y divide-gray-100">
              {waiting.map(c => (
                <div key={c.leadId} className="flex flex-wrap items-center justify-between gap-3 p-4">
                  <div><p className="font-semibold text-secondary">{c.name || 'Unnamed'}</p><p className="text-xs text-gray-500">{c.mobile || 'No mobile number'} · {c.course || 'Course not set'}</p></div>
                  <div className="flex items-center gap-2">
                    <select aria-label={`Batch for ${c.name}`} value={batchFor[c.leadId] ?? ''} onChange={e => setBatchFor({ ...batchFor, [c.leadId]: e.target.value })}
                      className="rounded-xl border border-gray-200 px-3 py-2 text-sm">
                      <option value="">No batch</option>{course.batches.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
                    </select>
                    <Button busy={busy === c.leadId} onClick={() => give(c)}><UserPlus size={16} /> Give portal login</Button>
                  </div>
                </div>
              ))}
            </Card>
          )}
        </section>
      )}

      <section aria-labelledby="st-have">
        <h3 id="st-have" className="mb-2 font-bold text-secondary">Students on {course.name} ({students.length})</h3>
        {students.length === 0 ? <Empty title="No students yet" /> : (
          <Card className="divide-y divide-gray-100">
            {students.map(s => {
              const here = s.enrolments.find(e => e.courseId === course.id);
              return (
                <div key={s.userId} className="flex flex-wrap items-center justify-between gap-3 p-4">
                  <div>
                    <p className="font-semibold text-secondary">{s.name}</p>
                    <p className="text-xs text-gray-500">{s.mobile} · {here?.batch || 'No batch'} · {s.lastLoginAt ? 'has signed in' : 'has not signed in yet'}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {here && here.status !== 'ACTIVE' && <Chip tone="red">{here.status === 'EXPIRED' ? 'Access ended' : here.status.toLowerCase()}</Chip>}
                    {here?.accessType === 'FREE' && <Chip tone="blue">Free access</Chip>}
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

      {canAssignStaff && courses && <InstructorCourses courses={courses} />}
    </div>
  );
};

export default StudentsPanel;
