import React, { useCallback, useEffect, useState } from 'react';
import { Link, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { LogOut, UserRound } from 'lucide-react';
import Logo from '../components/Logo';
import { portalApi, StudentMe, toPortalError } from '../portal/api';
import { Card, ErrorNote, Spinner } from '../portal/ui';
import Login, { safeNext } from '../portal/pages/Login';
import ChangePassword from '../portal/pages/ChangePassword';
import Dashboard from '../portal/pages/Dashboard';
import Course from '../portal/pages/Course';
import TestDetails from '../portal/pages/TestDetails';
import Exam from '../portal/pages/Exam';
import Result from '../portal/pages/Result';
import Rankings from '../portal/pages/Rankings';
import ReviewList from '../portal/pages/ReviewList';
import Profile from '../portal/pages/Profile';
import WorkList from '../portal/work/WorkList';
import WorkPage from '../portal/work/WorkPage';
import PracticeHome from '../portal/practice/PracticeHome';
import PracticeTrack from '../portal/practice/PracticeTrack';
import PracticeProblem from '../portal/practice/PracticeProblem';

/**
 * The student portal: its own shell, signed in through the site's existing session.
 *
 * A link to any page inside it survives sign-in: an unsigned visitor is sent to the login page
 * with the address they wanted, and is returned to it afterwards.
 */
const Portal: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const [me, setMe] = useState<StudentMe | null>(null);
  const [state, setState] = useState<'checking' | 'signedOut' | 'signedIn' | 'notStudent' | 'unavailable'>('checking');
  const [problem, setProblem] = useState('');

  const check = useCallback(async () => {
    try {
      setMe(await portalApi.me());
      setState('signedIn');
    } catch (err) {
      const e = toPortalError(err);
      if (e.status === 401) setState('signedOut');
      else if (e.status === 403) setState('notStudent');
      else if (e.status === 404) setState('unavailable');
      else { setProblem(e.message); setState('unavailable'); }
    }
  }, []);

  useEffect(() => { check(); }, [check]);

  // Arriving from the public website by a link keeps that page's marketing tags loaded. One
  // fresh load of the portal's own address drops them (index.html leaves them out for /portal).
  useEffect(() => {
    const w = window as unknown as { __marketingTags?: boolean };
    if (w.__marketingTags) window.location.replace(window.location.href);
  }, []);

  const signOut = async () => {
    try { await portalApi.logout(); } catch { /* the session is gone either way */ }
    setMe(null);
    setState('signedOut');
    navigate('/portal/login');
  };

  if (state === 'checking') return <div className="min-h-screen bg-background"><Spinner /></div>;

  if (state === 'unavailable') {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-6">
        <Card className="max-w-md p-8 text-center">
          <div className="flex justify-center mb-4"><Logo /></div>
          <h1 className="text-xl font-bold text-secondary">The student portal is not open yet</h1>
          <p className="mt-2 text-sm text-gray-600">{problem || 'It will be available here soon. Ask at the office if you were told to sign in.'}</p>
          <Link to="/" className="mt-4 inline-block font-semibold text-primary underline">Back to the website</Link>
        </Card>
      </div>
    );
  }

  if (state === 'notStudent') {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-6">
        <Card className="max-w-md p-8 text-center">
          <h1 className="text-xl font-bold text-secondary">This area is for students</h1>
          <p className="mt-2 text-sm text-gray-600">You are signed in with a staff account. Tests are managed from the admin panel.</p>
          <div className="mt-4 flex justify-center gap-4">
            <Link to="/admin" className="font-semibold text-primary underline">Open the admin panel</Link>
            <button onClick={signOut} className="font-semibold text-secondary underline">Sign out</button>
          </div>
        </Card>
      </div>
    );
  }

  const onLoginPage = location.pathname.startsWith('/portal/login');
  if (state === 'signedOut') {
    if (!onLoginPage) return <Navigate to={`/portal/login?next=${encodeURIComponent(location.pathname + location.search)}`} replace />;
    return <Login onSignedIn={m => { setMe(m); setState('signedIn'); }} />;
  }
  // Signed in while on the login page: go to the page that was asked for, not just the dashboard.
  if (onLoginPage) return <Navigate to={safeNext(new URLSearchParams(location.search).get('next'))} replace />;

  // The exam fills the screen on its own: no navigation to wander off through.
  const inExam = /^\/portal\/test\/[^/]+\/exam/.test(location.pathname);
  if (inExam && !me?.mustChangePassword) {
    return <Routes><Route path="test/:testId/exam" element={<Exam />} /></Routes>;
  }

  return (
    <div className="min-h-screen bg-background">
      <a href="#portal-main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-white focus:px-4 focus:py-2 focus:shadow">Skip to content</a>
      <header className="border-b border-gray-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-3">
          <Link to="/portal" aria-label="Student portal home" className="shrink-0"><Logo /></Link>
          <nav aria-label="Portal" className="flex flex-wrap items-center gap-1 text-sm font-medium">
            <Link to="/portal" className="rounded-lg px-3 py-2 text-secondary hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">Dashboard</Link>
            <Link to="/portal/work" className="rounded-lg px-3 py-2 text-secondary hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">My work</Link>
            <Link to="/portal/practice" className="rounded-lg px-3 py-2 text-secondary hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">Practice</Link>
            <Link to="/portal/review" className="rounded-lg px-3 py-2 text-secondary hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">Review list</Link>
            <Link to="/portal/profile" className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-secondary hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
              <UserRound size={15} aria-hidden="true" /> <span className="max-w-[10rem] truncate">{me?.name ? me.name.split(' ')[0] : 'Profile'}</span><span className="sr-only">, your profile</span>
            </Link>
            <button onClick={signOut} className="inline-flex items-center gap-1 rounded-lg px-3 py-2 text-secondary hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
              <LogOut size={15} aria-hidden="true" /> Sign out
            </button>
          </nav>
        </div>
      </header>
      <main id="portal-main" className={/^\/portal\/practice\/[^/]+\/[^/]+/.test(location.pathname) ? 'mx-auto max-w-[1700px] px-4 py-5' : 'mx-auto max-w-6xl px-4 py-8'}>
        {me?.mustChangePassword ? (
          <ChangePassword forced onDone={setMe} />
        ) : (
          <Routes>
            <Route index element={<Dashboard />} />
            <Route path="password" element={<ChangePassword forced={false} onDone={m => { setMe(m); navigate('/portal'); }} />} />
            <Route path="course/:course" element={<Course />} />
            <Route path="course/:course/rankings" element={<Rankings />} />
            <Route path="test/:testId" element={<TestDetails />} />
            <Route path="result/:attemptId" element={<Result />} />
            <Route path="review" element={<ReviewList />} />
            <Route path="profile" element={<Profile />} />
            <Route path="work" element={<WorkList />} />
            <Route path="work/:id" element={<WorkPage />} />
            <Route path="practice" element={<PracticeHome />} />
            <Route path="practice/:track" element={<PracticeTrack />} />
            <Route path="practice/:track/:problem" element={<PracticeProblem />} />
            <Route path="*" element={<ErrorNote>That page does not exist. <Link to="/portal" className="underline">Go to the dashboard</Link>.</ErrorNote>} />
          </Routes>
        )}
      </main>
    </div>
  );
};

export default Portal;
