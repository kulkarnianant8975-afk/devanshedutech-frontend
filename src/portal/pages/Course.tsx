import React from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Lock, Trophy } from 'lucide-react';
import { portalApi, toPortalError, TestCard } from '../api';
import { Card, Chip, Empty, ErrorNote, Spinner, STATE, KIND_LABEL, formatDuration, formatWhen } from '../ui';

const when = (t: TestCard): string => {
  if (t.state === 'UPCOMING' && t.opensAt) return `Opens ${formatWhen(t.opensAt)}`;
  if (t.state === 'AVAILABLE' && t.closesAt) return `Closes ${formatWhen(t.closesAt)}`;
  if (t.state === 'IN_PROGRESS') return 'You have started this';
  if (t.reason) return t.reason;
  if (t.closesAt) return `Closed ${formatWhen(t.closesAt)}`;
  return '';
};

const Course: React.FC = () => {
  const { course = '' } = useParams();
  const { data, isLoading, error, refetch } = useQuery({ queryKey: ['portal', 'course', course], queryFn: () => portalApi.course(course), staleTime: 15_000 });
  if (isLoading) return <Spinner />;
  if (error || !data) return <ErrorNote onRetry={() => refetch()}>{toPortalError(error).message}</ErrorNote>;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm text-gray-500"><Link to="/portal" className="underline">Dashboard</Link> / Course</p>
          <h1 className="text-2xl font-bold text-secondary">{data.name}</h1>
          <p className="text-sm text-gray-500">{data.batch ? `Batch: ${data.batch}` : 'No batch yet'} · Tests & Labs</p>
        </div>
        <Link to={`/portal/course/${data.courseId}/rankings`} className="inline-flex items-center gap-2 rounded-xl border border-gray-200 bg-white px-4 min-h-11 text-sm font-semibold hover:border-gray-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
          <Trophy size={16} className="text-primary" aria-hidden="true" /> Rankings
        </Link>
      </div>

      {data.access !== 'ACTIVE' && (
        <ErrorNote>{data.access === 'EXPIRED' ? 'Your access to this course has ended. You can still see your past results.' : 'Your access to this course is paused. Speak to the office.'}</ErrorNote>
      )}

      {data.series.length === 0 && <Empty title="No tests published yet">Your instructor has not published any tests for this course.</Empty>}

      {data.series.map(s => (
        <section key={s.id} aria-labelledby={`s-${s.id}`}>
          <div className="mb-3">
            <h2 id={`s-${s.id}`} className="text-lg font-bold text-secondary">{s.title}</h2>
            <p className="text-sm text-gray-500">{[s.module, s.topic, s.difficulty && s.difficulty.toLowerCase()].filter(Boolean).join(' · ')}{s.description ? ` — ${s.description}` : ''}</p>
          </div>
          {s.tests.length === 0 ? <Empty title="Nothing in this series yet" /> : (
            <Card className="divide-y divide-gray-100">
              {s.tests.map(t => (
                <Link key={t.id} to={`/portal/test/${t.id}`} className="flex flex-wrap items-center justify-between gap-3 p-4 hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary">
                  <div className="min-w-0">
                    <p className="font-semibold text-secondary">{t.state === 'LOCKED' && <Lock size={14} className="inline mr-1 -mt-0.5" aria-hidden="true" />}{t.title}</p>
                    <p className="text-xs text-gray-500">
                      {KIND_LABEL[t.kind] ?? t.kind} · {formatDuration(t.durationSeconds)}
                      {t.policy === 'PRACTICE' ? ' · not ranked' : ''}{t.policy === 'STRICT' ? ' · strict exam' : ''} · {when(t)}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    {t.resultsReleased && t.lastPercent != null && <span className="text-sm font-bold text-secondary">{t.lastPercent}%</span>}
                    {t.lastAttemptId && !t.resultsReleased && <Chip tone="amber">Result pending</Chip>}
                    <Chip tone={STATE[t.state].tone}>{STATE[t.state].label}</Chip>
                  </div>
                </Link>
              ))}
            </Card>
          )}
        </section>
      ))}
    </div>
  );
};

export default Course;
