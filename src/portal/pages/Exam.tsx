import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Bookmark, ChevronLeft, ChevronRight, Cloud, CloudOff, Eraser, Flag, Info, LayoutGrid, Lightbulb, Loader2, Lock, Maximize, ShieldAlert, Wifi, WifiOff, X,
} from 'lucide-react';
import { LabStatus, PaperQuestion, PaperView, Receipt, ResponseValue, SectionTimers, isLab, portalApi, toPortalError } from '../api';
import CodeWorkspace from '../lab/CodeWorkspace';
import SqlWorkspace from '../lab/SqlWorkspace';
import DataStudio from '../lab/DataStudio';
import {
  Answers, applySaved, change, counts, forgetLease, formatClock, fromServer, hasPending, isAnswered, paletteState, pending,
  recallLease, rememberLease, remainingMs, saveState, serverOffset, visit,
} from '../examSync';
import { Button, Card, Chip, ErrorNote, Spinner, TYPE_LABEL, cx, formatWhen, GRADING_LABEL, useDialogFocus } from '../ui';
import { fullscreenSupported } from './TestDetails';
import { InstructionsDialog } from './ExamInstructions';
import { PhotoKind, useCameraWatch } from '../proctor/cameraWatch';

/** How long the test's window may be out of use before it counts as leaving the test. Shorter than this is a flicker. */
const LEFT_WINDOW_MS = 2000;

type Phase = 'loading' | 'conflict' | 'running' | 'taken' | 'submitting' | 'done' | 'error';

interface Notice { title: string; message: string; tone: 'warn' | 'info'; }

const FINALIZED: Record<string, string> = {
  STUDENT: 'Submitted by you.', EXPIRY: 'Time ran out, so your saved answers were submitted for you.',
  STAFF: 'Your instructor closed the test. Your saved answers were submitted.',
  POLICY: 'You left the test too many times, so it was submitted automatically, as the rules said before you started. The answers you had saved are kept and will be marked. If this was a mistake, tell your instructor.',
};

const Exam: React.FC = () => {
  const { testId = '' } = useParams();
  const navigate = useNavigate();
  // The same instructions the student accepted before starting, to read again at any time.
  const { data: details } = useQuery({ queryKey: ['portal', 'test', testId], queryFn: () => portalApi.test(testId), staleTime: 300_000 });
  const [showRules, setShowRules] = useState(false);
  const queryClient = useQueryClient();

  const [phase, setPhaseState] = useState<Phase>('loading');
  const [paper, setPaper] = useState<PaperView | null>(null);
  const [answers, setAnswersState] = useState<Answers>({});
  const [index, setIndex] = useState(0);
  const [offset, setOffset] = useState(0);
  const [deadline, setDeadline] = useState<string>('');
  const [, setTick] = useState(0);
  const [online, setOnline] = useState(typeof navigator === 'undefined' ? true : navigator.onLine);
  const [inFlight, setInFlight] = useState(false);
  const [lastSavedAt, setLastSavedAt] = useState<number | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [toast, setToast] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [errorText, setErrorText] = useState('');
  const [strikes, setStrikes] = useState(0);
  const [needFullscreen, setNeedFullscreen] = useState(false);
  const [textSize, setTextSize] = useState(16);
  const [labStatus, setLabStatus] = useState<LabStatus | null>(null);
  const [timers, setTimersState] = useState<SectionTimers>({});
  const [bookmarks, setBookmarks] = useState<Set<string>>(new Set());
  const [hints, setHints] = useState<Record<string, string>>({});

  // The async work below must read the latest values, not the ones from the render that started
  // it. So answers and phase are written to a ref and to state together, in one place each.
  const answersRef = useRef<Answers>({});
  const paperRef = useRef<PaperView | null>(null);
  const leaseRef = useRef<string | null>(null);
  const attemptRef = useRef<string | null>(null);
  const phaseRef = useRef<Phase>('loading');
  const flushing = useRef(false);
  const retryTimer = useRef<number | undefined>(undefined);
  const flushRef = useRef<() => Promise<boolean>>(async () => false);
  const timersRef = useRef<SectionTimers>({});
  const offsetRef = useRef(0);

  const setTimers = useCallback((next: SectionTimers) => { timersRef.current = next; setTimersState(next); }, []);
  /** True once a timed section has used its own time. Judged on the server's clock, like the main timer. */
  const sectionLocked = useCallback((sectionId: string): boolean => {
    const t = timersRef.current[sectionId];
    return !!t && (t.locked || (!!t.closesAt && remainingMs(t.closesAt, offsetRef.current) <= 0));
  }, []);

  const setPhase = useCallback((next: Phase) => { phaseRef.current = next; setPhaseState(next); }, []);
  const updateAnswers = useCallback((fn: (a: Answers) => Answers) => {
    const next = fn(answersRef.current);
    if (next === answersRef.current) return;
    answersRef.current = next;
    setAnswersState(next);
  }, []);

  const questions = useMemo(() => paper?.sections.flatMap(s => s.questions.map(q => ({ q, section: s }))) ?? [], [paper]);
  const current = questions[index];
  const policy = paper?.test.policy ?? 'STANDARD';
  const strict = policy === 'STRICT';
  const watched = policy !== 'PRACTICE';
  // An approved adjustment can leave copy and paste on for a student who needs assistive software.
  const guarded = strict && !paper?.clipboardAllowed;
  const sectionId = current?.section.id;

  useEffect(() => { offsetRef.current = offset; }, [offset]);

  // ---------------------------------------------------------------- start, resume, finish

  const begin = useCallback((view: PaperView) => {
    attemptRef.current = view.attemptId;
    leaseRef.current = view.lease;
    if (view.lease) rememberLease(testId, view.attemptId, view.lease);
    paperRef.current = view;
    setPaper(view);
    // Opening the test shows its first question, so that one counts as seen straight away.
    const first = view.sections.flatMap(s => s.questions)[0];
    updateAnswers(() => (first ? visit(fromServer(view.answers), first.id) : fromServer(view.answers)));
    setOffset(serverOffset(view.serverNow));
    setDeadline(view.deadlineAt);
    setStrikes(view.strikes);
    setTimers(view.sectionTimers ?? {});
    setBookmarks(new Set(view.bookmarks ?? []));
    setNeedFullscreen(view.test.policy === 'STRICT' && fullscreenSupported() && !document.fullscreenElement);
    // A paper with labs asks once what can run, so only working languages are offered.
    if (view.sections.some(s => s.questions.some(x => isLab(x.type)))) {
      portalApi.labStatus().then(setLabStatus).catch(() => setLabStatus({ available: false, languages: [], sql: false, ds: false }));
    }
    setPhase('running');
  }, [testId, setPhase, updateAnswers, setTimers]);

  const finish = useCallback(async (known?: Receipt) => {
    window.clearTimeout(retryTimer.current);
    let r = known;
    if (!r && attemptRef.current) {
      try {
        const got = await portalApi.attempt(attemptRef.current, leaseRef.current);
        if (!('sections' in got)) r = got;
      } catch { /* shown below without the receipt number */ }
    }
    forgetLease(testId);
    setReceipt(r ?? null);
    setConfirming(false);
    setPhase('done');
    queryClient.invalidateQueries({ queryKey: ['portal'] });
    if (document.fullscreenElement) document.exitFullscreen().catch(() => undefined);
  }, [queryClient, testId, setPhase]);

  const load = useCallback(async (takeover = false) => {
    setPhase('loading');
    const remembered = takeover ? null : recallLease(testId);
    try {
      if (remembered) {
        const got = await portalApi.attempt(remembered.attemptId, remembered.lease);
        if ('sections' in got) return begin(got);
        attemptRef.current = remembered.attemptId;
        return finish(got);
      }
      begin(await portalApi.start(testId, takeover));
    } catch (err) {
      const e = toPortalError(err);
      if (e.status === 401) return navigate(`/portal/login?next=${encodeURIComponent(`/portal/test/${testId}/exam`)}`, { replace: true });
      if (e.code === 'ACTIVE_ELSEWHERE') return setPhase('conflict');
      // The lease this tab remembered is no longer the live one: another tab or device took over.
      if (e.code === 'SESSION_CONFLICT' && remembered) { forgetLease(testId); return setPhase('conflict'); }
      if (e.code === 'FINISHED' && remembered) { attemptRef.current = remembered.attemptId; return finish(); }
      setErrorText(e.message);
      setPhase('error');
    }
  }, [begin, finish, navigate, testId, setPhase]);

  // Start exactly once per visit. Starting twice in the same instant would look, to the server,
  // like a second tab opening the same test.
  const confirmRef = useDialogFocus<HTMLDivElement>(confirming && phase === 'running', () => setConfirming(false));
  const noticeRef = useDialogFocus<HTMLDivElement>(!!notice, () => setNotice(null));
  const paletteRef = useDialogFocus<HTMLDivElement>(paletteOpen, () => setPaletteOpen(false));
  const fullscreenRef = useDialogFocus<HTMLDivElement>(needFullscreen && !notice && phase === 'running');

  const booted = useRef(false);
  useEffect(() => {
    if (booted.current) return;
    booted.current = true;
    load();
  }, [load]);
  useEffect(() => () => window.clearTimeout(retryTimer.current), []);

  // ---------------------------------------------------------------- saving

  /** One reaction to a refused request, wherever it came from. Returns true when it was dealt with. */
  const handleRefusal = useCallback((err: unknown): boolean => {
    const e = toPortalError(err);
    if (e.offline) { setOnline(false); return true; }
    if (e.code === 'FINISHED') { finish(); return true; }
    if (e.code === 'SESSION_CONFLICT') { setPhase('taken'); return true; }
    if (e.status === 401) {
      setNotice({ tone: 'warn', title: 'You have been signed out', message: 'Sign in again in a new tab, then come back here. Your answers are still on this screen and will be sent.' });
      return true;
    }
    return e.code === 'RETRY' || e.code === 'SLOW_DOWN';
  }, [finish, setPhase]);

  const flush = useCallback(async (): Promise<boolean> => {
    if (flushing.current || !attemptRef.current || !leaseRef.current) return false;
    const items = pending(answersRef.current);
    if (items.length === 0) return true;
    flushing.current = true;
    setInFlight(true);
    try {
      const res = await portalApi.save(attemptRef.current, leaseRef.current, items);
      setOnline(true);
      setLastSavedAt(Date.now());
      setOffset(serverOffset(res.serverNow));
      setDeadline(res.deadlineAt);
      const applied = applySaved(answersRef.current, res.saved);
      updateAnswers(() => applied.answers);
      if (applied.replaced.length) {
        const timedOut = applied.replaced.some(id => {
          const s = paperRef.current?.sections.find(x => x.questions.some(q => q.id === id));
          return !!s && sectionLocked(s.id);
        });
        setToast(timedOut ? 'That section\u2019s time is up. The answer saved in time is kept.' : 'An answer was updated from another tab. The newer one is shown.');
      }
      return true;
    } catch (err) {
      handleRefusal(err);
      // Whatever went wrong, the work stays here and is sent again shortly.
      window.clearTimeout(retryTimer.current);
      retryTimer.current = window.setTimeout(() => {
        if (phaseRef.current === 'running' || phaseRef.current === 'submitting') flushRef.current();
      }, 3000);
      return false;
    } finally {
      flushing.current = false;
      setInFlight(false);
    }
  }, [handleRefusal, updateAnswers, sectionLocked]);

  useEffect(() => { flushRef.current = flush; }, [flush]);

  // Tell the server which section is on screen. That is what measures time per section, and
  // what starts the clock of a section that has its own limit.
  useEffect(() => {
    if (phase !== 'running' || !sectionId || !attemptRef.current || !leaseRef.current) return;
    let cancelled = false;
    portalApi.focusSection(attemptRef.current, leaseRef.current, sectionId)
      .then(res => { if (!cancelled) { setTimers(res.sectionTimers); setOffset(serverOffset(res.serverNow)); } })
      .catch(err => { handleRefusal(err); });
    return () => { cancelled = true; };
  }, [phase, sectionId, setTimers, handleRefusal]);

  // Save shortly after each change, rather than on every keystroke.
  useEffect(() => {
    if (phase !== 'running' || !hasPending(answers)) return;
    const t = window.setTimeout(flush, 900);
    return () => window.clearTimeout(t);
  }, [answers, phase, flush]);

  const submitNow = useCallback(async () => {
    if (!attemptRef.current || !leaseRef.current) return;
    setConfirming(false);
    setPhase('submitting');
    // Send what is left first. If that cannot be done, the server still has every earlier save.
    for (let i = 0; i < 3 && hasPending(answersRef.current); i++) {
      if (await flush()) break;
      await new Promise(r => window.setTimeout(r, 1200));
    }
    const attempt = async () => {
      try {
        finish(await portalApi.submit(attemptRef.current!, leaseRef.current!));
      } catch (err) {
        const e = toPortalError(err);
        if (e.code === 'SESSION_CONFLICT') return setPhase('taken');
        if (e.offline) setOnline(false);
        retryTimer.current = window.setTimeout(attempt, 3000);
      }
    };
    attempt();
  }, [finish, flush, setPhase]);

  // ---------------------------------------------------------------- clock and heartbeat

  useEffect(() => {
    if (phase !== 'running') return;
    const t = window.setInterval(() => setTick(n => n + 1), 500);
    return () => window.clearInterval(t);
  }, [phase]);

  const left = deadline ? remainingMs(deadline, offset) : Number.POSITIVE_INFINITY;

  useEffect(() => {
    if (phase === 'running' && left <= 0) submitNow();
  }, [left, phase, submitNow]);

  // Read out the time at the moments it matters, not every second.
  const minutesLeft = Math.ceil(left / 60000);
  const announce = phase !== 'running' ? '' : minutesLeft === 5 ? '5 minutes left.' : minutesLeft === 1 ? '1 minute left.' : '';

  useEffect(() => {
    if (phase !== 'running') return;
    const beat = async () => {
      if (!attemptRef.current || !leaseRef.current) return;
      try {
        const res = await portalApi.heartbeat(attemptRef.current, leaseRef.current);
        setOnline(true);
        setOffset(serverOffset(res.serverNow));
        setDeadline(res.deadlineAt);
        setStrikes(res.strikes);
      } catch (err) { handleRefusal(err); }
    };
    const t = window.setInterval(beat, 20_000);
    return () => window.clearInterval(t);
  }, [phase, handleRefusal]);

  // ---------------------------------------------------------------- integrity and connection

  /** What the server said about something the page or the camera reported: a warning, or the end of the exam. */
  const applyResult = useCallback((res: Awaited<ReturnType<typeof portalApi.event>>, camera = false) => {
    setStrikes(res.strikes);
    if (res.action === 'SUBMITTED') { setNotice(null); return finish(); }
    if (res.message && (res.action === 'WARN' || res.action === 'FLAGGED')) {
      const last = res.threshold - res.strikes === 1 && (paperRef.current?.test.autoSubmitAt ?? 0) > 0;
      setNotice({ tone: 'warn', title: last ? 'Last warning' : res.action === 'FLAGGED' ? 'Your instructor will review this attempt' : camera ? 'The camera saw something' : 'Please stay on the test', message: res.message });
    }
  }, [finish]);

  const sendEvent = useCallback(async (type: string, durationMs?: number, detail?: string) => {
    if (!attemptRef.current || !leaseRef.current || phaseRef.current !== 'running') return;
    try { applyResult(await portalApi.event(attemptRef.current, leaseRef.current, type, durationMs, detail)); }
    catch (err) { handleRefusal(err); }
  }, [applyResult, handleRefusal]);

  // ---------------------------------------------------------------- the camera watch

  const sendPhoto = useCallback(async (kind: PhotoKind, photo: Blob) => {
    if (!attemptRef.current || !leaseRef.current || phaseRef.current !== 'running') return;
    try { applyResult(await portalApi.cameraPhoto(attemptRef.current, leaseRef.current, kind, photo), true); }
    catch (err) {
      // A photo that could not be sent is not worth interrupting an exam for; a refusal that ends the session is.
      const status = (err as { response?: { status?: number } })?.response?.status;
      if (status === 401 || status === 409 || status === 410) handleRefusal(err);
    }
  }, [applyResult, handleRefusal]);
  const cameraWatched = phase === 'running' && watched && !!paper?.test.camera;
  const { videoRef: cameraVideo, state: cameraState } = useCameraWatch(cameraWatched, sendPhoto, sendEvent);

  useEffect(() => {
    if (phase !== 'running') return;
    let hiddenAt = 0, offlineAt = 0, lastBlur = 0, lastClipboard = 0, blurAt = 0, hiddenWhileAway = false;

    const onVisibility = () => {
      if (document.hidden) { hiddenAt = Date.now(); hiddenWhileAway = true; flush(); return; }
      if (watched && hiddenAt) sendEvent('VISIBILITY_HIDDEN', Date.now() - hiddenAt);
      hiddenAt = 0;
    };
    // The window lost focus with the page still on screen: another program, another browser
    // window, a second monitor. How long it lasted decides what it was. It is judged when the
    // student comes back, as a change of tab is.
    const onBlur = () => {
      if (!watched || document.hidden) return;
      if (!blurAt) { blurAt = Date.now(); hiddenWhileAway = false; }
    };
    const onFocus = () => {
      if (!blurAt) return;
      const away = Date.now() - blurAt;
      blurAt = 0;
      if (!watched) return;
      // A change of tab while away has already been reported by the page going hidden.
      if (hiddenWhileAway) { hiddenWhileAway = false; return; }
      if (away >= LEFT_WINDOW_MS) {
        // Long enough to have been somewhere else: warned and counted like a change of tab.
        sendEvent('WINDOW_LEFT', away);
      } else if (Date.now() - lastBlur >= 10_000) {
        // A flicker (a system pop-up, a slip of the mouse): noted for the teacher, never counted.
        lastBlur = Date.now();
        sendEvent('WINDOW_BLUR', away);
      }
    };
    const onFullscreen = () => {
      if (!strict) return;
      if (!document.fullscreenElement) { setNeedFullscreen(true); sendEvent('FULLSCREEN_EXIT'); }
      else setNeedFullscreen(false);
    };
    const onOnline = () => {
      setOnline(true);
      if (offlineAt) sendEvent('OFFLINE', Date.now() - offlineAt);
      offlineAt = 0;
      flush();
    };
    const onOffline = () => { setOnline(false); offlineAt = Date.now(); };
    // Strict exams switch off copy, cut, paste and drag. The clipboard itself is never read.
    const block = (e: Event) => {
      e.preventDefault();
      setToast('Copy, cut and paste are switched off during this exam.');
      if (Date.now() - lastClipboard > 10_000) { lastClipboard = Date.now(); sendEvent('CLIPBOARD_BLOCKED', undefined, e.type); }
    };
    const onUnload = (e: BeforeUnloadEvent) => { if (hasPending(answersRef.current)) { e.preventDefault(); e.returnValue = ''; } };

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('blur', onBlur);
    window.addEventListener('focus', onFocus);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    window.addEventListener('beforeunload', onUnload);
    document.addEventListener('fullscreenchange', onFullscreen);
    const blocked = ['copy', 'cut', 'paste', 'contextmenu', 'dragstart', 'drop'];
    // In the capture phase, so the code editors are covered as well as ordinary text.
    if (guarded) blocked.forEach(n => document.addEventListener(n, block, true));

    return () => {
      // Everything goes back to normal the moment the exam screen is left.
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('beforeunload', onUnload);
      document.removeEventListener('fullscreenchange', onFullscreen);
      if (guarded) blocked.forEach(n => document.removeEventListener(n, block, true));
    };
  }, [phase, strict, guarded, watched, flush, sendEvent]);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(''), 4000);
    return () => window.clearTimeout(t);
  }, [toast]);

  // ---------------------------------------------------------------- answering

  const go = (to: number) => {
    if (to < 0 || to >= questions.length) return;
    flush();
    // A section whose time is up can still be read, but nothing about it changes any more.
    if (!sectionLocked(questions[to].section.id)) updateAnswers(a => visit(a, questions[to].q.id));
    setIndex(to);
    setPaletteOpen(false);
  };

  const setResponse = (q: PaperQuestion, response: ResponseValue | null) => updateAnswers(a => change(a, q.id, { response }));
  const toggleFlag = (q: PaperQuestion) => updateAnswers(a => change(a, q.id, { flagged: !(a[q.id]?.flagged) }));

  const toggleBookmark = async (q: PaperQuestion) => {
    if (!attemptRef.current) return;
    const on = !bookmarks.has(q.id);
    setBookmarks(prev => { const next = new Set(prev); if (on) next.add(q.id); else next.delete(q.id); return next; });
    try {
      await portalApi.bookmark(attemptRef.current, q.id, on);
    } catch {
      setBookmarks(prev => { const next = new Set(prev); if (on) next.delete(q.id); else next.add(q.id); return next; });
      setToast('The bookmark could not be saved. Try again in a moment.');
    }
  };

  const showHint = async (q: PaperQuestion) => {
    if (!attemptRef.current || !leaseRef.current) return;
    try {
      const res = await portalApi.hint(attemptRef.current, leaseRef.current, q.id);
      setHints(h => ({ ...h, [q.id]: res.hint ?? 'There is no hint for this question.' }));
    } catch (err) {
      if (!handleRefusal(err)) setToast(toPortalError(err).message);
    }
  };

  // ---------------------------------------------------------------- screens around the exam

  if (phase === 'loading') return <div className="min-h-screen bg-background"><Spinner label="Opening your test…" /></div>;

  if (phase === 'error') {
    return (
      <div className="min-h-screen bg-background p-6"><div className="mx-auto max-w-xl space-y-4">
        <ErrorNote onRetry={() => load()}>{errorText}</ErrorNote>
        <Link to={`/portal/test/${testId}`} className="font-semibold text-primary underline">Back to the test details</Link>
      </div></div>
    );
  }

  if (phase === 'conflict' || phase === 'taken') {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-6">
        <Card className="max-w-lg p-8">
          <ShieldAlert className="text-primary" size={32} aria-hidden="true" />
          <h1 className="mt-3 text-xl font-bold text-secondary">
            {phase === 'taken' ? 'This test was continued somewhere else' : 'This test is open in another tab or on another device'}
          </h1>
          <p className="mt-2 text-sm text-gray-600">
            A test can be open in one place at a time. {phase === 'taken' ? 'This tab has stopped saving. ' : ''}
            You can continue here: the other one will stop saving, your saved answers carry over, and the switch is noted for your instructor.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Button onClick={() => load(true)}>Continue here</Button>
            <Button tone="ghost" onClick={() => navigate(`/portal/test/${testId}`)}>Go back</Button>
          </div>
        </Card>
      </div>
    );
  }

  if (phase === 'done') {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-6">
        <Card className="w-full max-w-lg p-8 text-center">
          <h1 className="text-2xl font-bold text-secondary">Submitted</h1>
          <p className="mt-1 text-sm text-gray-600">{receipt ? FINALIZED[receipt.finalizedBy ?? 'STUDENT'] : 'Your test is in.'}</p>
          {receipt && (
            <dl className="mt-6 rounded-2xl bg-gray-50 p-5 text-left text-sm">
              <div className="flex justify-between gap-4 py-1"><dt className="text-gray-500">Receipt</dt><dd className="font-mono font-bold text-secondary">{receipt.receiptId}</dd></div>
              <div className="flex justify-between gap-4 py-1"><dt className="text-gray-500">Received</dt><dd className="text-secondary">{formatWhen(receipt.submittedAt)}</dd></div>
              <div className="flex justify-between gap-4 py-1"><dt className="text-gray-500">Status</dt><dd className="text-secondary text-right">{GRADING_LABEL[receipt.status] ?? receipt.status}</dd></div>
            </dl>
          )}
          <p className="mt-4 text-sm text-gray-600">
            {receipt?.resultsReleased ? 'Your result is ready.' : `Results are released after the test closes${receipt?.releaseAt ? ` (planned for ${formatWhen(receipt.releaseAt)})` : ''}.`}
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            {receipt && <Button onClick={() => navigate(`/portal/result/${receipt.attemptId}`)}>{receipt.resultsReleased ? 'See result' : 'See submission'}</Button>}
            <Button tone="ghost" onClick={() => navigate('/portal')}>Dashboard</Button>
          </div>
        </Card>
      </div>
    );
  }

  if (!paper || !current) return <div className="min-h-screen bg-background p-6"><ErrorNote>This test has no questions.</ErrorNote></div>;

  const q = current.q;
  const a = answers[q.id];
  const state = saveState(answers, inFlight, online);
  const tally = counts(questions.map(x => x.q.id), answers);
  // In a "solve any N" section, N answers are enough.
  const mandatoryMissing = paper.sections.filter(s => s.mandatory && (s.countBest
    ? s.questions.filter(x => isAnswered(answers[x.id]?.response)).length < s.countBest
    : s.questions.some(x => !isAnswered(answers[x.id]?.response)))).length;
  const urgent = left < 5 * 60 * 1000;
  const submitting = phase === 'submitting';
  const lab = isLab(q.type);
  const timer = timers[current.section.id];
  const sectionLeft = timer?.closesAt ? remainingMs(timer.closesAt, offset) : null;
  const locked = !!timer && (timer.locked || (sectionLeft != null && sectionLeft <= 0));
  const lockedNow = (id: string) => {
    const t = timers[id];
    return !!t && (t.locked || (!!t.closesAt && remainingMs(t.closesAt, offset) <= 0));
  };
  const nextOpen = questions.findIndex((x, i) => i > index && x.section.id !== current.section.id && !lockedNow(x.section.id));
  const canHint = policy === 'PRACTICE' && (paper.hints ?? []).includes(q.id);

  const palette = (
    <nav aria-label="Questions">
      {paper.sections.map((s, si) => {
        const start = paper.sections.slice(0, si).reduce((n, x) => n + x.questions.length, 0);
        return (
          <div key={s.id} className="mb-4">
            <button type="button" onClick={() => go(start)} className="mb-1 min-h-7 rounded text-left text-xs font-semibold uppercase tracking-wide text-gray-500 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
              {s.title || `Section ${si + 1}`}{s.countBest ? ` · solve any ${s.countBest}` : s.mandatory ? ' · compulsory' : ''}
              {s.timeLimitSeconds ? (lockedNow(s.id) ? ' · time up' : ` · ${Math.round(s.timeLimitSeconds / 60)} min of its own`) : ''}
            </button>
            <ol className="grid grid-cols-6 gap-1.5 lg:grid-cols-5">
              {s.questions.map((x, i) => {
                const n = start + i;
                const st = paletteState(answers[x.id]);
                const flagged = !!answers[x.id]?.flagged;
                return (
                  <li key={x.id}>
                    <button type="button" onClick={() => go(n)} aria-current={n === index ? 'true' : undefined}
                      aria-label={`Question ${n + 1}, ${st}${flagged ? ', marked for review' : ''}`}
                      className={cx('relative h-10 w-full rounded-lg border text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1',
                        st === 'answered' && 'border-emerald-600 bg-emerald-600 text-white',
                        st === 'unanswered' && 'border-amber-400 bg-amber-50 text-amber-900',
                        st === 'unseen' && 'border-gray-200 bg-white text-gray-600',
                        n === index && 'ring-2 ring-secondary ring-offset-1')}>
                      {n + 1}
                      {flagged && <span className="absolute -right-1 -top-1 h-3 w-3 rounded-full border-2 border-white bg-violet-600" aria-hidden="true" />}
                    </button>
                  </li>
                );
              })}
            </ol>
          </div>
        );
      })}
      <ul className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1.5 text-xs text-gray-600">
        <li className="flex items-center gap-1.5"><span className="h-3 w-3 rounded bg-emerald-600" aria-hidden="true" /> Answered ({tally.answered})</li>
        <li className="flex items-center gap-1.5"><span className="h-3 w-3 rounded border border-amber-400 bg-amber-50" aria-hidden="true" /> Not answered ({tally.unanswered})</li>
        <li className="flex items-center gap-1.5"><span className="h-3 w-3 rounded border border-gray-300 bg-white" aria-hidden="true" /> Not seen ({tally.unseen})</li>
        <li className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-full bg-violet-600" aria-hidden="true" /> For review ({tally.flagged})</li>
      </ul>
    </nav>
  );

  return (
    <div className={cx('min-h-screen bg-background', guarded && 'select-none')}>
      <p className="sr-only" role="status" aria-live="assertive">{announce}</p>
      {showRules && details && <InstructionsDialog t={details} onClose={() => setShowRules(false)} />}

      <header className="sticky top-0 z-30 border-b border-gray-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
          <div className="min-w-0 flex-1">
            <p className="truncate font-bold text-secondary">{paper.test.title}</p>
            <p className="text-xs text-gray-500">
              {strict ? 'Strict exam' : policy === 'PRACTICE' ? 'Practice' : 'Exam'}
              {watched && strikes > 0 ? (paper.test.camera ? ` · warning ${strikes} of ${paper.test.autoSubmitAt || paper.test.strikeThreshold}` : ` · left the test ${strikes} of ${paper.test.autoSubmitAt || paper.test.strikeThreshold} times`) : ''}
            </p>
          </div>

          <span className={cx('inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold',
            state === 'saved' && 'bg-emerald-50 text-emerald-700', (state === 'saving' || state === 'unsaved') && 'bg-sky-50 text-sky-700',
            state === 'offline' && 'bg-red-50 text-red-700')} role="status" aria-live="polite">
            {state === 'saved' && <><Cloud size={14} aria-hidden="true" /> Saved{lastSavedAt ? ` ${new Date(lastSavedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', second: '2-digit' })}` : ''}</>}
            {(state === 'saving' || state === 'unsaved') && <><Loader2 size={14} className="animate-spin" aria-hidden="true" /> Saving…</>}
            {state === 'offline' && <><CloudOff size={14} aria-hidden="true" /> Not sent yet. Will retry</>}
          </span>

          {details && (
            <button type="button" onClick={() => setShowRules(true)} className="inline-flex min-h-8 items-center gap-1 rounded-lg px-2 text-xs font-semibold text-secondary underline hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
              <Info size={14} aria-hidden="true" /> Instructions
            </button>
          )}
          <span className={cx('inline-flex items-center gap-1 text-xs font-semibold', online ? 'text-emerald-700' : 'text-red-700')} role="status">
            {online ? <Wifi size={14} aria-hidden="true" /> : <WifiOff size={14} aria-hidden="true" />} {online ? 'Online' : 'Offline'}
          </span>

          <span role="timer" aria-label={`Time left ${formatClock(left)}`}
            className={cx('rounded-xl px-3 py-1.5 font-mono text-lg font-bold tabular-nums', urgent ? 'bg-red-600 text-white' : 'bg-secondary text-white')}>
            {formatClock(left)}
          </span>

          <Button onClick={() => { flush(); setConfirming(true); }} busy={submitting}>Submit</Button>
        </div>
        {!online && (
          <p className="bg-red-50 px-4 py-1.5 text-center text-xs text-red-800" role="alert">
            No connection. Keep answering: your work is kept on this screen and is sent as soon as you are back online. The timer keeps running.
          </p>
        )}
      </header>

      {paper.test.camera && watched && (
        // The student always sees what the camera sees, and that it is on.
        <div className="fixed bottom-3 left-3 z-20 w-36 overflow-hidden rounded-xl border border-gray-300 bg-white shadow-lg print:hidden" aria-live="polite">
          <video ref={cameraVideo} muted playsInline className={cx('block h-[6.75rem] w-full -scale-x-100 bg-gray-900 object-cover', cameraState !== 'on' && 'hidden')} aria-label="Your camera" />
          <p className={cx('px-2 py-1 text-center text-[11px] font-semibold', cameraState === 'on' ? 'text-emerald-700' : 'text-amber-800')}>
            {cameraState === 'on' ? <><span className="mr-1 inline-block h-2 w-2 rounded-full bg-red-500 align-middle" aria-hidden="true" />Camera on</>
              : cameraState === 'starting' ? 'Starting the camera…'
              : 'No camera. Your teacher has been told.'}
          </p>
        </div>
      )}

      <div className={cx('mx-auto grid gap-6 px-4 py-6', lab ? 'max-w-[1700px] grid-cols-[minmax(0,1fr)]' : 'max-w-6xl lg:grid-cols-[minmax(0,1fr)_280px]')}>
        {/* min-w-0: a long line of code scrolls inside its editor and never widens the page. */}
        <main className="min-w-0">
          <Card className={lab ? 'p-4' : 'p-6'}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm text-gray-500">{current.section.title || 'Section'} · Question {index + 1} of {questions.length}</p>
              {current.section.countBest ? (
                <p className="mt-1 rounded-lg bg-sky-50 px-3 py-1.5 text-sm text-sky-900">Solve any {current.section.countBest} of the {current.section.questions.length} questions in this part. If you solve more, your best {current.section.countBest} count.</p>
              ) : null}
              <div className="flex items-center gap-2">
                {timer && !locked && (
                  <span role="timer" aria-label={sectionLeft != null ? `Time left in this section ${formatClock(sectionLeft)}` : 'This section has its own time limit'}
                    className={cx('rounded-full px-2.5 py-0.5 font-mono text-xs font-bold tabular-nums', sectionLeft != null && sectionLeft < 60_000 ? 'bg-red-600 text-white' : 'bg-gray-900 text-white')}>
                    Section {sectionLeft != null ? formatClock(Math.min(sectionLeft, left)) : formatClock(timer.limitSeconds * 1000)}
                  </span>
                )}
                {locked && <Chip tone="red"><Lock size={12} aria-hidden="true" /> Section time up</Chip>}
                <Chip>{TYPE_LABEL[q.type] ?? q.type}</Chip>
                <Chip tone="green">+{q.marks}</Chip>
                {q.negative > 0 && <Chip tone="red">−{q.negative} if wrong</Chip>}
              </div>
            </div>

            {locked && (
              <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-900" role="status">
                <p className="font-semibold">The time for this section is over.</p>
                <p className="mt-1">What you saved in time is kept and will be marked. You can still read the questions, but not change the answers.</p>
                {nextOpen >= 0 && <Button tone="dark" className="mt-3" onClick={() => go(nextOpen)}>Go to the next section <ChevronRight size={16} aria-hidden="true" /></Button>}
              </div>
            )}

            {lab && paper.lease && (
              <div className="mt-4" inert={locked}>
                {q.type === 'CODING' && <CodeWorkspace key={q.id} q={q} response={a?.response ?? null} saved={paper.answers[q.id]} onChange={r => setResponse(q, r)}
                  attemptId={paper.attemptId} lease={paper.lease} practice={policy === 'PRACTICE'} available={labStatus ? (labStatus.available ? labStatus.languages : []) : null} flushNow={flush} />}
                {q.type === 'SQL' && <SqlWorkspace key={q.id} q={q} response={a?.response ?? null} saved={paper.answers[q.id]} onChange={r => setResponse(q, r)}
                  attemptId={paper.attemptId} lease={paper.lease} practice={policy === 'PRACTICE'} available={labStatus ? labStatus.available && labStatus.sql : null} flushNow={flush} />}
                {q.type === 'DATA_SCIENCE' && <DataStudio key={q.id} q={q} response={a?.response ?? null} saved={paper.answers[q.id]} onChange={r => setResponse(q, r)}
                  attemptId={paper.attemptId} lease={paper.lease} practice={policy === 'PRACTICE'} available={labStatus ? labStatus.available && labStatus.ds : null} flushNow={flush} />}
              </div>
            )}
            {!lab && q.body.passage && <div className="mt-4 max-h-64 overflow-y-auto whitespace-pre-wrap rounded-xl bg-gray-50 p-4 text-sm text-gray-800" tabIndex={0}>{q.body.passage}</div>}
            {!lab && <h1 className="mt-4 whitespace-pre-wrap text-lg font-medium text-secondary" id="question-text">{q.body.prompt}</h1>}
            {!lab && q.body.snippet && (
              <pre className="mt-3 overflow-x-auto rounded-xl bg-gray-900 p-4 text-gray-100" style={{ fontSize: textSize - 2 }} tabIndex={0}><code>{q.body.snippet}</code></pre>
            )}

            {hints[q.id] && (
              <p className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900" role="status">
                <span className="font-semibold">Hint: </span>{hints[q.id]}
              </p>
            )}

            <div className={cx(lab ? 'hidden' : 'mt-5', locked && 'opacity-60')} inert={locked}>
              {(q.type === 'SINGLE_CHOICE' || q.type === 'MULTIPLE_CHOICE') && (
                <fieldset aria-labelledby="question-text">
                  <legend className="sr-only">{q.type === 'SINGLE_CHOICE' ? 'Choose one' : 'Choose all that apply'}</legend>
                  {q.type === 'MULTIPLE_CHOICE' && <p className="mb-2 text-sm text-gray-500">Choose all that apply.</p>}
                  <div className="space-y-2">
                    {q.body.options?.map(o => {
                      const picked = a?.response?.selected?.includes(o.id) ?? false;
                      const toggle = () => {
                        if (q.type === 'SINGLE_CHOICE') return setResponse(q, { selected: [o.id] });
                        const set = new Set(a?.response?.selected ?? []);
                        if (picked) set.delete(o.id); else set.add(o.id);
                        setResponse(q, set.size ? { selected: [...set].sort() } : null);
                      };
                      return (
                        <label key={o.id} className={cx('flex cursor-pointer items-start gap-3 rounded-xl border p-4 text-secondary focus-within:ring-2 focus-within:ring-primary',
                          picked ? 'border-primary bg-orange-50' : 'border-gray-200 hover:border-gray-400')}>
                          <input type={q.type === 'SINGLE_CHOICE' ? 'radio' : 'checkbox'} name={`q-${q.id}`} checked={picked} onChange={toggle}
                            className="mt-1 h-4 w-4 accent-[#FF6A00]" />
                          <span className="whitespace-pre-wrap">{o.text}</span>
                        </label>
                      );
                    })}
                  </div>
                </fieldset>
              )}

              {q.type === 'NUMERIC' && (
                <div>
                  <label htmlFor={`a-${q.id}`} className="mb-1 block text-sm font-medium text-secondary">Your answer{q.body.unit ? ` (${q.body.unit})` : ''}</label>
                  <input id={`a-${q.id}`} inputMode="decimal" autoComplete="off" value={a?.response?.value ?? ''}
                    onChange={e => setResponse(q, e.target.value ? { value: e.target.value } : null)}
                    className="w-full max-w-xs rounded-xl border border-gray-200 px-3 min-h-12 text-lg focus:outline-none focus:ring-2 focus:ring-primary" />
                  <p className="mt-1 text-xs text-gray-500">Digits only, with a decimal point if needed.</p>
                </div>
              )}

              {!lab && !['SINGLE_CHOICE', 'MULTIPLE_CHOICE', 'NUMERIC'].includes(q.type) && (
                <div>
                  <div className="mb-1 flex items-center justify-between">
                    <label htmlFor={`a-${q.id}`} className="text-sm font-medium text-secondary">
                      {q.type === 'OUTPUT_PREDICTION' ? 'Write the exact output' : 'Your answer'}
                    </label>
                    <div className="flex items-center gap-1" role="group" aria-label="Text size">
                      <button type="button" onClick={() => setTextSize(s => Math.max(13, s - 1))} className="h-8 w-8 rounded-lg border border-gray-200 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary" aria-label="Smaller text">A−</button>
                      <button type="button" onClick={() => setTextSize(s => Math.min(24, s + 1))} className="h-8 w-8 rounded-lg border border-gray-200 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary" aria-label="Larger text">A+</button>
                    </div>
                  </div>
                  <textarea id={`a-${q.id}`} value={a?.response?.text ?? ''} spellCheck={q.type === 'SHORT_ANSWER' || q.type === 'CASE_STUDY' || q.type === 'MANUAL'}
                    onChange={e => setResponse(q, e.target.value ? { text: e.target.value } : null)}
                    rows={q.type === 'SHORT_ANSWER' ? 2 : 8} style={{ fontSize: textSize }}
                    className={cx('w-full rounded-xl border border-gray-200 p-3 focus:outline-none focus:ring-2 focus:ring-primary select-text',
                      (q.type === 'OUTPUT_PREDICTION' || q.type === 'DEBUGGING') && 'font-mono')} />
                  {(q.type === 'DEBUGGING' || q.type === 'CASE_STUDY' || q.type === 'MANUAL') && <p className="mt-1 text-xs text-gray-500">Your instructor marks this answer by hand.</p>}
                </div>
              )}
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-gray-100 pt-4">
              <div className="flex flex-wrap gap-2">
                <Button tone="ghost" onClick={() => toggleFlag(q)} disabled={locked} aria-pressed={!!a?.flagged} className={a?.flagged ? 'border-violet-500 text-violet-700' : ''}>
                  <Flag size={16} aria-hidden="true" /> {a?.flagged ? 'Marked for review' : 'Mark for review'}
                </Button>
                <Button tone="ghost" onClick={() => setResponse(q, null)} disabled={locked || !isAnswered(a?.response)}><Eraser size={16} aria-hidden="true" /> Clear answer</Button>
                <Button tone="ghost" onClick={() => toggleBookmark(q)} aria-pressed={bookmarks.has(q.id)} className={bookmarks.has(q.id) ? 'border-sky-500 text-sky-700' : ''}
                  title="Keeps this question in your review list for after the test">
                  <Bookmark size={16} aria-hidden="true" /> {bookmarks.has(q.id) ? 'Bookmarked' : 'Bookmark'}
                </Button>
                {canHint && !hints[q.id] && <Button tone="ghost" onClick={() => showHint(q)}><Lightbulb size={16} aria-hidden="true" /> Show a hint</Button>}
              </div>
              <div className="flex gap-2">
                <Button tone="ghost" onClick={() => go(index - 1)} disabled={index === 0}><ChevronLeft size={16} aria-hidden="true" /> Previous</Button>
                {index < questions.length - 1
                  ? <Button tone="dark" onClick={() => go(index + 1)}>Next <ChevronRight size={16} aria-hidden="true" /></Button>
                  : <Button onClick={() => { flush(); setConfirming(true); }}>Review and submit</Button>}
              </div>
            </div>
          </Card>
          {paper.test.allowedTools && <p className="mt-3 text-xs text-gray-500">Allowed: {paper.test.allowedTools}</p>}
        </main>

        {/* The palette: a side panel on a wide screen, a drawer on a phone. */}
        {!lab && <aside className="hidden lg:block"><Card className="sticky top-24 max-h-[calc(100vh-7rem)] overflow-y-auto p-4">{palette}</Card></aside>}
      </div>

      {/* A lab needs the width, so its question list lives behind this button on every screen. */}
      <button type="button" onClick={() => setPaletteOpen(true)} aria-expanded={paletteOpen}
        className={cx('fixed bottom-4 right-4 z-20 inline-flex items-center gap-2 rounded-full bg-secondary px-5 py-3 text-sm font-semibold text-white shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2', !lab && 'lg:hidden')}>
        <LayoutGrid size={16} aria-hidden="true" /> Questions {tally.answered}/{tally.total}
      </button>
      {paletteOpen && (
        <div ref={paletteRef} tabIndex={-1} className="fixed inset-0 z-40" role="dialog" aria-modal="true" aria-label="Questions">
          <div className="absolute inset-0 bg-black/40" onClick={() => setPaletteOpen(false)} />
          <div className="absolute inset-x-0 bottom-0 mx-auto max-h-[75vh] max-w-xl overflow-y-auto rounded-t-3xl bg-white p-5">
            <div className="mb-3 flex items-center justify-between">
              <p className="font-bold text-secondary">Questions</p>
              <button type="button" onClick={() => setPaletteOpen(false)} aria-label="Close" className="rounded-lg p-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"><X size={18} /></button>
            </div>
            {palette}
          </div>
        </div>
      )}

      {toast && <div role="status" className="fixed bottom-20 left-1/2 z-50 -translate-x-1/2 rounded-full bg-secondary px-5 py-2.5 text-sm text-white shadow-lg lg:bottom-6">{toast}</div>}

      {confirming && (
        <div ref={confirmRef} tabIndex={-1} className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true" aria-labelledby="submit-title">
          <Card className="w-full max-w-md p-6">
            <h2 id="submit-title" className="text-xl font-bold text-secondary">Submit the test?</h2>
            <p className="mt-1 text-sm text-gray-600">You cannot change your answers afterwards. Time left: {formatClock(left)}.</p>
            <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
              <div className="rounded-xl bg-emerald-50 p-3"><dt className="text-emerald-700">Answered</dt><dd className="text-xl font-bold text-secondary">{tally.answered}</dd></div>
              <div className="rounded-xl bg-amber-50 p-3"><dt className="text-amber-800">Not answered</dt><dd className="text-xl font-bold text-secondary">{tally.unanswered + tally.unseen}</dd></div>
              <div className="rounded-xl bg-violet-50 p-3"><dt className="text-violet-700">Marked for review</dt><dd className="text-xl font-bold text-secondary">{tally.flagged}</dd></div>
              <div className="rounded-xl bg-gray-50 p-3"><dt className="text-gray-600">Not seen</dt><dd className="text-xl font-bold text-secondary">{tally.unseen}</dd></div>
            </dl>
            {mandatoryMissing > 0 && <p className="mt-3 text-sm text-red-700">A compulsory section still has unanswered questions.</p>}
            {state !== 'saved' && <p className="mt-3 text-sm text-gray-600">Your latest changes are still being sent. They are sent before the test is submitted.</p>}
            <div className="mt-6 flex justify-end gap-3">
              <Button tone="ghost" onClick={() => setConfirming(false)}>Keep working</Button>
              <Button onClick={submitNow}>Submit now</Button>
            </div>
          </Card>
        </div>
      )}

      {submitting && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-white/90 p-6" role="alertdialog" aria-modal="true" aria-label="Submitting">
          <div className="max-w-sm text-center">
            <Loader2 className="mx-auto animate-spin text-primary" size={32} aria-hidden="true" />
            <p className="mt-3 font-bold text-secondary">Submitting your test…</p>
            {!online && <p className="mt-2 text-sm text-gray-600">Waiting for the connection. Do not close this page. If it cannot be reached, everything saved so far is submitted for you when the time ends.</p>}
          </div>
        </div>
      )}

      {notice && (
        <div ref={noticeRef} tabIndex={-1} className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="alertdialog" aria-modal="true" aria-labelledby="notice-title">
          <Card className="w-full max-w-md p-6">
            <ShieldAlert className="text-primary" size={28} aria-hidden="true" />
            <h2 id="notice-title" className="mt-2 text-lg font-bold text-secondary">{notice.title}</h2>
            <p className="mt-1 text-sm text-gray-700">{notice.message}</p>
            <div className="mt-5 flex justify-end"><Button onClick={() => setNotice(null)} autoFocus>Continue the test</Button></div>
          </Card>
        </div>
      )}

      {needFullscreen && !notice && (
        <div ref={fullscreenRef} tabIndex={-1} className="fixed inset-0 z-40 flex items-center justify-center bg-secondary/95 p-6" role="alertdialog" aria-modal="true" aria-labelledby="fs-title">
          <div className="max-w-sm text-center text-white">
            <Maximize className="mx-auto" size={32} aria-hidden="true" />
            <h2 id="fs-title" className="mt-3 text-xl font-bold">This exam runs in fullscreen</h2>
            <p className="mt-2 text-sm text-gray-300">The timer is still running. Go back to fullscreen to carry on.</p>
            <Button className="mt-5" onClick={async () => { try { await document.documentElement.requestFullscreen(); setNeedFullscreen(false); } catch { setNeedFullscreen(false); } }}>
              Return to fullscreen
            </Button>
          </div>
        </div>
      )}
    </div>
  );
};

export default Exam;
