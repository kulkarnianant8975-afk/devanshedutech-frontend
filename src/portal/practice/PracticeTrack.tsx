import React from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { CheckCircle2, ChevronRight, Circle, CircleDot, Lock } from 'lucide-react';
import { PracticeProblemRow, portalApi, toPortalError } from '../api';
import { Card, Chip, ErrorNote, Spinner, cx } from '../ui';

export const DIFFICULTY: Record<string, 'green' | 'amber' | 'red'> = { Easy: 'green', Medium: 'amber', Hard: 'red' };

const StatusIcon: React.FC<{ status: PracticeProblemRow['status'] }> = ({ status }) =>
  status === 'SOLVED' ? <CheckCircle2 size={20} className="shrink-0 text-emerald-600" aria-label="Solved" />
    : status === 'ATTEMPTED' ? <CircleDot size={20} className="shrink-0 text-amber-500" aria-label="Started, not solved yet" />
      : <Circle size={20} className="shrink-0 text-gray-300" aria-label="Not started" />;

/** One language: its stages, which are open, and the problems in each. */
const PracticeTrack: React.FC = () => {
  const { track = '' } = useParams();
  const { data: t, isLoading, error, refetch } = useQuery({ queryKey: ['portal', 'practice', track], queryFn: () => portalApi.practiceTrack(track), staleTime: 5_000 });
  if (isLoading) return <Spinner />;
  if (error || !t) return <ErrorNote onRetry={() => refetch()}>{toPortalError(error).message}</ErrorNote>;

  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm text-gray-500"><Link to="/portal/practice" className="underline">Practice</Link></p>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-secondary">{t.title}</h1>
            <p className="max-w-2xl text-sm text-gray-600">{t.about}</p>
          </div>
          <p className="rounded-2xl bg-secondary px-5 py-2.5 text-white"><span className="text-xl font-bold tabular-nums">{t.points}</span> <span className="text-sm text-gray-300">of {t.maxPoints} points</span></p>
        </div>
      </div>

      {t.stages.map(s => (
        <section key={s.number} aria-labelledby={`stage-${s.number}`}>
          <Card className={cx('overflow-hidden', !s.unlocked && 'bg-gray-50')}>
            <div className="flex flex-wrap items-center justify-between gap-3 p-5">
              <div className="min-w-0">
                <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">Stage {s.number}</p>
                <h2 id={`stage-${s.number}`} className={cx('text-lg font-bold', s.unlocked ? 'text-secondary' : 'text-gray-500')}>{s.title}</h2>
                <p className="text-sm text-gray-600">{s.about}</p>
              </div>
              {s.unlocked ? (
                <div className="w-full sm:w-56">
                  <div className="h-2 rounded-full bg-gray-100" role="img" aria-label={`${s.solved} of ${s.total} solved`}>
                    <div className="h-2 rounded-full bg-emerald-500" style={{ width: `${(s.solved / Math.max(1, s.total)) * 100}%` }} />
                  </div>
                  <p className="mt-1 flex justify-between text-xs text-gray-500"><span>{s.solved} of {s.total} solved</span><span>{s.points} / {s.maxPoints} pts</span></p>
                  {s.number < t.stages.length && s.solved < s.neededForNext && (
                    <p className="mt-1 text-xs text-gray-600">Solve {s.neededForNext - s.solved} more to open stage {s.number + 1}.</p>
                  )}
                </div>
              ) : (
                <p className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2 text-sm font-semibold text-gray-600 shadow-sm">
                  <Lock size={16} aria-hidden="true" /> Locked: solve {s.toUnlock} more in stage {s.number - 1}
                </p>
              )}
            </div>
            {s.unlocked ? (
              <ul className="divide-y divide-gray-100 border-t border-gray-100">
                {s.problems.map(p => (
                  <li key={p.key}>
                    <Link to={`/portal/practice/${t.id}/${p.key}`}
                      className="flex items-center gap-3 px-5 py-3 hover:bg-orange-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary">
                      <StatusIcon status={p.status} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium text-secondary">{p.title}</span>
                        {p.status === 'ATTEMPTED' && <span className="text-xs text-gray-500">{p.earned > 0 ? `${p.earned} of ${p.points} points so far` : `${p.attempts} attempt${p.attempts === 1 ? '' : 's'}`}</span>}
                      </span>
                      <Chip tone={DIFFICULTY[p.difficulty]}>{p.difficulty}</Chip>
                      <span className="w-14 text-right text-sm tabular-nums text-gray-600">{p.points} pts</span>
                      <span className="hidden w-16 items-center justify-end gap-0.5 text-sm font-semibold text-primary sm:inline-flex">{p.status === 'SOLVED' ? 'Open' : 'Solve'} <ChevronRight size={15} aria-hidden="true" /></span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="border-t border-gray-100 px-5 py-3 text-sm text-gray-500">{s.total} problems: {s.problems.map(p => p.title).join(', ')}.</p>
            )}
          </Card>
        </section>
      ))}
    </div>
  );
};

export default PracticeTrack;
