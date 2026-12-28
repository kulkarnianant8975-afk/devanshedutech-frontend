import React, { useState } from 'react';
import { ArrowLeft, CheckCircle2, FileUp, Send } from 'lucide-react';
import { toPortalError } from '../../../portal/api';
import { QuickQuestion, QuickTestInput, QuickTestMade, StaffCourse, fromLocalInput, staffApi, toLocalInput } from '../../../portal/staffApi';
import { Button, Card, cx, formatWhen } from '../../../portal/ui';
import BatchPicker from './BatchPicker';

const field = 'w-full rounded-xl border border-gray-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary';

/** A whole test prepared outside the portal: its parts, questions and answers, in one file. */
interface TestFile {
  format?: string; title: string; mode?: 'PRACTICE' | 'EXAM'; minutes?: number; attempts?: number; passPercent?: number;
  shuffleQuestions?: boolean; shuffleOptions?: boolean; syllabus?: string; strict?: boolean; instructions?: string;
  sections: { title: string; countBest?: number | null; questions: QuickQuestion[] }[];
}

const KIND: Record<string, string> = {
  SINGLE_CHOICE: 'choose the answer', MULTIPLE_CHOICE: 'choose the answers', CODING: 'program', SQL: 'SQL query', SHORT_ANSWER: 'written', MANUAL: 'written',
  NUMERIC: 'number', DATA_SCIENCE: 'data project',
};

export const quickDate = (daysAhead: number, hour: number) => {
  const d = new Date();
  d.setDate(d.getDate() + daysAhead);
  d.setHours(hour, 0, 0, 0);
  return toLocalInput(d.toISOString());
};

/** Marks a part is worth: in a "solve any N" part only N questions count. */
const partMarks = (p: TestFile['sections'][number]) => {
  const sum = p.questions.reduce((n, q) => n + (Number(q.marks) || 0), 0);
  return p.countBest && p.countBest < p.questions.length ? (sum / p.questions.length) * p.countBest : sum;
};

/**
 * Gives a ready-made test file to a course. The teacher chooses the file, checks the summary,
 * says when it closes, and presses one button; the questions are checked by the portal on the way in.
 */
const ImportTest: React.FC<{ course: StaffCourse; onClose: () => void }> = ({ course, onClose }) => {
  const [file, setFile] = useState<TestFile | null>(null);
  const [fileName, setFileName] = useState('');
  const [title, setTitle] = useState('');
  const [minutes, setMinutes] = useState(60);
  const [batchIds, setBatchIds] = useState<string[]>([]);
  const [strict, setStrict] = useState(true);
  const [camera, setCamera] = useState(false);
  const [instructions, setInstructions] = useState('');
  const [opensAt, setOpensAt] = useState<string | null>(null);
  const [closesAt, setClosesAt] = useState<string | null>(fromLocalInput(quickDate(1, 21)));
  const [busy, setBusy] = useState<'' | 'draft' | 'publish'>('');
  const [problem, setProblem] = useState('');
  const [made, setMade] = useState<QuickTestMade | null>(null);

  const read = async (f?: File) => {
    if (!f) return;
    setProblem('');
    try {
      const parsed = JSON.parse(await f.text()) as TestFile;
      if (!parsed || typeof parsed.title !== 'string' || !Array.isArray(parsed.sections) || parsed.sections.length === 0
        || parsed.sections.some(s => !Array.isArray(s.questions) || s.questions.length === 0)) {
        throw new Error('not a test file');
      }
      setFile(parsed);
      setFileName(f.name);
      setTitle(parsed.title);
      setMinutes(parsed.minutes ?? 60);
      setStrict(parsed.strict ?? true);
      setInstructions(parsed.instructions ?? '');
    } catch {
      setFile(null);
      setProblem('This is not a test file for the portal. Choose the .json file you were given.');
    }
  };

  const exam = file?.mode !== 'PRACTICE';
  const total = file ? file.sections.reduce((n, p) => n + partMarks(p), 0) : 0;
  const count = file ? file.sections.reduce((n, p) => n + p.questions.length, 0) : 0;
  const hasLabs = !!file?.sections.some(p => p.questions.some(q => ['CODING', 'SQL', 'DATA_SCIENCE'].includes(q.create?.type ?? '')));

  const give = async (publish: boolean) => {
    if (!file) return;
    if (!title.trim()) return setProblem('Give the test a name.');
    if (publish && exam && !closesAt) return setProblem('Choose when the exam closes.');
    if (opensAt && closesAt && new Date(closesAt) <= new Date(opensAt)) return setProblem('The closing time must be after the time students can start.');
    setBusy(publish ? 'publish' : 'draft');
    setProblem('');
    try {
      const body: QuickTestInput = {
        courseId: course.id, batchIds, title: title.trim(), mode: exam ? 'EXAM' : 'PRACTICE', minutes, strict: exam && strict, camera: exam && camera, instructions: instructions.trim() || null,
        attempts: file.attempts ?? (exam ? 1 : 3), opensAt, closesAt: exam ? closesAt : null, publish, sections: file.sections,
        syllabus: file.syllabus ?? null, shuffleQuestions: !!file.shuffleQuestions, shuffleOptions: !!file.shuffleOptions, passPercent: file.passPercent ?? 40,
      };
      setMade(await staffApi.quickTest(body));
    } catch (err) { setProblem(toPortalError(err).message); } finally { setBusy(''); }
  };

  if (made) {
    return (
      <Card className="mx-auto max-w-2xl space-y-4 p-8 text-center">
        <CheckCircle2 size={44} className="mx-auto text-emerald-600" aria-hidden="true" />
        <h3 className="text-xl font-bold text-secondary">{made.status === 'PUBLISHED' ? 'Done. Students have it now.' : 'Saved for later.'}</h3>
        <p className="text-gray-700"><strong>{made.title}</strong>: {made.questions} questions, {made.marks} marks{(made.tests ?? 1) > 1 ? `, given to ${made.tests} batches (each has its own results in the Tests list)` : ''}.{' '}
          {made.status === 'PUBLISHED' ? `Students of ${course.name} see it in their portal under the course, and can start it ${opensAt ? `from ${formatWhen(opensAt)}` : 'any time before it closes'}.`
            : 'Students do not see it yet. Open it in the Tests list, set the closing time and press “Save and publish” when you are ready.'}</p>
        {made.status === 'PUBLISHED' && exam && <p className="text-sm text-gray-600">After it closes, open it in the Tests list and press “Release results” so students see their marks. To give the same exam to another course, change the Course box and use the file again.</p>}
        <div className="flex justify-center"><Button onClick={onClose}>Back to the tests</Button></div>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <button onClick={onClose} className="inline-flex items-center gap-1 text-sm font-semibold text-primary"><ArrowLeft size={16} aria-hidden="true" /> Back to the tests</button>
      <Card className="space-y-5 p-6">
        <div>
          <h3 className="text-lg font-bold text-secondary">Use a ready-made test file for {course.name}</h3>
          <p className="text-sm text-gray-600">A test file holds a complete test: its questions, answers and marks. Choose it, check what is in it, and give it to the students.</p>
        </div>
        <div>
          <p className="text-sm font-semibold text-secondary">1. The test file</p>
          <p className="mb-1.5 text-xs text-gray-500">A file ending in .json. It holds the answers too, so do not share it with students.</p>
          <label className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-xl border border-dashed border-gray-300 px-4 text-sm font-semibold text-secondary hover:border-primary focus-within:ring-2 focus-within:ring-primary">
            <input type="file" accept=".json,application/json" className="sr-only" onChange={e => read(e.target.files?.[0])} />
            <FileUp size={15} aria-hidden="true" /> {fileName || 'Choose the file'}
          </label>
        </div>

        {file && (
          <>
            <div className="rounded-xl bg-gray-50 p-4 text-sm">
              <p className="font-semibold text-secondary">What is in it: {count} questions, {total} marks</p>
              <ul className="mt-1 list-disc space-y-1 pl-5 text-gray-700">
                {file.sections.map((p, i) => {
                  const kinds = Array.from(new Set(p.questions.map(q => KIND[q.create?.type ?? ''] ?? 'question')));
                  return <li key={i}><strong>{p.title}</strong>: {p.questions.length} {kinds.join(' / ')} question{p.questions.length === 1 ? '' : 's'}, {partMarks(p)} marks{p.countBest ? `. Students solve any ${p.countBest}; their best ${p.countBest} count` : ''}</li>;
                })}
              </ul>
              <p className="mt-2 text-xs text-gray-600">{exam ? 'Exam: one try. Marks show when you release them.' : 'Practice: marks show at once.'}
                {file.shuffleQuestions || file.shuffleOptions ? ' Each student gets the questions and options in a different order.' : ''} Pass mark {file.passPercent ?? 40}%.</p>
            </div>
            <div>
              <label htmlFor="it-name" className="block text-sm font-semibold text-secondary">2. Test name</label>
              <p className="mb-1.5 text-xs text-gray-500">What students see in their list.</p>
              <input id="it-name" className={field} value={title} maxLength={150} onChange={e => setTitle(e.target.value)} />
            </div>
            <div className="grid gap-5 md:grid-cols-2">
              <div>
                <label htmlFor="it-min" className="block text-sm font-semibold text-secondary">3. Time allowed (minutes)</label>
                <p className="mb-1.5 text-xs text-gray-500">From when a student presses Start. The file suggests {file.minutes ?? 60}.</p>
                <input id="it-min" type="number" min={1} max={600} className={cx(field, 'max-w-32')} value={minutes} onChange={e => setMinutes(Math.max(1, Number(e.target.value) || 1))} />
              </div>
            </div>
            <fieldset>
              <legend className="text-sm font-semibold text-secondary">4. Who is it for?</legend>
              <p className="mb-1.5 text-xs text-gray-500">Everyone in this course, or tick the batches that should get it.</p>
              <BatchPicker course={course} value={batchIds} onChange={setBatchIds} idPrefix="it" />
            </fieldset>
            <div>
              <label htmlFor="it-open" className="block text-sm font-semibold text-secondary">5. When can students start?</label>
              <p className="mb-1.5 text-xs text-gray-500">Leave it on “Now” and they can start as soon as you give it. Or pick the date and time of the exam; before that they see it in their list but cannot open it.</p>
              <div className="flex flex-wrap items-center gap-2">
                <button type="button" onClick={() => setOpensAt(null)}
                  className={cx('rounded-full border px-3 py-1.5 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary', !opensAt ? 'border-primary bg-orange-50 text-primary' : 'border-gray-200 text-gray-700 hover:border-gray-400')}>Now</button>
                <input id="it-open" type="datetime-local" className={cx(field, 'max-w-xs')} value={toLocalInput(opensAt)} onChange={e => setOpensAt(e.target.value ? fromLocalInput(e.target.value) : null)} />
              </div>
            </div>
            {exam && (
              <div>
                <label htmlFor="it-close" className="block text-sm font-semibold text-secondary">6. When does the exam close?</label>
                <p className="mb-1.5 text-xs text-gray-500">After this nobody can start it, and anyone still writing is submitted. Leave enough time after the start for the whole exam.</p>
                <div className="mb-2 flex flex-wrap gap-2">
                  {([['Today, 9 pm', quickDate(0, 21)], ['Tomorrow, 9 pm', quickDate(1, 21)], ['In 3 days', quickDate(3, 21)], ['In 1 week', quickDate(7, 21)]] as const).map(([label, value]) => (
                    <button key={label} type="button" onClick={() => setClosesAt(fromLocalInput(value))}
                      className={cx('rounded-full border px-3 py-1.5 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary', toLocalInput(closesAt) === value ? 'border-primary bg-orange-50 text-primary' : 'border-gray-200 text-gray-700 hover:border-gray-400')}>{label}</button>
                  ))}
                </div>
                <input id="it-close" type="datetime-local" className={cx(field, 'max-w-xs')} value={toLocalInput(closesAt)} onChange={e => setClosesAt(fromLocalInput(e.target.value))} />
              </div>
            )}
          </>
        )}

        {file && exam && (
          <fieldset>
            <legend className="text-sm font-semibold text-secondary">7. Exam rules</legend>
            <p className="mb-1.5 text-xs text-gray-500">Always on: one try; leaving the page or switching tab is recorded with a warning, and after 5 times the exam is submitted automatically.</p>
            <label className={cx('flex cursor-pointer items-start gap-2 rounded-xl border p-3 text-sm', strict ? 'border-primary bg-orange-50' : 'border-gray-200')}>
              <input type="checkbox" className="mt-1 accent-[#FF6A00]" checked={strict} onChange={e => setStrict(e.target.checked)} />
              <span><span className="font-semibold text-secondary">Strict exam: no copy-paste, and fullscreen</span><br />
                <span className="text-xs text-gray-600">Copy, cut, paste and right-click are switched off, so every answer and program is typed by the student. The exam fills the screen, and leaving fullscreen counts as leaving the page.</span></span>
            </label>
            <label className={cx('mt-2 flex cursor-pointer items-start gap-2 rounded-xl border p-3 text-sm', camera ? 'border-primary bg-orange-50' : 'border-gray-200')}>
              <input type="checkbox" className="mt-1 accent-[#FF6A00]" checked={camera} onChange={e => setCamera(e.target.checked)} />
              <span><span className="font-semibold text-secondary">Watch by camera</span><br />
                <span className="text-xs text-gray-600">Each student&apos;s own camera is checked by a program on their computer. A phone in the picture, a second person or an empty seat gives a warning with a photo, and counts towards the 5. Students agree to it before starting. A computer with no camera can still start and is shown to you as &ldquo;No camera&rdquo;, so seat those students where you can see them.</span></span>
            </label>
            <label htmlFor="it-ins" className="mt-3 block text-sm font-semibold text-secondary">Your own instructions for students (optional)</label>
            <p className="mb-1.5 text-xs text-gray-500">Shown first on the instructions screen. Example: Keep your ID card on the desk. Rough work on paper only.</p>
            <textarea id="it-ins" rows={2} maxLength={2000} className={field} value={instructions} onChange={e => setInstructions(e.target.value)} />
            <p className="mt-2 text-xs text-gray-500">Students see every rule on an instructions screen when they press Start, and must tick that they have read it before the timer begins.</p>
          </fieldset>
        )}
        {problem && <p className="rounded-xl border border-red-100 bg-red-50 p-3 text-sm text-red-800" role="alert">{problem}</p>}
        {busy && <p className="rounded-xl bg-sky-50 p-3 text-sm text-sky-900" role="status">Saving{hasLabs ? ' and checking every program and query against its answer. This can take a minute or two; keep this page open.' : '…'}</p>}
        {file && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-gray-100 pt-4">
            <p className="text-sm text-gray-600">Students see nothing until you press “Give to students now”.</p>
            <div className="flex flex-wrap gap-2">
              <Button tone="ghost" busy={busy === 'draft'} disabled={!!busy} onClick={() => give(false)}>Save for later</Button>
              <Button busy={busy === 'publish'} disabled={!!busy} onClick={() => give(true)}><Send size={15} aria-hidden="true" /> Give to students now</Button>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
};

export default ImportTest;
