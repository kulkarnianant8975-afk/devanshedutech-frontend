import React, { useState } from 'react';
import { portalApi, toPortalError, StudentMe } from '../api';
import { Button, Card, ErrorNote } from '../ui';

/** Shown first when a student signs in with the one-time password the office gave them. */
const ChangePassword: React.FC<{ forced: boolean; onDone: (me: StudentMe) => void }> = ({ forced, onDone }) => {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [again, setAgain] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const mismatch = again.length > 0 && next !== again;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (next !== again) return;
    setBusy(true);
    setError('');
    try {
      onDone(await portalApi.changePassword(current, next));
    } catch (err) {
      setError(toPortalError(err).message);
    } finally {
      setBusy(false);
    }
  };

  const field = 'w-full rounded-xl border border-gray-200 px-3 min-h-12 focus:outline-none focus:ring-2 focus:ring-primary';
  return (
    <Card className="mx-auto max-w-md p-8">
      <h1 className="text-xl font-bold text-secondary">{forced ? 'Choose your own password' : 'Change password'}</h1>
      {forced && <p className="mt-1 text-sm text-gray-500">The password you were given works once. Pick one only you know.</p>}
      <form onSubmit={submit} className="mt-5 space-y-4">
        <div>
          <label htmlFor="pw-current" className="block text-sm font-medium mb-1">{forced ? 'Password you were given' : 'Current password'}</label>
          <input id="pw-current" type="password" autoComplete="current-password" value={current} onChange={e => setCurrent(e.target.value)} className={field} />
        </div>
        <div>
          <label htmlFor="pw-next" className="block text-sm font-medium mb-1">New password</label>
          <input id="pw-next" type="password" autoComplete="new-password" value={next} onChange={e => setNext(e.target.value)} className={field} aria-describedby="pw-rule" />
          <p id="pw-rule" className="mt-1 text-xs text-gray-500">At least 8 characters.</p>
        </div>
        <div>
          <label htmlFor="pw-again" className="block text-sm font-medium mb-1">New password again</label>
          <input id="pw-again" type="password" autoComplete="new-password" value={again} onChange={e => setAgain(e.target.value)} className={field} aria-invalid={mismatch} />
          {mismatch && <p className="mt-1 text-xs text-red-700">The two passwords are different.</p>}
        </div>
        {error && <ErrorNote>{error}</ErrorNote>}
        <Button type="submit" busy={busy} disabled={!current || next.length < 8 || next !== again} className="w-full">Save password</Button>
      </form>
    </Card>
  );
};

export default ChangePassword;
