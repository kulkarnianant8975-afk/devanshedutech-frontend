import React, { useEffect, useState } from 'react';
import { ArrowLeft, CheckCircle2, RotateCcw, Send } from 'lucide-react';
import { toPortalError } from '../../../portal/api';
import { StaffCourse, StaffTest, TestGiven, fromLocalInput, staffApi, toLocalInput } from '../../../portal/staffApi';
import { Button, Card, Spinner, cx, formatWhen } from '../../../portal/ui';
import { quickDate } from './ImportTest';
import OpenAgain from './OpenAgain';

const field = 'w-full rounded-xl border border-gray-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary';

/** Who already has a test of this name in a course: batch ids, and `null` for "every student of the course". */
export const holders = (series: { batchId?: string | null; tests: { title: string }[] }[], title: string): (string | null)[] => {
  const name = title.trim().toLowerCase();
  return series.filter(s => s.tests.some(t => t.title.trim().toLowerCase() === name)).map(s => s.batchId ?? null);
};

/** The same-named tests that students already have and that are closed now: each can be opened again. */
export const closedCopies = <T extends { title: string; status: string; closed: boolean }>(series: { batchId?: string | null; tests: T[] }[], title: string): { batchId: string | null; test: T }[] => {
  const name = title.trim().toLowerCase();
  return series.flatMap(s => s.tests.filter(t => t.title.trim().toLowerCase() === name && t.status !== 'DRAFT' && t.closed)
    .map(test => ({ batchId: s.batchId ?? null, test })));
};

/**
 * Gives a test that exists to more students: other batches of its course, or the students of
 * another course. The teacher picks the course, ticks the batches and presses one button.
 */
const GiveToMore: React.FC<{ test: StaffTest; course: StaffCourse; courses: StaffCourse[]; onClose: () => void }> = ({ test, course, courses, onClose }) => {
  const list = courses.some(c => c.id === course.id) ? courses : [course, ...courses];
  const [courseId, setCourseId] = useState(course.id);
  const target = list.find(c => c.id === courseId) ?? course;
  const exam = test.policy !== 'PRACTICE';
  /** null while the chosen course is being looked at. */
  const [has, setHas] = useState<(string | null)[] | null>(null);
  const [closed, setClosed] = useState<{ batchId: string | null; test: StaffTest }[]>([]);
  const [reopening, setReopening] = useState<StaffTest | null>(null);
  const [everyone, setEveryone] = useState(false);
  const [batchIds, setBatchIds] = useState<string[]>([]);
  const [opensAt, setOpensAt] = useState<string | null>(null);
  const [closesAt, setClosesAt] = useState<string | null>(fromLocalInput(quickDate(1, 21)));
  const [busy, setBusy] = useState<'' | 'draft' | 'publish'>('');
  const [problem, setProblem] = useState('');
  const [made, setMade] = useState<TestGiven | null>(null);
  const [round, setRound] = useState(0);

  useEffect(() => {
    let stale = false;
    setHas(null); setClosed([]); setBatchIds([]); setProblem('');
    staffApi.series(target.id)
      .then(series => {
        if (stale) return;
        const h = holders(series, test.title);
        setHas(h);
        setClosed(closedCopies(series, test.title));
        // With nobody holding it and no batches to tick, the whole course is the only choice; in another course it is the usual one.
        setEveryone(h.length === 0 && (target.batches.length === 0 || target.id !== course.id));
      })
      .catch(err => { if (!stale) { setHas([]); setProblem(toPortalError(err).message); } });
    return () => { stale = true; };
  }, [target.id, target.batches.length, course.id, test.title, round]);

  const allHave = !!has && (has.includes(null) || (target.batches.length > 0 && target.batches.every(b => has.includes(b.id))));
  const canEveryone = !!has && has.length === 0;
  const free = target.batches.filter(b => !has?.includes(b.id));
  const toggle = (id: string) => setBatchIds(v => v.includes(id) ? v.filter(x => x !== id) : [...v, id]);

  const give = async (publish: boolean) => {
    const whole = everyone && canEveryone;
    if (!whole && batchIds.length === 0) return setProblem('Tick at least one batch.');
    if (publish && exam && !closesAt) return setProblem('Choose when the exam closes.');
    if (opensAt && closesAt && new Date(closesAt) <= new Date(opensAt)) return setProblem('The closing time must be after the time students can start.');
    setBusy(publish ? 'publish' : 'draft');
    setProblem('');
    try {
      setMade(await staffApi.giveTest(test.id, { courseId: target.id, batchIds: whole ? [] : batchIds, opensAt: exam ? opensAt : null, closesAt: exam ? closesAt : null, publish }));
    } catch (err) { setProblem(toPortalError(err).message); } finally { setBusy(''); }
  };

  if (reopening) return <OpenAgain test={reopening} onClose={() => { setReopening(null); setRound(n => n + 1); }} />;

  if (made) {
    const names = made.given.map(g => g.batch).filter(Boolean) as string[];
    const who = names.length === 0 ? `Every student of ${made.course}` : `${names.join(', ')} of ${made.course}`;
    const live = made.status === 'PUBLISHED';
    return (
      <Card className="mx-auto max-w-2xl space-y-4 p-8 text-center">
        <CheckCircle2 size={44} className="mx-auto text-emerald-600" aria-hidden="true" />
        <h3 className="text-xl font-bold text-secondary">{live ? 'Done. They have it now.' : 'Saved for later.'}</h3>
        <p className="text-gray-700"><strong>{made.title}</strong>: {live ? `${who} ${names.length > 1 ? 'see' : 'sees'} it in the portal under Tests` : `a copy is kept for ${who}. Students do not see it yet`}
          {live && exam && closesAt ? `, and can start it ${opensAt ? `from ${formatWhen(opensAt)}` : 'now'} until ${formatWhen(closesAt)}` : ''}.</p>
        <p className="text-sm text-gray-600">{made.given.length > 1 ? 'Each batch has its own copy and its own results in the Tests list' : 'It has its own results in the Tests list'}
          {made.courseId !== course.id ? ` of ${made.course}. Change the Course box at the top to see it.` : '.'}
          {!live ? ' Open it there and press “Finish and give” when you are ready.' : ''}</p>
        <div className="flex flex-wrap justify-center gap-3">
          <Button tone="ghost" onClick={() => { setMade(null); setRound(n => n + 1); }}>Give to other students too</Button>
          <Button onClick={onClose}>Back</Button>
        </div>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <button onClick={onClose} className="inline-flex items-center gap-1 text-sm font-semibold text-primary"><ArrowLeft size={16} aria-hidden="true" /> Back</button>
      <Card className="space-y-5 p-6">
        <div>
          <h3 className="text-lg font-bold text-secondary">Give “{test.title}” to more students</h3>
          <p className="text-sm text-gray-600">They get the same questions, marks, time and rules, as the test was last saved. Each batch gets its own copy with its own results. Students who already have it keep theirs.</p>
        </div>

        <div>
          <label htmlFor="gm-course" className="block text-sm font-semibold text-secondary">1. Which course?</label>
          <p className="mb-1.5 text-xs text-gray-500">Leave it on {course.name} to give it to another batch. Choose another course to give it to that course&apos;s students.</p>
          <select id="gm-course" className={cx(field, 'max-w-md')} value={target.id} onChange={e => setCourseId(e.target.value)}>
            {list.map(c => <option key={c.id} value={c.id}>{c.name}{c.id === course.id ? ' (this course)' : ''}</option>)}
          </select>
        </div>

        <fieldset>
          <legend className="text-sm font-semibold text-secondary">2. Which students?</legend>
          {!has ? <Spinner /> : allHave ? (
            <p className="mt-1.5 rounded-xl bg-gray-50 p-3 text-sm text-gray-700">Every student of {target.name} already has this test. Choose another course above.</p>
          ) : (
            <div className="mt-1.5 space-y-2">
              {canEveryone && (
                <label className={cx('flex cursor-pointer items-start gap-2 rounded-xl border p-2.5 text-sm', everyone ? 'border-primary bg-orange-50' : 'border-gray-200')}>
                  <input type="radio" name="gm-who" className="mt-1 accent-[#FF6A00]" checked={everyone} onChange={() => setEveryone(true)} />
                  <span><span className="font-semibold text-secondary">Every student of {target.name}</span><br /><span className="text-xs text-gray-600">All batches, and students who are in no batch. One list of results.</span></span>
                </label>
              )}
              {target.batches.length > 0 && (
                <div className={cx('rounded-xl border p-2.5 text-sm', everyone && canEveryone ? 'border-gray-200' : 'border-primary bg-orange-50')}>
                  {canEveryone ? (
                    <label className="flex cursor-pointer items-start gap-2">
                      <input type="radio" name="gm-who" className="mt-1 accent-[#FF6A00]" checked={!everyone} onChange={() => setEveryone(false)} />
                      <span><span className="font-semibold text-secondary">Only some batches</span><br /><span className="text-xs text-gray-600">Tick one or more. Each batch gets its own list of results.</span></span>
                    </label>
                  ) : <p className="text-xs text-gray-600">Tick the batches that should get it. Each batch gets its own list of results.</p>}
                  <div className={cx('mt-2 flex flex-wrap gap-2', canEveryone && 'pl-6')}>
                    {target.batches.map(b => {
                      const held = has.includes(b.id);
                      return (
                        <label key={b.id} className={cx('flex items-center gap-2 rounded-lg border bg-white px-3 py-1.5', held ? 'border-gray-200 text-gray-400' : 'cursor-pointer', !held && batchIds.includes(b.id) ? 'border-primary' : 'border-gray-200')}>
                          <input type="checkbox" className="accent-[#FF6A00]" disabled={held} checked={!held && batchIds.includes(b.id)}
                            onChange={() => { setEveryone(false); toggle(b.id); }} /> {b.name}{held ? ' · has it already' : ''}
                        </label>
                      );
                    })}
                  </div>
                  {free.length > 1 && <button type="button" className="mt-2 text-xs font-semibold text-primary underline-offset-4 hover:underline" onClick={() => { setEveryone(false); setBatchIds(free.map(b => b.id)); }}>Tick all {free.length}</button>}
                </div>
              )}
            </div>
          )}
          {has && closed.length > 0 && (
            <ul className="mt-2 space-y-1.5" aria-label="Batches where this test is closed">
              {closed.map(c => (
                <li key={c.test.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-xl border border-gray-200 bg-white p-2.5 text-sm text-gray-700">
                  <span><strong className="text-secondary">{c.batchId ? target.batches.find(b => b.id === c.batchId)?.name ?? 'One batch' : `Every student of ${target.name}`}</strong> already has it, and it is closed
                    {c.test.closesAt && new Date(c.test.closesAt) <= new Date() ? ` since ${formatWhen(c.test.closesAt)}` : ''}. To let them write it, open it again.</span>
                  <Button tone="ghost" onClick={() => setReopening(c.test)}><RotateCcw size={15} aria-hidden="true" /> Open it again</Button>
                </li>
              ))}
            </ul>
          )}
        </fieldset>

        {exam && has && !allHave && (
          <>
            <div>
              <label htmlFor="gm-open" className="block text-sm font-semibold text-secondary">3. When can these students start?</label>
              <p className="mb-1.5 text-xs text-gray-500">Leave it on “Now” and they can start as soon as you give it. Or pick the date and time of their exam.</p>
              <div className="flex flex-wrap items-center gap-2">
                <button type="button" onClick={() => setOpensAt(null)}
                  className={cx('rounded-full border px-3 py-1.5 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary', !opensAt ? 'border-primary bg-orange-50 text-primary' : 'border-gray-200 text-gray-700 hover:border-gray-400')}>Now</button>
                <input id="gm-open" type="datetime-local" className={cx(field, 'max-w-xs')} value={toLocalInput(opensAt)} onChange={e => setOpensAt(e.target.value ? fromLocalInput(e.target.value) : null)} />
              </div>
            </div>
            <div>
              <label htmlFor="gm-close" className="block text-sm font-semibold text-secondary">4. When does the exam close for them?</label>
              <p className="mb-1.5 text-xs text-gray-500">After this nobody can start it, and anyone still writing is submitted.</p>
              <div className="mb-2 flex flex-wrap gap-2">
                {([['Today, 9 pm', quickDate(0, 21)], ['Tomorrow, 9 pm', quickDate(1, 21)], ['In 3 days', quickDate(3, 21)], ['In 1 week', quickDate(7, 21)]] as const).map(([label, value]) => (
                  <button key={label} type="button" onClick={() => setClosesAt(fromLocalInput(value))}
                    className={cx('rounded-full border px-3 py-1.5 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary', toLocalInput(closesAt) === value ? 'border-primary bg-orange-50 text-primary' : 'border-gray-200 text-gray-700 hover:border-gray-400')}>{label}</button>
                ))}
              </div>
              <input id="gm-close" type="datetime-local" className={cx(field, 'max-w-xs')} value={toLocalInput(closesAt)} onChange={e => setClosesAt(fromLocalInput(e.target.value))} />
            </div>
          </>
        )}

        {problem && <p className="rounded-xl border border-red-100 bg-red-50 p-3 text-sm text-red-800" role="alert">{problem}</p>}
        {has && !allHave && (
          <div className="flex flex-wrap justify-end gap-3 border-t border-gray-100 pt-4">
            <Button tone="ghost" busy={busy === 'draft'} disabled={!!busy} onClick={() => give(false)}>Save for later</Button>
            <Button busy={busy === 'publish'} disabled={!!busy} onClick={() => give(true)}><Send size={15} aria-hidden="true" /> Give to these students now</Button>
          </div>
        )}
      </Card>
    </div>
  );
};

export default GiveToMore;
