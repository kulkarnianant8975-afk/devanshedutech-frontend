import React, { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Lock, Phone } from 'lucide-react';
import Logo from '../../components/Logo';
import { portalApi, toPortalError, StudentMe } from '../api';
import { Button, Card, ErrorNote } from '../ui';

/** Only paths inside the portal are followed after sign-in, so a link cannot send a student elsewhere. */
export const safeNext = (next: string | null): string =>
  next && next.startsWith('/portal') && !next.startsWith('/portal/login') ? next : '/portal';

const Login: React.FC<{ onSignedIn: (me: StudentMe) => void }> = ({ onSignedIn }) => {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const me = await portalApi.login(identifier.trim(), password);
      onSignedIn(me);
      navigate(safeNext(params.get('next')), { replace: true });
    } catch (err) {
      setError(toPortalError(err).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-background flex items-center justify-center px-4 py-10">
      <Card className="w-full max-w-md p-8">
        <div className="flex justify-center mb-6"><Logo /></div>
        <h1 className="text-2xl font-bold text-secondary text-center">Student Portal</h1>
        <p className="mt-1 text-sm text-gray-500 text-center">Sign in with the mobile number you gave at admission.</p>
        <form onSubmit={submit} className="mt-6 space-y-4" noValidate>
          <div>
            <label htmlFor="portal-id" className="block text-sm font-medium text-secondary mb-1">Mobile number or email</label>
            <div className="relative">
              <Phone size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" aria-hidden="true" />
              <input id="portal-id" autoComplete="username" inputMode="email" required value={identifier}
                onChange={e => setIdentifier(e.target.value)}
                className="w-full rounded-xl border border-gray-200 pl-10 pr-3 min-h-12 focus:outline-none focus:ring-2 focus:ring-primary" />
            </div>
          </div>
          <div>
            <label htmlFor="portal-pw" className="block text-sm font-medium text-secondary mb-1">Password</label>
            <div className="relative">
              <Lock size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" aria-hidden="true" />
              <input id="portal-pw" type="password" autoComplete="current-password" required value={password}
                onChange={e => setPassword(e.target.value)}
                className="w-full rounded-xl border border-gray-200 pl-10 pr-3 min-h-12 focus:outline-none focus:ring-2 focus:ring-primary" />
            </div>
          </div>
          {error && <ErrorNote>{error}</ErrorNote>}
          <Button type="submit" busy={busy} disabled={!identifier.trim() || !password} className="w-full">Sign in</Button>
        </form>
        <p className="mt-6 text-xs text-gray-500 text-center">
          Forgot your password, or do not have one yet? Ask at the office and they will give you a new one.
        </p>
      </Card>
    </div>
  );
};

export default Login;
