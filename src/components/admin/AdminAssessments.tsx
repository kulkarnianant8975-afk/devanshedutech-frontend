import React, { useCallback, useEffect, useState } from 'react';
import { ClipboardCheck } from 'lucide-react';
import { toPortalError } from '../../portal/api';
import { Overview, staffApi } from '../../portal/staffApi';
import { ErrorNote, Spinner, cx } from '../../portal/ui';
import SectionIntro from './SectionIntro';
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
type Tab = 'tests' | 'work' | 'questions' | 'datasets' | 'students' | 'marking';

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
  const tabs: { id: Tab; label: string; show: boolean }[] = [
    { id: 'tests', label: 'Tests', show: true },
    { id: 'work', label: 'Daily tests & assignments', show: true },
    { id: 'questions', label: 'Question bank', show: true },
    { id: 'datasets', label: 'Datasets', show: true },
    { id: 'students', label: 'Students', show: true },
    { id: 'marking', label: `Marking${overview.awaitingMarking ? ` (${overview.awaitingMarking})` : ''}`, show: overview.canGrade },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h2 className="flex items-center gap-2 text-2xl font-bold text-secondary"><ClipboardCheck className="text-primary" aria-hidden="true" /> Tests</h2>
        <label className="flex items-center gap-2 text-sm">
          <span className="text-gray-500">Course</span>
          <select value={courseId} onChange={e => setCourseId(e.target.value)}
            className="rounded-xl border border-gray-200 bg-white px-3 py-2 font-medium focus:outline-none focus:ring-2 focus:ring-primary">
            {overview.courses.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>
      </div>

      <SectionIntro screen="tests"
        purpose="Make a test, give it to your students in their portal, then see their marks. Pick the course on the right first."
        steps={[
          'Students: give an enrolled student a portal login. They sign in with their mobile number.',
          'Question bank: write the questions for this course.',
          'Tests: make a series, add a test, pick its questions, set the dates, then Publish.',
          'After it closes: mark any written answers, then Release results. Ranks appear for students at that moment.',
        ]} />

      {/* Labs depend on a separate service. When it is away, say so here rather than at publish time. */}
      {!overview.runner.available && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900" role="status">
          <p className="font-semibold">Coding, SQL and data science labs are {overview.runner.configured ? 'paused' : 'switched off'}</p>
          <p className="mt-1">{overview.runner.problems.join(' ')} Theory tests are not affected.</p>
        </div>
      )}
      {overview.runner.available && (overview.runner.queue.queued > 0 || overview.runner.queue.failed > 0) && (
        <p className="text-sm text-gray-600" role="status">Grading queue: {overview.runner.queue.queued} waiting, {overview.runner.queue.running} running{overview.runner.queue.failed ? `, ${overview.runner.queue.failed} could not be graded automatically (they are in Marking)` : ''}.</p>
      )}

      {overview.courses.length === 0 ? (
        <ErrorNote>No course is assigned to you yet. An admin assigns instructors to courses.</ErrorNote>
      ) : (
        <>
          <div role="tablist" aria-label="Tests sections" className="flex flex-wrap gap-2 border-b border-gray-200">
            {tabs.filter(t => t.show).map(t => (
              <button key={t.id} role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)}
                className={cx('-mb-px border-b-2 px-4 py-2.5 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
                  tab === t.id ? 'border-primary text-primary' : 'border-transparent text-gray-500 hover:text-secondary')}>
                {t.label}
              </button>
            ))}
          </div>
          {course && tab === 'tests' && <TestsPanel key={course.id} course={course} canManage={overview.canManage} canGrade={overview.canGrade} runner={overview.runner} />}
          {course && tab === 'work' && <WorkPanel key={course.id} course={course} canManage={overview.canManage} canGrade={overview.canGrade} />}
          {course && tab === 'questions' && <QuestionsPanel key={course.id} course={course} canManage={overview.canManage} runnable={overview.runner.available ? overview.runner.languages : []} />}
          {course && tab === 'datasets' && <DatasetsPanel key={course.id} course={course} canManage={overview.canManage} />}
          {course && tab === 'students' && <StudentsPanel key={course.id} course={course} canManage={overview.canManageStudents} courses={overview.courses} canAssignStaff={!!overview.canAssignStaff} onBatchesChanged={load} />}
          {tab === 'marking' && <MarkingPanel canGrade={overview.canGrade} canManage={overview.canManage} onChanged={load} />}
        </>
      )}
    </div>
  );
};

export default AdminAssessments;
