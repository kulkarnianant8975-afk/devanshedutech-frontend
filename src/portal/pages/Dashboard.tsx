import React from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, CalendarClock, Clock, PlayCircle, Target, Trophy } from 'lucide-react';
import { portalApi, toPortalError, TestCard } from '../api';
import { Card, Chip, Empty, ErrorNote, Spinner, STATE, KIND_LABEL, formatDuration, formatWhen, fromNow, timeZoneName } from '../ui';
import Notices from './Notices';

const linkButton = 'inline-flex items-center justify-center gap-2 rounded-xl px-5 min-h-11 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-primary';

const TestRow: React.FC<{ t: TestCard }> = ({ t }) => (
  <Link to={`/portal/test/${t.id}`} className="flex items-center justify-between gap-3 rounded-xl border border-gray-100 p-4 hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
    <div className="min-w-0">
      <p className="font-semibold text-secondary truncate">{t.title}</p>
      <p className="text-xs text-gray-500 truncate">
        {t.course} · {KIND_LABEL[t.kind] ?? t.kind} · {formatDuration(t.durationSeconds)}
        {t.state === 'UPCOMING' && t.opensAt ? ` · opens ${formatWhen(t.opensAt)}` : ''}
        {t.state === 'AVAILABLE' && t.closesAt ? ` · closes ${formatWhen(t.closesAt)}` : ''}
      </p>
    </div>
    <Chip tone={STATE[t.state].tone}>{STATE[t.state].label}</Chip>
  </Link>
);

/** The daily tests and assignments still to hand in, soonest first. Hidden when there are none. */
const WorkToDo: React.FC = () => {
  const { data } = useQuery({ queryKey: ['portal', 'work'], queryFn: portalApi.workList, staleTime: 30_000 });
  const todo = (data?.items ?? []).filter(i => ['TODO', 'OVERDUE', 'REDO'].includes(i.state)).sort((a, b) => Number(b.state === 'REDO') - Number(a.state === 'REDO') || a.dueAt.localeCompare(b.dueAt));
  if (todo.length === 0) return null;
  return (
    <Card className="p-5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-bold text-secondary">To hand in ({todo.length})</h2>
        <Link to="/portal/work" className="text-sm font-semibold text-primary underline">All my work</Link>
      </div>
      <ul className="mt-2 divide-y divide-gray-100">
        {todo.slice(0, 4).map(w => (
          <li key={w.id}>
            <Link to={`/portal/work/${w.id}`} className="flex flex-wrap items-center justify-between gap-2 py-2.5 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
              <span><span className="font-semibold text-secondary">{w.title}</span> <span className="text-xs text-gray-500">{w.kind === 'DAILY' ? 'Daily test' : 'Assignment'}</span></span>
              <Chip tone={w.state === 'OVERDUE' ? 'red' : w.state === 'REDO' ? 'amber' : 'orange'}>{w.state === 'OVERDUE' ? 'Late: hand it in now' : w.state === 'REDO' ? 'Do it again' : `Due ${formatWhen(w.dueAt)}`}</Chip>
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  );
};

const Dashboard: React.FC = () => {
  const { data, isLoading, error, refetch } = useQuery({ queryKey: ['portal', 'dashboard'], queryFn: portalApi.dashboard, staleTime: 15_000 });
  if (isLoading) return <Spinner />;
  if (error || !data) return <ErrorNote onRetry={() => refetch()}>{toPortalError(error).message}</ErrorNote>;

  const { resume, next, upcoming, practice, courses, series, recent, weakTopics } = data;
  const nothingYet = courses.length === 0;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-secondary">Hello, {data.student.name.split(' ')[0]}</h1>
        <p className="text-sm text-gray-500">Times are shown in {timeZoneName()}.</p>
      </div>

      <Notices />
      <WorkToDo />

      <Link to="/portal/practice" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-secondary p-5 text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">
        <span>
          <span className="block text-lg font-bold">Practice coding at your own pace</span>
          <span className="block text-sm text-gray-300">C, C++, Java, Python, JavaScript and SQL, in stages that unlock as you solve. Earn points and climb the leaderboard.</span>
        </span>
        <span className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold">Open practice <ArrowRight size={16} aria-hidden="true" /></span>
      </Link>

      {/* The one thing to do next always comes first. */}
      {resume ? (
        <Card className="p-6 border-orange-200 bg-orange-50">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <Chip tone="orange"><Clock size={12} aria-hidden="true" /> Test in progress</Chip>
              <h2 className="mt-2 text-xl font-bold text-secondary">{resume.title}</h2>
              <p className="text-sm text-gray-600">{resume.course} · ends {formatWhen(resume.deadlineAt)} ({fromNow(resume.deadlineAt)})</p>
            </div>
            <Link to={`/portal/test/${resume.testId}/exam`} className={`${linkButton} bg-primary text-white hover:bg-orange-600`}>
              <PlayCircle size={18} aria-hidden="true" /> Resume attempt
            </Link>
          </div>
        </Card>
      ) : next ? (
        <Card className="p-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <Chip tone={next.state === 'AVAILABLE' ? 'green' : 'blue'}>
                <CalendarClock size={12} aria-hidden="true" /> {next.state === 'AVAILABLE' ? 'Open now' : 'Next test'}
              </Chip>
              <h2 className="mt-2 text-xl font-bold text-secondary">{next.title}</h2>
              <p className="text-sm text-gray-600">
                {next.course} · {formatDuration(next.durationSeconds)}
                {next.state === 'UPCOMING' && next.opensAt ? ` · opens ${formatWhen(next.opensAt)} (${fromNow(next.opensAt)})` : ''}
                {next.state === 'AVAILABLE' && next.closesAt ? ` · closes ${formatWhen(next.closesAt)} (${fromNow(next.closesAt)})` : ''}
              </p>
            </div>
            <Link to={`/portal/test/${next.id}`} className={`${linkButton} ${next.state === 'AVAILABLE' ? 'bg-primary text-white hover:bg-orange-600' : 'bg-white border border-gray-200 text-secondary hover:border-gray-400'}`}>
              {next.state === 'AVAILABLE' ? 'View and start' : 'View details'} <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </div>
        </Card>
      ) : nothingYet ? (
        <Empty title="You are not enrolled in a course yet">Once the office adds you to a course, your tests will appear here.</Empty>
      ) : (
        <Empty title="No tests scheduled right now">New tests appear here as soon as your instructor publishes them.</Empty>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2 space-y-6">
          <section aria-labelledby="d-practice">
            <h2 id="d-practice" className="mb-3 font-bold text-secondary flex items-center gap-2"><Target size={18} className="text-primary" aria-hidden="true" /> Today&apos;s practice</h2>
            {practice.length ? <div className="space-y-2">{practice.map(t => <TestRow key={t.id} t={t} />)}</div>
              : <Empty title="No practice sets yet">Practice does not affect your rank. It will show up here when it is added.</Empty>}
          </section>

          {upcoming.length > 1 && (
            <section aria-labelledby="d-upcoming">
              <h2 id="d-upcoming" className="mb-3 font-bold text-secondary">Coming up</h2>
              <div className="space-y-2">{upcoming.slice(1).map(t => <TestRow key={t.id} t={t} />)}</div>
            </section>
          )}

          <section aria-labelledby="d-series">
            <h2 id="d-series" className="mb-3 font-bold text-secondary">Your test series</h2>
            {series.length ? (
              <div className="grid gap-3 sm:grid-cols-2">
                {series.map(s => (
                  <Link key={s.id} to={`/portal/course/${s.courseId}`} className="rounded-2xl border border-gray-100 bg-white p-4 hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
                    <p className="font-semibold text-secondary">{s.title}</p>
                    <p className="text-xs text-gray-500">{s.course}</p>
                    <div className="mt-3 h-2 rounded-full bg-gray-100" role="progressbar" aria-valuemin={0} aria-valuemax={s.total} aria-valuenow={s.done} aria-label={`${s.done} of ${s.total} tests done`}>
                      <div className="h-2 rounded-full bg-primary" style={{ width: `${s.total ? (100 * s.done) / s.total : 0}%` }} />
                    </div>
                    <p className="mt-1 text-xs text-gray-500">{s.done} of {s.total} done</p>
                  </Link>
                ))}
              </div>
            ) : <Empty title="No series yet" />}
          </section>
        </div>

        <div className="space-y-6">
          <section aria-labelledby="d-recent">
            <h2 id="d-recent" className="mb-3 font-bold text-secondary flex items-center gap-2"><Trophy size={18} className="text-primary" aria-hidden="true" /> Recent scores</h2>
            {recent.length ? (
              <Card className="divide-y divide-gray-100">
                {recent.map(r => (
                  <Link key={r.attemptId} to={`/portal/result/${r.attemptId}`} className="flex items-center justify-between gap-3 p-4 hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-secondary truncate">{r.title}</p>
                      <p className="text-xs text-gray-500">{r.practice ? 'Practice · ' : ''}{formatWhen(r.submittedAt)}</p>
                    </div>
                    {r.resultsReleased && r.percent != null
                      ? <span className={`text-lg font-bold ${r.passed ? 'text-emerald-600' : 'text-red-600'}`}>{r.percent}%</span>
                      : <Chip tone="amber">Result pending</Chip>}
                  </Link>
                ))}
              </Card>
            ) : <Empty title="No scores yet">Your results will appear here after your first test.</Empty>}
          </section>

          <section aria-labelledby="d-weak">
            <h2 id="d-weak" className="mb-3 font-bold text-secondary">Topics to practise</h2>
            {weakTopics.length ? (
              <Card className="p-4 space-y-3">
                {weakTopics.map(w => (
                  <div key={w.topic}>
                    <div className="flex justify-between text-sm"><span className="font-medium text-secondary">{w.topic}</span><span className="text-gray-500">{w.accuracy}%</span></div>
                    <div className="mt-1 h-1.5 rounded-full bg-gray-100"><div className="h-1.5 rounded-full bg-red-400" style={{ width: `${w.accuracy}%` }} /></div>
                    {w.practiceTestId && <Link to={`/portal/test/${w.practiceTestId}`} className="mt-1 inline-block text-xs font-semibold text-primary underline">Practise this</Link>}
                  </div>
                ))}
              </Card>
            ) : <Empty title="Nothing to flag">After a few results, the topics where you drop marks are listed here.</Empty>}
          </section>

          <section aria-labelledby="d-courses">
            <h2 id="d-courses" className="mb-3 font-bold text-secondary">Your courses</h2>
            <div className="space-y-2">
              {courses.map(c => (
                <Link key={c.courseId} to={`/portal/course/${c.courseId}`} className="block rounded-xl border border-gray-100 bg-white p-4 hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-semibold text-secondary">{c.name}</p>
                    {c.access !== 'ACTIVE' && <Chip tone="red">{c.access === 'EXPIRED' ? 'Access ended' : 'Paused'}</Chip>}
                  </div>
                  <p className="text-xs text-gray-500">{c.batch ?? 'No batch yet'} · Tests, labs and ranks</p>
                </Link>
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};

export default Dashboard;
