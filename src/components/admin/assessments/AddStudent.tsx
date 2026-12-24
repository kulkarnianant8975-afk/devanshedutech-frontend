import React, { useState } from 'react';
import { toPortalError } from '../../../portal/api';
import { AddedStudent, StaffCourse, staffApi } from '../../../portal/staffApi';
import { Button, Card, useDialogFocus } from '../../../portal/ui';

const field = 'w-full rounded-xl border border-gray-200 px-3 min-h-11 text-sm focus:outline-none focus:ring-2 focus:ring-primary';
const NEW_BATCH = '__new__';

/**
 * One small form to add a student to a course. They do not have to be in the CRM, and a batch
 * that does not exist yet can be named right here.
 */
const AddStudent: React.FC<{ course: StaffCourse; onClose: () => void; onAdded: (added: AddedStudent, typedPassword: string | null) => void }> = ({ course, onClose, onAdded }) => {
  const [name, setName] = useState('');
  const [mobile, setMobile] = useState('');
  const [email, setEmail] = useState('');
  const [batch, setBatch] = useState('');
  const [newBatch, setNewBatch] = useState('');
  const [ownPassword, setOwnPassword] = useState(false);
  const [password, setPassword] = useState('');
  const [mustChange, setMustChange] = useState(true);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const box = useDialogFocus<HTMLDivElement>(true, onClose);

  const digits = mobile.replace(/\D/g, '');
  const ready = name.trim().length >= 2 && (digits.length >= 10 || email.trim().length > 3)
    && (!ownPassword || password.length >= 8) && (batch !== NEW_BATCH || newBatch.trim().length > 0);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ready) return;
    setBusy(true);
    setProblem('');
    try {
      const added = await staffApi.addStudent({
        name: name.trim(), mobile: mobile.trim() || undefined, email: email.trim() || undefined, courseId: course.id,
        batchId: batch && batch !== NEW_BATCH ? batch : null, newBatchName: batch === NEW_BATCH ? newBatch.trim() : undefined,
        password: ownPassword ? password : undefined, mustChangePassword: ownPassword ? mustChange : true,
      });
      onAdded(added, ownPassword ? password : null);
    } catch (err) {
      setProblem(toPortalError(err).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div ref={box} tabIndex={-1} className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true" aria-labelledby="add-title">
      <Card className="max-h-[92vh] w-full max-w-lg overflow-y-auto p-6">
        <form onSubmit={save} noValidate>
          <h3 id="add-title" className="text-lg font-bold text-secondary">Add a student to {course.name}</h3>
          <p className="mt-1 text-sm text-gray-600">They sign in to the student portal with the mobile number or the email you give here. One of the two is enough.</p>

          <div className="mt-4 space-y-4">
            <div>
              <label htmlFor="as-name" className="mb-1 block text-sm font-medium text-secondary">Full name</label>
              <input id="as-name" className={field} value={name} onChange={e => setName(e.target.value)} autoComplete="off" maxLength={80} autoFocus />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="as-mobile" className="mb-1 block text-sm font-medium text-secondary">Mobile number</label>
                <input id="as-mobile" className={field} value={mobile} onChange={e => setMobile(e.target.value)} inputMode="tel" autoComplete="off" placeholder="10 digits" />
              </div>
              <div>
                <label htmlFor="as-email" className="mb-1 block text-sm font-medium text-secondary">Email</label>
                <input id="as-email" type="email" className={field} value={email} onChange={e => setEmail(e.target.value)} autoComplete="off" placeholder="name@example.com" />
              </div>
            </div>
            <div>
              <label htmlFor="as-batch" className="mb-1 block text-sm font-medium text-secondary">Batch</label>
              <select id="as-batch" className={field} value={batch} onChange={e => setBatch(e.target.value)}>
                <option value="">No batch</option>
                {course.batches.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
                <option value={NEW_BATCH}>+ New batch…</option>
              </select>
              {batch === NEW_BATCH && (
                <div className="mt-2">
                  <label htmlFor="as-newbatch" className="mb-1 block text-sm font-medium text-secondary">Name of the new batch</label>
                  <input id="as-newbatch" className={field} value={newBatch} onChange={e => setNewBatch(e.target.value)} maxLength={60} placeholder="Morning, January 2027" />
                </div>
              )}
              {course.batches.length === 0 && batch !== NEW_BATCH && <p className="mt-1 text-xs text-gray-500">This course has no batch yet. You can leave it empty or name a new one.</p>}
            </div>

            <fieldset>
              <legend className="mb-1 text-sm font-medium text-secondary">Password</legend>
              <label className="flex items-start gap-2 py-1 text-sm">
                <input type="radio" name="as-pw" checked={!ownPassword} onChange={() => setOwnPassword(false)} className="mt-1 accent-[#FF6A00]" />
                <span>Make a one-time password for me <span className="text-gray-500">(shown once on the next screen; the student then chooses their own)</span></span>
              </label>
              <label className="flex items-start gap-2 py-1 text-sm">
                <input type="radio" name="as-pw" checked={ownPassword} onChange={() => setOwnPassword(true)} className="mt-1 accent-[#FF6A00]" />
                <span>I will type the password</span>
              </label>
              {ownPassword && (
                <div className="ml-6 mt-1 space-y-2">
                  <label htmlFor="as-password" className="sr-only">Password</label>
                  <input id="as-password" className={field} value={password} onChange={e => setPassword(e.target.value)} autoComplete="new-password" placeholder="At least 8 characters" />
                  <label className="flex items-start gap-2 text-sm">
                    <input type="checkbox" checked={mustChange} onChange={e => setMustChange(e.target.checked)} className="mt-1 accent-[#FF6A00]" />
                    <span>Ask the student to choose their own password the first time they sign in <span className="text-gray-500">(recommended)</span></span>
                  </label>
                </div>
              )}
            </fieldset>
          </div>

          {problem && <p className="mt-4 rounded-xl border border-red-100 bg-red-50 p-3 text-sm text-red-800" role="alert">{problem}</p>}
          <div className="mt-6 flex justify-end gap-3">
            <Button type="button" tone="ghost" onClick={onClose}>Cancel</Button>
            <Button type="submit" busy={busy} disabled={!ready}>Add student</Button>
          </div>
        </form>
      </Card>
    </div>
  );
};

export default AddStudent;
