import React, { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, ClipboardCheck, Database, Library, PenLine } from 'lucide-react';
import { toPortalError } from '../../portal/api';
import { Overview, staffApi } from '../../portal/staffApi';
import { ErrorNote, Spinner, cx } from '../../portal/ui';
import TestsPanel from './assessments/TestsPanel';
import QuestionsPanel from './assessments/QuestionsPanel';
import StudentsPanel from './assessments/StudentsPanel';
import MarkingPanel from './assessments/MarkingPanel';
import DatasetsPanel from './assessments/DatasetsPanel';
import WorkPanel from './assessments/WorkPanel';

/**
 * Tests: where staff build, run and mark assessments for the student portal.
 *
 * Everything is per course. An instructor sees only the courses assigned to them; the server
 * decides that, this screen only reflects it.
 */
type Tab = 'tests' | 'work' | 'students' | 'more' | 'questions' | 'datasets' | 'marking';

/** The three places a teacher works every day. Everything else sits one press away, under More. */
const MAIN: { id: Tab; label: string }[] = [
  { id: 'tests', label: 'Tests' },
  { id: 'work', label: 'Daily work' },
  { id: 'students', label: 'Students' },
  { id: 'more', label: 'More' },
];
const UNDER_MORE: Tab[] = ['questions', 'datasets', 'marking'];

const AdminAssessments: React.FC = () => {
  const [overview, setOverview] = useState<Overview | null>(null);
  const [courseId, setCourseId] = useState('');
  const [tab, setTab] = useState<Tab>('tests');
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const o = await staffApi.overview();
      setOverview(o);
      setCourseId(current => current || o.courses[0]?.id || '');
      setError('');
    } catch (err) {
      const e = toPortalError(err);
      setError(e.status === 404 ? 'The student portal is switched off on this server.' : e.message);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  if (error) return <ErrorNote onRetry={load}>{error}</ErrorNote>;
  if (!overview) return <Spinner />;

  const course = overview.courses.find(c => c.id === courseId);
  const shown: Tab = UNDER_MORE.includes(tab) ? 'more' : tab;
  const toMark = overview.canGrade ? overview.awaitingMarking : 0;
  const more: { id: Tab; icon: React.ReactNode; title: string; about: string; show: boolean }[] = [
    { id: 'marking', icon: <PenLine size={20} aria-hidden="true" />, title: `Answers to mark${toMark ? ` (${toMark})` : ''}`,
      about: 'Written answers from every course that are waiting for marks, and students who asked for a re-check.', show: overview.canGrade },
    { id: 'datasets', icon: <Database size={20} aria-hidden="true" />, title: 'Data projects',
      about: 'Upload a data file (CSV) and give it to students as a practice project.', show: true },
    { id: 'questions', icon: <Library size={20} aria-hidden="true" />, title: 'Question bank',
      about: 'Every question of this course in one list. Only needed when you want to use an old question again.', show: true },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl border border-gray-200 bg-white px-4 py-3">
        <ClipboardCheck className="text-primary" aria-hidden="true" />
        <label className="flex flex-wrap items-center gap-2 text-sm">
          <span className="font-semibold text-secondary">Course</span>
          <select value={courseId} onChange={e => setCourseId(e.target.value)}
            className="rounded-xl border border-gray-200 bg-white px-3 py-2 text-base font-semibold text-secondary focus:outline-none focus:ring-2 focus:ring-primary">
            {overview.courses.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>
        {course && <p className="text-sm text-gray-500">{course.students} student{course.students === 1 ? '' : 's'} · {course.batches.length} batch{course.batches.length === 1 ? '' : 'es'}. Everything below is for this course.</p>}
      </div>

      {/* Labs depend on a separate service. When it is away, say so here rather than at publish time. */}
      {!overview.runner.available && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900" role="status">
          <p className="font-semibold">Coding, SQL and data science labs are {overview.runner.configured ? 'paused' : 'switched off'}</p>
          <p className="mt-1">{overview.runner.problems.join(' ')} Theory tests are not affected.</p>
        </div>
      )}
      {overview.runner.available && (overview.runner.queue.queued > 0 || overview.runner.queue.failed > 0) && (
        <p className="text-sm text-gray-600" role="status">Programs being checked: {overview.runner.queue.queued} waiting, {overview.runner.queue.running} running{overview.runner.queue.failed ? `, ${overview.runner.queue.failed} could not be checked automatically (they are in Answers to mark)` : ''}.</p>
      )}
      {toMark > 0 && tab !== 'marking' && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3" role="status">
          <p className="text-sm font-semibold text-amber-900">{toMark} written answer{toMark === 1 ? ' is' : 's are'} waiting for your marks.</p>
          <button type="button" onClick={() => setTab('marking')} className="rounded-xl bg-secondary px-4 py-2 text-sm font-semibold text-white hover:bg-black">Mark now</button>
        </div>
      )}

      {overview.courses.length === 0 ? (
        <ErrorNote>No course is assigned to you yet. An admin assigns instructors to courses.</ErrorNote>
      ) : (
        <>
          <div role="tablist" aria-label="Tests sections" className="flex flex-wrap gap-2">
            {MAIN.map(t => (
              <button key={t.id} role="tab" aria-selected={shown === t.id} onClick={() => setTab(t.id)}
                className={cx('rounded-full px-5 py-2.5 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2',
                  shown === t.id ? 'bg-secondary text-white' : 'bg-white text-gray-600 border border-gray-200 hover:border-gray-400')}>
                {t.label}{t.id === 'more' && toMark > 0 ? ` (${toMark})` : ''}
              </button>
            ))}
          </div>
          {course && tab === 'tests' && <TestsPanel key={course.id} course={course} courses={overview.courses} canManage={overview.canManage} canGrade={overview.canGrade} runner={overview.runner} />}
          {course && tab === 'work' && <WorkPanel key={course.id} course={course} canManage={overview.canManage} canGrade={overview.canGrade} />}
          {course && tab === 'students' && <StudentsPanel key={course.id} course={course} canManage={overview.canManageStudents} courses={overview.courses} canAssignStaff={!!overview.canAssignStaff} onBatchesChanged={load} />}
          {tab === 'more' && (
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {more.filter(m => m.show).map(m => (
                <li key={m.id}>
                  <button type="button" onClick={() => setTab(m.id)}
                    className="flex h-full w-full items-start gap-3 rounded-2xl border border-gray-200 bg-white p-5 text-left hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
                    <span className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-orange-50 text-primary">{m.icon}</span>
                    <span className="min-w-0"><span className="block font-bold text-secondary">{m.title}</span><span className="mt-1 block text-sm text-gray-600">{m.about}</span></span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {UNDER_MORE.includes(tab) && (
            <button type="button" onClick={() => setTab('more')} className="inline-flex items-center gap-1 text-sm font-semibold text-primary"><ArrowLeft size={16} aria-hidden="true" /> Back to More</button>
          )}
          {course && tab === 'questions' && <QuestionsPanel key={course.id} course={course} canManage={overview.canManage} runnable={overview.runner.available ? overview.runner.languages : []} />}
          {course && tab === 'datasets' && <DatasetsPanel key={course.id} course={course} canManage={overview.canManage} />}
          {tab === 'marking' && <MarkingPanel canGrade={overview.canGrade} canManage={overview.canManage} onChanged={load} />}
        </>
      )}
    </div>
  );
};

export default AdminAssessments;
