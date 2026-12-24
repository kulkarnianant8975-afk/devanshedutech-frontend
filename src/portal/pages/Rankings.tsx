import React from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { portalApi, toPortalError } from '../api';
import { ErrorNote, Spinner } from '../ui';
import Leaderboard from './Leaderboard';

const Rankings: React.FC = () => {
  const { course = '' } = useParams();
  const { data, isLoading, error, refetch } = useQuery({ queryKey: ['portal', 'rankings', course], queryFn: () => portalApi.rankings(course), staleTime: 30_000 });
  if (isLoading) return <Spinner />;
  if (error || !data) return <ErrorNote onRetry={() => refetch()}>{toPortalError(error).message}</ErrorNote>;
  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm text-gray-500"><Link to="/portal" className="underline">Dashboard</Link> / <Link to={`/portal/course/${data.courseId}`} className="underline">{data.name}</Link></p>
        <h1 className="text-2xl font-bold text-secondary">Rankings</h1>
        <p className="text-sm text-gray-500">A series score is the average of your percentages in its closed tests. A missed test counts as 0; an excused test is left out. Practice is never ranked.</p>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <Leaderboard board={data.overall} title="Whole course" />
        <Leaderboard board={data.overallBatch} title="Your batch" />
      </div>
      {data.series.map(s => (
        <section key={s.id} aria-labelledby={`r-${s.id}`}>
          <h2 id={`r-${s.id}`} className="mb-3 text-lg font-bold text-secondary">{s.title}</h2>
          <div className="grid gap-4 md:grid-cols-2">
            <Leaderboard board={s.course} title="All batches" />
            <Leaderboard board={s.batch} title="Your batch" />
          </div>
        </section>
      ))}
    </div>
  );
};

export default Rankings;
