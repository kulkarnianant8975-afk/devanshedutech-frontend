import React from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Code2, Database, Lock, Star, Trophy } from 'lucide-react';
import { PracticeTrackCard, portalApi, toPortalError } from '../api';
import { Card, Chip, ErrorNote, Spinner, cx } from '../ui';

const Bar: React.FC<{ value: number; max: number }> = ({ value, max }) => (
  <div className="h-2 rounded-full bg-gray-100" role="img" aria-label={`${value} of ${max} solved`}>
    <div className="h-2 rounded-full bg-emerald-500" style={{ width: `${max ? Math.min(100, (value / max) * 100) : 0}%` }} />
  </div>
);

const TrackCard: React.FC<{ t: PracticeTrackCard }> = ({ t }) => (
  <Link to={`/portal/practice/${t.id}`}
    className="group flex flex-col rounded-2xl border border-gray-100 bg-white p-5 shadow-sm transition-colors hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
    <div className="flex items-start justify-between gap-3">
      <div className="flex items-center gap-3">
        <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-secondary text-white" aria-hidden="true">
          {t.kind === 'SQL' ? <Database size={20} /> : <Code2 size={20} />}
        </span>
        <div>
          <h3 className="text-lg font-bold text-secondary">{t.title}</h3>
          <p className="text-xs text-gray-500">{t.problems} problems · {t.stages} stages</p>
        </div>
      </div>
      {t.recommended && <Chip tone="orange">For your course</Chip>}
    </div>
    <p className="mt-3 flex-1 text-sm text-gray-600">{t.about}</p>
    <div className="mt-4 space-y-1.5">
      <Bar value={t.solved} max={t.problems} />
      <p className="flex justify-between text-xs text-gray-500"><span>{t.solved} of {t.problems} solved</span><span>{t.points} of {t.maxPoints} points</span></p>
    </div>
    <p className="mt-3 flex items-center justify-between text-sm">
      <span className="text-gray-600">Stage {t.stage}: {t.stageTitle}</span>
      <span className="inline-flex items-center gap-1 font-semibold text-primary">{t.started ? 'Continue' : 'Start'} <ArrowRight size={15} aria-hidden="true" className="transition-transform group-hover:translate-x-0.5" /></span>
    </p>
  </Link>
);

/** The practice area's front page: every language track with the student's progress, and the leaderboard. */
const PracticeHome: React.FC = () => {
  const { data, isLoading, error, refetch } = useQuery({ queryKey: ['portal', 'practice'], queryFn: portalApi.practiceHome, staleTime: 10_000 });
  if (isLoading) return <Spinner />;
  if (error || !data) return <ErrorNote onRetry={() => refetch()}>{toPortalError(error).message}</ErrorNote>;
  const mine = data.tracks.filter(t => t.recommended);
  const others = data.tracks.filter(t => !t.recommended);
  const board = data.leaderboard;

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-secondary">Practice</h1>
          <p className="max-w-2xl text-sm text-gray-600">Solve problems at your own pace. Each language has stages that open one after another: solve most of a stage and the next one unlocks. Nothing here is timed, and it never affects your test marks.</p>
        </div>
        <dl className="flex gap-3">
          <div className="rounded-2xl bg-secondary px-5 py-3 text-white"><dt className="flex items-center gap-1 text-xs text-gray-300"><Star size={12} aria-hidden="true" /> Points</dt><dd className="text-2xl font-bold tabular-nums">{data.points}</dd></div>
          <div className="rounded-2xl border border-gray-100 bg-white px-5 py-3"><dt className="text-xs text-gray-500">Solved</dt><dd className="text-2xl font-bold tabular-nums text-secondary">{data.solved}</dd></div>
          {board.me && <div className="rounded-2xl border border-gray-100 bg-white px-5 py-3"><dt className="text-xs text-gray-500">Your rank</dt><dd className="text-2xl font-bold tabular-nums text-secondary">{board.me.rank}<span className="text-sm font-normal text-gray-400"> of {board.students}</span></dd></div>}
        </dl>
      </div>

      {!data.available && (
        <p className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900" role="status">Running code is switched off on this server at the moment. You can read the problems; running and submitting will work once it is back.</p>
      )}

      {mine.length > 0 && (
        <section aria-labelledby="pr-mine">
          <h2 id="pr-mine" className="mb-3 text-lg font-bold text-secondary">For your course</h2>
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">{mine.map(t => <TrackCard key={t.id} t={t} />)}</div>
        </section>
      )}

      <section aria-labelledby="pr-all">
        <h2 id="pr-all" className="mb-3 text-lg font-bold text-secondary">{mine.length > 0 ? 'More languages' : 'Choose a language'}</h2>
        <p className="-mt-2 mb-3 text-sm text-gray-500">Every track is open to you, whatever course you joined.</p>
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">{others.map(t => <TrackCard key={t.id} t={t} />)}</div>
      </section>

      <section aria-labelledby="pr-board">
        <Card className="p-5">
          <h2 id="pr-board" className="flex items-center gap-2 font-bold text-secondary"><Trophy size={18} className="text-primary" aria-hidden="true" /> Practice leaderboard</h2>
          <p className="text-xs text-gray-500">Points from every track. Other students appear under a nickname.</p>
          {board.top.length === 0 ? (
            <p className="mt-3 flex items-center gap-2 text-sm text-gray-600"><Lock size={14} aria-hidden="true" /> Nobody has scored yet. Solve one problem and you are first.</p>
          ) : (
            <table className="mt-3 w-full text-sm">
              <thead><tr className="text-left text-xs text-gray-500"><th className="w-14 py-1 font-medium">Rank</th><th className="py-1 font-medium">Student</th><th className="py-1 text-right font-medium">Solved</th><th className="py-1 text-right font-medium">Points</th></tr></thead>
              <tbody>
                {board.top.map((r, i) => (
                  <tr key={i} className={cx('border-t border-gray-100', r.me && 'bg-orange-50 font-semibold')}>
                    <td className="py-1.5 tabular-nums">{r.rank}</td><td>{r.name}</td><td className="text-right tabular-nums">{r.solved}</td><td className="text-right tabular-nums">{r.points}</td>
                  </tr>
                ))}
                {board.me && !board.top.some(r => r.me) && (
                  <tr className="border-t-2 border-gray-200 bg-orange-50 font-semibold"><td className="py-1.5 tabular-nums">{board.me.rank}</td><td>You</td><td className="text-right tabular-nums">{board.me.solved}</td><td className="text-right tabular-nums">{board.me.points}</td></tr>
                )}
              </tbody>
            </table>
          )}
        </Card>
      </section>
    </div>
  );
};

export default PracticeHome;
