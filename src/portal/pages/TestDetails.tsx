import React, { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { CheckCircle2, CircleAlert, MonitorCheck, ShieldCheck } from 'lucide-react';
import { portalApi, toPortalError, TestDetails as Details } from '../api';
import { serverOffset } from '../examSync';
import { Button, Card, Chip, ErrorNote, Spinner, STATE, KIND_LABEL, formatDuration, formatWhen, timeZoneName, GRADING_LABEL } from '../ui';
import { InstructionList, InstructionsDialog } from './ExamInstructions';

const Row: React.FC<React.PropsWithChildren<{ label: string }>> = ({ label, children }) => (
  <div className="flex flex-col sm:flex-row sm:gap-4 py-2.5 border-b border-gray-100 last:border-0">
    <dt className="sm:w-44 shrink-0 text-sm text-gray-500">{label}</dt>
    <dd className="text-sm text-secondary">{children}</dd>
  </div>
);

export const fullscreenSupported = (): boolean =>
  typeof document !== 'undefined' && !!(document.documentElement.requestFullscreen) && document.fullscreenEnabled !== false;

interface Check { label: string; ok: boolean; note?: string; }

/** A short, ungraded look at whether this device is ready. Nothing here is recorded. */
const runChecks = async (t: Details): Promise<Check[]> => {
  const checks: Check[] = [];
  checks.push({ label: 'Internet connection', ok: navigator.onLine, note: navigator.onLine ? undefined : 'You appear to be offline.' });
  try {
    const before = Date.now();
    const me = await portalApi.me();
    const drift = Math.abs(serverOffset(me.serverNow, (before + Date.now()) / 2));
    checks.push({ label: 'Signed in and reaching the server', ok: true });
    checks.push({
      label: 'Clock', ok: true,
      note: drift > 60_000 ? 'Your device clock is off, which is fine: the timer uses our clock, not yours.' : undefined,
    });
  } catch {
    checks.push({ label: 'Signed in and reaching the server', ok: false, note: 'Could not reach the server. Check your connection and sign in again.' });
  }
  let storage = true;
  try { sessionStorage.setItem('portal-check', '1'); sessionStorage.removeItem('portal-check'); } catch { storage = false; }
  checks.push({ label: 'Browser can keep your place on refresh', ok: storage, note: storage ? undefined : 'Private browsing is blocking storage. Use a normal window.' });
  if (t.policy === 'STRICT') {
    const fs = fullscreenSupported();
    checks.push({ label: 'Fullscreen', ok: fs, note: fs ? undefined : 'This browser cannot go fullscreen. Use Chrome or Edge on a laptop, or tell your instructor before you start.' });
  }
  const hasLabs = (t.labs ?? []).length > 0;
  const small = window.innerWidth < (hasLabs ? 1000 : 360);
  checks.push({
    label: 'Screen size', ok: !small,
    note: !small ? undefined : hasLabs ? 'This test has coding or SQL labs, which need a laptop or desktop screen. On a phone the editor and the question will not fit side by side.'
      : 'This screen is very narrow. A larger phone or a laptop will be easier.',
  });
  return checks;
};

const TestDetails: React.FC = () => {
  const { testId = '' } = useParams();
  const navigate = useNavigate();
  const { data: t, isLoading, error, refetch } = useQuery({ queryKey: ['portal', 'test', testId], queryFn: () => portalApi.test(testId), staleTime: 5_000 });
  const [checks, setChecks] = useState<Check[] | null>(null);
  const [checking, setChecking] = useState(false);
  const [reading, setReading] = useState(false);

  if (isLoading) return <Spinner />;
  if (error || !t) return <ErrorNote onRetry={() => refetch()}>{toPortalError(error).message}</ErrorNote>;

  const strict = t.policy === 'STRICT';
  const practice = t.policy === 'PRACTICE';
  const resuming = t.state === 'IN_PROGRESS';

  const begin = async () => {
    // Fullscreen can only be asked for from a click, so it is asked for here, by the Start button.
    if (strict && fullscreenSupported() && !document.fullscreenElement) {
      try { await document.documentElement.requestFullscreen(); } catch { /* the exam page offers it again */ }
    }
    navigate(`/portal/test/${t.id}/exam`);
  };

  const last = t.attempts[t.attempts.length - 1];

  return (
    <div className="space-y-6">
      {reading && <InstructionsDialog t={t} onClose={() => setReading(false)} onStart={begin} startLabel={strict ? 'Start the exam in fullscreen' : 'Start the exam now'} />}
      <div>
        <p className="text-sm text-gray-500"><Link to="/portal" className="underline">Dashboard</Link> / <Link to={`/portal/course/${t.courseId}`} className="underline">{t.course}</Link> / {t.series}</p>
        <div className="mt-1 flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-bold text-secondary">{t.title}</h1>
          <Chip tone={STATE[t.state].tone}>{STATE[t.state].label}</Chip>
          {strict && <Chip tone="red"><ShieldCheck size={12} aria-hidden="true" /> Strict exam</Chip>}
          {practice && <Chip tone="blue">Practice · not ranked</Chip>}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
        {!practice && (
          <Card className="p-6">
            <h2 className="mb-3 font-bold text-secondary">Instructions</h2>
            <InstructionList t={t} />
          </Card>
        )}
        <Card className="p-6">
          <h2 className="font-bold text-secondary mb-2">{practice ? 'Before you begin' : 'Details'}</h2>
          <dl>
            <Row label="Type">{KIND_LABEL[t.kind] ?? t.kind}</Row>
            <Row label="Syllabus">{t.syllabus || 'As covered in class.'}</Row>
            <Row label="Questions and marks">
              {t.questions} question{t.questions === 1 ? '' : 's'}, {t.totalMarks} marks
              {t.sections.length > 1 && (
                <ul className="mt-1 list-disc pl-5 text-gray-600">
                  {t.sections.map((s, i) => <li key={i}>{s.title || `Section ${i + 1}`}: {s.questions} question{s.questions === 1 ? '' : 's'}, {s.marks} marks{s.countBest ? ` (solve any ${s.countBest}; your best ${s.countBest} count)` : s.mandatory ? ' (compulsory)' : ''}</li>)}
                </ul>
              )}
            </Row>
            <Row label="Negative marking">{t.negativeMarking ? 'Yes. A wrong answer loses marks; a blank answer does not.' : 'No.'}</Row>
            <Row label="Pass mark">{t.passPercent}%</Row>
            <Row label="Time limit">{formatDuration(t.durationSeconds)}</Row>
            <Row label="Opens">{t.opensAt ? `${formatWhen(t.opensAt)} (${timeZoneName()})` : 'Open now'}</Row>
            <Row label="Closes">{t.closesAt ? <>{formatWhen(t.closesAt)} ({timeZoneName()}). {t.lateStartRule}</> : 'No closing time.'}</Row>
            <Row label="Attempts">{t.attemptsUsed} of {t.attemptsAllowed} used</Row>
            <Row label="Ranking">{t.rankingPolicy === 'UNRANKED' ? 'Not ranked.' : t.rankingPolicy === 'BEST' ? 'Your best attempt is ranked.' : 'Your first attempt is the one ranked.'}</Row>
            <Row label="Results">{practice ? 'Shown as soon as you submit, with explanations.' : t.releaseAt ? `Released ${formatWhen(t.releaseAt)} or once marking is complete.` : 'Released by your instructor after the test closes.'}</Row>
            <Row label="Allowed tools">{t.allowedTools || 'Nothing beyond this page.'}</Row>
            {!practice && (
              <Row label="Rules">
                <ul className="list-disc pl-5 space-y-1">
                  {t.integrityRules && <li>{t.integrityRules}</li>}
                  <li>Stay on this page. Switching tab or app is recorded with the time.</li>
                  {strict && <li>The test runs in fullscreen, and copy, cut and paste are switched off inside it.</li>}
                  <li>Each time you leave the page you get a warning. After {t.strikeThreshold} times your instructor reviews the attempt.</li>
                  {t.autoSubmitAt
                    ? <li><strong>If you leave {t.autoSubmitAt} times, the test is submitted automatically</strong> with the answers you have saved, and you cannot continue it.</li>
                    : <li>Nothing is submitted automatically.</li>}
                  <li>A lost connection is not held against you: your answers are kept and sent when you are back.</li>
                  <li>You can ask for a review of any decision. No camera, microphone or screen recording is used.</li>
                </ul>
              </Row>
            )}
          </dl>
        </Card>
        </div>

        <div className="space-y-4">
          <Card className="p-6">
            {t.canStart ? (
              <>
                <h2 className="font-bold text-secondary">{resuming ? 'You have already started' : 'Ready?'}</h2>
                <p className="mt-1 text-sm text-gray-600">
                  {resuming ? 'The timer has kept running. Your saved answers are waiting.' : `The timer starts when you press Start and runs for ${formatDuration(t.durationSeconds)}.`}
                </p>
                {(t.labs ?? []).length > 0 && (
                  <p className={`mt-3 rounded-xl p-3 text-sm ${window.innerWidth < 1000 ? 'bg-amber-50 text-amber-900' : 'bg-gray-50 text-gray-700'}`} role={window.innerWidth < 1000 ? 'alert' : undefined}>
                    This test has {t.labs!.map(l => l === 'CODING' ? 'a coding console' : l === 'SQL' ? 'an SQL lab' : 'a data science studio').join(' and ')}.
                    {window.innerWidth < 1000 ? ' Your screen is small for it: switch to a laptop or desktop before you start, because the timer will not wait.' : ' Use a laptop or desktop.'}
                  </p>
                )}
                {!practice && !resuming && <p className="mt-3 text-sm text-gray-600">Pressing Start shows the instructions first. The timer starts only after you accept them.</p>}
                {/* An exam is never started by one stray click: the instructions come first. */}
                <Button className="mt-4 w-full" onClick={() => (practice || resuming ? begin() : setReading(true))}>
                  {resuming ? 'Resume attempt' : 'Start test'}
                </Button>
              </>
            ) : (
              <>
                <h2 className="font-bold text-secondary">{STATE[t.state].label}</h2>
                <p className="mt-1 text-sm text-gray-600">{t.reason}</p>
                {last && (
                  <div className="mt-4 rounded-xl bg-gray-50 p-3 text-sm">
                    <p className="text-gray-500">Receipt</p>
                    <p className="font-mono font-semibold text-secondary">{last.receiptId}</p>
                    <p className="text-gray-500">{formatWhen(last.submittedAt)} · {GRADING_LABEL[last.status] ?? last.status}</p>
                    <Link to={`/portal/result/${last.id}`} className="mt-2 inline-block font-semibold text-primary underline">
                      {t.resultsReleased ? 'See your result' : 'See submission'}
                    </Link>
                  </div>
                )}
              </>
            )}
          </Card>

          <Card className="p-6">
            <h2 className="font-bold text-secondary flex items-center gap-2"><MonitorCheck size={18} className="text-primary" aria-hidden="true" /> Check this device</h2>
            <p className="mt-1 text-sm text-gray-600">Takes a few seconds. Not graded and not recorded.</p>
            <Button tone="ghost" className="mt-3 w-full" busy={checking} onClick={async () => { setChecking(true); setChecks(await runChecks(t)); setChecking(false); }}>
              Run the check
            </Button>
            {checks && (
              <ul className="mt-4 space-y-2" aria-live="polite">
                {checks.map(c => (
                  <li key={c.label} className="flex items-start gap-2 text-sm">
                    {c.ok ? <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-emerald-600" aria-label="OK" /> : <CircleAlert size={16} className="mt-0.5 shrink-0 text-red-600" aria-label="Problem" />}
                    <span><span className="font-medium text-secondary">{c.label}</span>{c.note && <span className="block text-gray-500">{c.note}</span>}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
};

export default TestDetails;
