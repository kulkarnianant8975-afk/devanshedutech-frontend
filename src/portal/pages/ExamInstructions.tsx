import React, { useEffect, useRef, useState } from 'react';
import { TestDetails as Details } from '../api';
import { Button, Card, cx, formatDuration, formatWhen, useDialogFocus } from '../ui';
import { cameraAvailable } from '../proctor/cameraWatch';

/**
 * Everything a student must know before the timer starts, as one numbered list in plain words.
 * Built from the test's own settings, so what is promised here is what the exam enforces.
 */
export const InstructionList: React.FC<{ t: Details }> = ({ t }) => {
  const strict = t.policy === 'STRICT';
  const practice = t.policy === 'PRACTICE';
  const labs = t.labs ?? [];
  const coding = labs.includes('CODING'), sql = labs.includes('SQL');
  const points: React.ReactNode[] = [];

  points.push(<>You have <strong>{formatDuration(t.durationSeconds)}</strong>. The clock starts when you press Start and <strong>does not stop</strong>, even if you close the page or lose the internet.
    {t.closesAt ? <> The exam closes for everyone at <strong>{formatWhen(t.closesAt)}</strong>; if you start late you get less time.</> : null}</>);
  points.push(<>There are <strong>{t.questions} questions</strong> for <strong>{t.totalMarks} marks</strong>.
    {t.sections.length > 1 && (
      <ul className="mt-1 list-disc space-y-0.5 pl-5">
        {t.sections.map((s, i) => (
          <li key={i}>{s.title || `Part ${i + 1}`}: {s.questions} question{s.questions === 1 ? '' : 's'}, {s.marks} marks
            {s.countBest ? <strong>. Solve any {s.countBest}. If you solve more, your best {s.countBest} count.</strong> : ''}</li>
        ))}
      </ul>
    )}</>);
  points.push(t.negativeMarking ? <>A wrong answer <strong>loses marks</strong>. A question left empty does not.</> : <>There is <strong>no negative marking</strong>: a wrong answer loses nothing, so answer every question.</>);
  if (!practice) {
    points.push(<>You get <strong>{t.attemptsAllowed === 1 ? 'one try only' : `${t.attemptsAllowed} tries`}</strong>. After you press Submit you cannot change anything.</>);
    points.push(<><strong>Do not switch to another tab, window or app</strong> (no Alt+Tab, no second window). Every time you leave this page it is recorded with the time, and you get a warning.
      {t.autoSubmitAt ? <> <strong>If you leave {t.autoSubmitAt} times, the exam is submitted automatically</strong> with what you had saved, and you cannot continue.</> : null}</>);
    if (strict) {
      points.push(<>The exam runs in <strong>fullscreen</strong>. Stay in fullscreen until you submit: leaving it counts as leaving the page.</>);
      points.push(<><strong>Copy, cut, paste and right-click are switched off.</strong> Type every answer yourself.</>);
    }
    if (t.camera) {
      points.push(<><strong>This exam is watched by your camera.</strong> A program on this computer looks at the picture; the live video is not sent anywhere. When it sees <strong>a phone, another person, or an empty seat</strong>, it takes a photo, you get a warning, and it <strong>counts towards the {t.autoSubmitAt || t.strikeThreshold} warnings</strong> in the same way as leaving the page. A routine photo is also taken every few minutes.</>);
      points.push(<>Keep your phone away and out of sight, sit so that your face is in the picture, and sit alone. Only your teachers can see the photos, and they are deleted after 30 days.</>);
    }
    points.push(<>Use only what is on this page{t.allowedTools ? <>, and: {t.allowedTools}</> : ''}. No phone, no notes, no help from anyone, unless your teacher has said so.</>);
  }
  if (coding) {
    points.push(<>For a program: press <strong>Run</strong> to try your code, then press <strong>Submit for grading</strong> on that question. Your last submission is the one that is marked. Each hidden test that passes earns part of the marks.</>);
    points.push(<>Read the input <strong>exactly as the question gives it</strong>: when several values are on one line, read the line once and split it. Print <strong>only the answer</strong>, in the format shown. Words you put inside <code>input(&quot;...&quot;)</code> are not printed, so they do no harm.</>);
  }
  if (sql) points.push(<>For an SQL query: press <strong>Run query</strong> to see the rows, then press <strong>Submit</strong> on that question. You are right when your query gives the same rows as the correct answer.</>);
  if (labs.length > 0) points.push(<>Use a <strong>laptop or desktop</strong>. The coding and SQL screens do not fit on a phone.</>);
  points.push(<>Your answers are <strong>saved automatically</strong>. If the internet drops, keep working: they are sent when it comes back.</>);
  points.push(<>When you finish, press the orange <strong>Submit</strong> button at the top. If time runs out, what you have saved is submitted for you.</>);
  points.push(practice ? <>You see your marks as soon as you submit.</> : <>Your marks are shown <strong>after your teacher releases the results</strong>. The pass mark is {t.passPercent}%.</>);

  return (
    <div className="space-y-3 text-sm text-secondary">
      {t.integrityRules && (
        <div className="rounded-xl border border-orange-200 bg-orange-50 p-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-orange-800">From your teacher</p>
          <p className="mt-0.5 whitespace-pre-wrap">{t.integrityRules}</p>
        </div>
      )}
      <ol className="list-decimal space-y-2 pl-5">
        {points.map((p, i) => <li key={i}>{p}</li>)}
      </ol>
    </div>
  );
};

/**
 * Shown before a camera-watched exam starts: asks for the camera, shows the student what it
 * sees, and says plainly whether it is working. A computer with no camera can still start.
 */
const CameraCheck: React.FC<{ onState: (state: 'asking' | 'on' | 'none') => void }> = ({ onState }) => {
  const video = useRef<HTMLVideoElement>(null);
  const [state, setState] = useState<'asking' | 'on' | 'none'>('asking');
  useEffect(() => {
    let stream: MediaStream | null = null;
    let closed = false;
    const settle = (s: 'on' | 'none') => { if (!closed) { setState(s); onState(s); } };
    (async () => {
      if (!cameraAvailable()) return settle('none');
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: 'user' }, audio: false });
        if (closed) { stream.getTracks().forEach(t => t.stop()); return; }
        if (video.current) { video.current.srcObject = stream; await video.current.play().catch(() => undefined); }
        settle('on');
      } catch { settle('none'); }
    })();
    // The exam page opens the camera again for itself; this preview lets go of it.
    return () => { closed = true; stream?.getTracks().forEach(t => t.stop()); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <div className="mb-4 flex flex-wrap items-center gap-4 rounded-xl border border-gray-200 bg-gray-50 p-3">
      <video ref={video} muted playsInline className={cx('h-24 w-32 -scale-x-100 rounded-lg bg-gray-900 object-cover', state !== 'on' && 'hidden')} aria-label="Your camera" />
      <div className="min-w-0 flex-1 text-sm">
        <p className="font-semibold text-secondary">Camera check</p>
        {state === 'asking' && <p className="text-gray-700">Your browser is asking to use the camera. Press <strong>Allow</strong>.</p>}
        {state === 'on' && <p className="text-emerald-800">The camera is working. Sit so that your face is in the picture, and keep your phone out of sight.</p>}
        {state === 'none' && <p className="text-amber-900" role="alert">No camera was found, or it was not allowed. You can still start, and your teacher will be told that you have no camera. If this computer has a camera, press the camera icon in the address bar, choose Allow, and open the instructions again.</p>}
      </div>
    </div>
  );
};

/**
 * The instructions as a dialog. With {@code onStart} it is the gate before an exam: the student
 * must tick that they have read them. Without it, it is the same list to read again during the exam.
 */
export const InstructionsDialog: React.FC<{ t: Details; onClose: () => void; onStart?: () => void; startLabel?: string }> = ({ t, onClose, onStart, startLabel }) => {
  const [agreed, setAgreed] = useState(false);
  const [cameraState, setCameraState] = useState<'asking' | 'on' | 'none'>('asking');
  const watchedByCamera = !!onStart && !!t.camera;
  const box = useDialogFocus<HTMLDivElement>(true, onClose);
  return (
    <div ref={box} tabIndex={-1} className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" role="dialog" aria-modal="true" aria-labelledby="ins-title">
      <Card className="flex max-h-[92vh] w-full max-w-2xl flex-col p-0">
        <div className="border-b border-gray-100 p-5">
          <h2 id="ins-title" className="text-lg font-bold text-secondary">Instructions: {t.title}</h2>
          <p className="text-sm text-gray-600">{onStart ? 'Read every point. The timer has not started yet.' : 'The timer is still running while you read.'}</p>
        </div>
        <div className="overflow-y-auto p-5">{watchedByCamera && <CameraCheck onState={setCameraState} />}<InstructionList t={t} /></div>
        <div className="border-t border-gray-100 p-5">
          {onStart ? (
            <>
              <label className="flex items-start gap-2 text-sm font-semibold text-secondary">
                <input type="checkbox" checked={agreed} onChange={e => setAgreed(e.target.checked)} className="mt-0.5 h-5 w-5 accent-[#FF6A00]" />
                I have read and understood all the instructions, and I will follow them.{watchedByCamera ? ' I agree to my camera being used during this exam as described.' : ''}
              </label>
              <div className="mt-4 flex flex-wrap justify-end gap-3">
                <Button tone="ghost" onClick={onClose}>Not now</Button>
                <Button disabled={!agreed || (watchedByCamera && cameraState === 'asking')} onClick={onStart}>{startLabel ?? 'Start the exam now'}</Button>
              </div>
            </>
          ) : <div className="flex justify-end"><Button onClick={onClose}>Back to the exam</Button></div>}
        </div>
      </Card>
    </div>
  );
};
