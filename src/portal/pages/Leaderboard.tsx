import React from 'react';
import { Board } from '../api';
import { Card, Chip } from '../ui';

/** One leaderboard. Always shows the student's own row, even when they are outside the top ten. */
const Leaderboard: React.FC<{ board?: Board | null; title: string; unit?: 'marks' | 'percent' }> = ({ board, title, unit = 'percent' }) => {
  if (!board) return null;
  const outside = board.me && !board.top.some(r => r.me);
  const score = (r: { score: number; max?: number | null }) => unit === 'marks' && r.max != null ? `${r.score} / ${r.max}` : `${r.score}%`;
  return (
    <Card className="p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-bold text-secondary">{title}</h3>
        {board.released && <span className="text-xs text-gray-500">{board.participants} ranked</span>}
      </div>
      {!board.released ? (
        <p className="mt-2 text-sm text-gray-500">{board.note}</p>
      ) : (
        <>
          {board.provisional && <Chip tone="amber" className="mt-2">Provisional</Chip>}
          {board.note && <p className="mt-2 text-xs text-gray-500">{board.note}</p>}
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-sm">
              <caption className="sr-only">{title}</caption>
              <thead>
                <tr className="text-left text-xs text-gray-500">
                  <th scope="col" className="py-1.5 pr-3 font-medium">Rank</th>
                  <th scope="col" className="py-1.5 pr-3 font-medium">Student</th>
                  <th scope="col" className="py-1.5 pr-3 font-medium text-right">Score</th>
                  <th scope="col" className="py-1.5 font-medium text-right">Percentile</th>
                </tr>
              </thead>
              <tbody>
                {board.top.map((r, i) => (
                  <tr key={i} className={r.me ? 'bg-orange-50 font-semibold' : ''}>
                    <td className="py-1.5 pr-3">{r.rank}</td>
                    <td className="py-1.5 pr-3">{r.name}{r.missed ? <span className="ml-2 text-xs font-normal text-gray-500">{r.missed} missed</span> : null}{r.exempt ? <span className="ml-2 text-xs font-normal text-gray-500">{r.exempt} excused</span> : null}</td>
                    <td className="py-1.5 pr-3 text-right">{score(r)}</td>
                    <td className="py-1.5 text-right">{r.percentile}</td>
                  </tr>
                ))}
                {outside && board.me && (
                  <>
                    <tr aria-hidden="true"><td colSpan={4} className="py-1 text-center text-gray-300">…</td></tr>
                    <tr className="bg-orange-50 font-semibold">
                      <td className="py-1.5 pr-3">{board.me.rank}</td><td className="py-1.5 pr-3">You</td>
                      <td className="py-1.5 pr-3 text-right">{score(board.me)}</td><td className="py-1.5 text-right">{board.me.percentile}</td>
                    </tr>
                  </>
                )}
              </tbody>
            </table>
          </div>
          {!board.me && <p className="mt-2 text-xs text-gray-500">You are not ranked here yet.</p>}
          <p className="mt-3 text-xs text-gray-400">{board.formula} Other students are shown under an alias.</p>
        </>
      )}
    </Card>
  );
};

export default Leaderboard;
