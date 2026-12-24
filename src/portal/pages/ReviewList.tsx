import React from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Bookmark, RotateCcw } from 'lucide-react';
import { portalApi, toPortalError, ReviewItem } from '../api';
import { Card, Chip, Empty, ErrorNote, Spinner, TYPE_LABEL } from '../ui';

const OUTCOME = { WRONG: { label: 'Wrong', tone: 'red' as const }, PARTIAL: { label: 'Partly right', tone: 'amber' as const }, SKIPPED: { label: 'Not answered', tone: 'gray' as const } };

const Row: React.FC<{ item: ReviewItem; mistake: boolean }> = ({ item, mistake }) => {
  const openable = mistake || item.resultsOut;
  const body = (
    <>
      <div className="min-w-0">
        <p className="font-medium text-secondary">{item.title || 'Question'}</p>
        <p className="text-xs text-gray-500">{item.test} · {TYPE_LABEL[item.type] ?? item.type}{item.topic ? ` · ${item.topic}` : ''}</p>
      </div>
      {mistake && item.outcome
        ? <Chip tone={OUTCOME[item.outcome].tone}>{OUTCOME[item.outcome].label} · {item.awarded}/{item.marks}</Chip>
        : !item.resultsOut && <Chip tone="amber">Answers after results</Chip>}
    </>
  );
  const cls = 'flex items-center justify-between gap-3 rounded-xl border border-gray-100 p-4';
  return openable
    ? <Link to={`/portal/result/${item.attemptId}`} className={`${cls} hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary`}>{body}</Link>
    : <div className={cls}>{body}</div>;
};

/** Questions to come back to: the ones a student bookmarked, and the ones that lost marks. */
const ReviewList: React.FC = () => {
  const { data, isLoading, error, refetch } = useQuery({ queryKey: ['portal', 'review'], queryFn: portalApi.reviewList, staleTime: 15_000 });
  if (isLoading) return <Spinner />;
  if (error || !data) return <ErrorNote onRetry={() => refetch()}>{toPortalError(error).message}</ErrorNote>;

  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm text-gray-500"><Link to="/portal" className="underline">Dashboard</Link></p>
        <h1 className="text-2xl font-bold text-secondary">Review list</h1>
        <p className="text-sm text-gray-500">Open a question to see your answer, the correct one and why.</p>
      </div>

      <Card className="p-5">
        <h2 className="flex items-center gap-2 font-bold text-secondary"><Bookmark size={18} className="text-sky-600" aria-hidden="true" /> Bookmarked ({data.bookmarks.length})</h2>
        <div className="mt-3 space-y-2">
          {data.bookmarks.length === 0
            ? <Empty title="No bookmarks yet">Press &ldquo;Bookmark&rdquo; on any question during a test or on a result, and it is kept here.</Empty>
            : data.bookmarks.map(b => <Row key={b.questionId} item={b} mistake={false} />)}
        </div>
      </Card>

      <Card className="p-5">
        <h2 className="flex items-center gap-2 font-bold text-secondary"><RotateCcw size={18} className="text-primary" aria-hidden="true" /> Questions that lost marks ({data.mistakes.length})</h2>
        <p className="text-xs text-gray-500">From your recent results that have been released.</p>
        <div className="mt-3 space-y-2">
          {data.mistakes.length === 0
            ? <Empty title="Nothing to revisit">When a released result has a wrong or skipped answer, it is listed here.</Empty>
            : data.mistakes.map(m => <Row key={`${m.attemptId}-${m.questionId}`} item={m} mistake />)}
        </div>
      </Card>
    </div>
  );
};

export default ReviewList;
