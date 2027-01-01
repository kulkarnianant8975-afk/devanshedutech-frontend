import React, { useEffect, useState } from 'react';
import { ArrowLeft, CheckCircle2, RotateCcw } from 'lucide-react';
import { toPortalError } from '../../../portal/api';
import { StaffTest, TestReach, fromLocalInput, staffApi, toLocalInput } from '../../../portal/staffApi';
import { Button, Card, Spinner, cx, formatWhen } from '../../../portal/ui';
import { quickDate } from './ImportTest';

const field = 'w-full rounded-xl border border-gray-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary';
const people = (n: number) => `${n} student${n === 1 ? '' : 's'}`;

/** What the two choices of "Who can write it?" mean for this test, in the teacher's words. */
export const reopenChoices = (reach: Pick<TestReach, 'wrote' | 'notYet'>) => ({
  /** Nobody is left who has not written it: only "everyone" opens it for somebody. */
  onlyEveryone: reach.notYet === 0 && reach.wrote > 0,
  /** Nobody has written it: there is nothing to choose. */
  noChoice: reach.wrote === 0,
});

/**
 * Opens a closed test again: the teacher picks until when, and whether only the students who
 * missed it may write or everyone gets one more try. One button.
 */
const OpenAgain: React.FC<{ test: StaffTest; onClose: (opened?: StaffTest) => void }> = ({ test, onClose }) => {
  const exam = test.policy !== 'PRACTICE';
  const [reach, setReach] = useState<TestReach | null>(null);
  const [closesAt, setClosesAt] = useState<string | null>(exam ? fromLocalInput(quickDate(1, 21)) : null);
  const [everyone, setEveryone] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const [opened, setOpened] = useState<StaffTest | null>(null);

  useEffect(() => {
    let stale = false;
    staffApi.testReach(test.id)
      .then(r => { if (!stale) { setReach(r); if (reopenChoices(r).onlyEveryone) setEveryone(true); } })
      .catch(err => { if (!stale) setProblem(toPortalError(err).message); });
    return () => { stale = true; };
  }, [test.id]);

  const who = reach?.batch ? reach.batch : 'every student of the course';
  const choice = reach ? reopenChoices(reach) : null;
  const all = everyone && !!reach && reach.wrote > 0;
  const canWrite = reach ? (all ? reach.students : reach.notYet) : 0;

  const open = async () => {
    if (exam && !closesAt) return setProblem('Choose until when students can write it.');
    if (closesAt && new Date(closesAt) <= new Date()) return setProblem('That closing time has already passed. Choose a later one.');
    setBusy(true);
    setProblem('');
    try { setOpened(await staffApi.reopenTest(test.id, { closesAt, everyone: all })); }
    catch (err) { setProblem(toPortalError(err).message); } finally { setBusy(false); }
  };

  if (opened) {
    return (
      <Card className="mx-auto max-w-2xl space-y-4 p-8 text-center">
        <CheckCircle2 size={44} className="mx-auto text-emerald-600" aria-hidden="true" />
        <h3 className="text-xl font-bold text-secondary">Done. It is open again.</h3>
        <p className="text-gray-700"><strong>{opened.title}</strong>: {canWrite === 1 ? '1 student can' : `${canWrite} students can`} write it now
          {opened.closesAt ? `, until ${formatWhen(opened.closesAt)}` : ''}. They find it in their portal under Tests.</p>
        <p className="text-sm text-gray-600">{all
          ? `Each student may write it ${opened.maxAttempts} times in all, and the better marks count.`
          : reach && reach.wrote > 0 ? `The ${people(reach.wrote)} who wrote it before ${reach.wrote === 1 ? 'keeps' : 'keep'} the same marks.` : ''} The
          portal does not message the students, so tell them it is open.</p>
        <div className="flex justify-center"><Button onClick={() => onClose(opened)}>Back</Button></div>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <button onClick={() => onClose()} className="inline-flex items-center gap-1 text-sm font-semibold text-primary"><ArrowLeft size={16} aria-hidden="true" /> Back</button>
      <Card className="space-y-5 p-6">
        <div>
          <h3 className="text-lg font-bold text-secondary">Open “{test.title}” again</h3>
          {!reach ? (problem ? null : <Spinner />) : (
            <p className="text-sm text-gray-600">For {who}. {test.closesAt && new Date(test.closesAt) <= new Date() ? `It closed on ${formatWhen(test.closesAt)}. ` : 'It is closed now. '}
              {reach.wrote === 0 ? `None of its ${people(reach.students)} has written it.` : `${reach.wrote} of its ${people(reach.students)} ${reach.wrote === 1 ? 'has' : 'have'} written it.`} The
              questions, marks, time and rules stay the same.</p>
          )}
        </div>

        {reach && (
          <>
            <div>
              <label htmlFor="oa-close" className="block text-sm font-semibold text-secondary">1. Until when can they write it?</label>
              <p className="mb-1.5 text-xs text-gray-500">After this nobody can start it, and anyone still writing is submitted.</p>
              <div className="mb-2 flex flex-wrap gap-2">
                {!exam && (
                  <button type="button" onClick={() => setClosesAt(null)}
                    className={cx('rounded-full border px-3 py-1.5 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary', !closesAt ? 'border-primary bg-orange-50 text-primary' : 'border-gray-200 text-gray-700 hover:border-gray-400')}>No closing time</button>
                )}
                {([['Today, 9 pm', quickDate(0, 21)], ['Tomorrow, 9 pm', quickDate(1, 21)], ['In 3 days', quickDate(3, 21)], ['In 1 week', quickDate(7, 21)]] as const).map(([label, value]) => (
                  <button key={label} type="button" onClick={() => setClosesAt(fromLocalInput(value))}
                    className={cx('rounded-full border px-3 py-1.5 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary', toLocalInput(closesAt) === value ? 'border-primary bg-orange-50 text-primary' : 'border-gray-200 text-gray-700 hover:border-gray-400')}>{label}</button>
                ))}
              </div>
              <input id="oa-close" type="datetime-local" className={cx(field, 'max-w-xs')} value={toLocalInput(closesAt)} onChange={e => setClosesAt(e.target.value ? fromLocalInput(e.target.value) : null)} />
            </div>

            {choice && !choice.noChoice && (
              <fieldset>
                <legend className="text-sm font-semibold text-secondary">2. Who can write it?</legend>
                <div className="mt-1.5 space-y-2">
                  <label className={cx('flex items-start gap-2 rounded-xl border p-2.5 text-sm', choice.onlyEveryone ? 'border-gray-200 text-gray-400' : 'cursor-pointer', !all ? 'border-primary bg-orange-50' : 'border-gray-200')}>
                    <input type="radio" name="oa-who" className="mt-1 accent-[#FF6A00]" disabled={choice.onlyEveryone} checked={!all} onChange={() => setEveryone(false)} />
                    <span><span className={cx('font-semibold', !choice.onlyEveryone && 'text-secondary')}>Only the students who have not written it yet ({reach.notYet})</span><br />
                      <span className="text-xs text-gray-600">{choice.onlyEveryone ? 'Every student has written it, so nobody is left.' : `The ${people(reach.wrote)} who wrote it ${reach.wrote === 1 ? 'keeps' : 'keep'} the same marks and cannot write it again.`}</span></span>
                  </label>
                  <label className={cx('flex cursor-pointer items-start gap-2 rounded-xl border p-2.5 text-sm', all ? 'border-primary bg-orange-50' : 'border-gray-200')}>
                    <input type="radio" name="oa-who" className="mt-1 accent-[#FF6A00]" checked={all} onChange={() => setEveryone(true)} />
                    <span><span className="font-semibold text-secondary">Everyone, also the {reach.wrote} who already wrote it</span><br />
                      <span className="text-xs text-gray-600">Each student may write it one more time. The better of a student&apos;s marks counts for the result and the rank.</span></span>
                  </label>
                </div>
              </fieldset>
            )}

            {exam && test.resultsReleasedAt && (
              <p className="rounded-xl bg-gray-50 p-3 text-xs text-gray-600">The results of this test were released on {formatWhen(test.resultsReleasedAt)}, so the students who wrote it have seen their marks and may have seen the right answers. A student who writes it now sees the result on finishing.</p>
            )}
          </>
        )}

        {problem && <p className="rounded-xl border border-red-100 bg-red-50 p-3 text-sm text-red-800" role="alert">{problem}</p>}
        {reach && (
          <div className="flex flex-wrap justify-end gap-3 border-t border-gray-100 pt-4">
            <Button tone="ghost" disabled={busy} onClick={() => onClose()}>Not now</Button>
            <Button busy={busy} disabled={busy} onClick={open}><RotateCcw size={15} aria-hidden="true" /> Open it again</Button>
          </div>
        )}
      </Card>
    </div>
  );
};

export default OpenAgain;
