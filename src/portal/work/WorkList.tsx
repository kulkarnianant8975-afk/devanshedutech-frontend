import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { CalendarCheck, ChevronRight, ClipboardList } from 'lucide-react';
import { WorkCounts, WorkItem, WorkState, portalApi, toPortalError } from '../api';
import { Card, Chip, Empty, ErrorNote, Spinner, cx, formatWhen, fromNow } from '../ui';

export const WORK_STATE: Record<WorkState, { label: string; tone: 'green' | 'amber' | 'red' | 'blue' | 'gray' | 'orange' }> = {
  TODO: { label: 'To do', tone: 'orange' }, OVERDUE: { label: 'Late: hand it in now', tone: 'red' }, MISSED: { label: 'Missed', tone: 'gray' },
  SUBMITTED: { label: 'Handed in, waiting for your teacher', tone: 'blue' }, CHECKED: { label: 'Checked', tone: 'green' }, REDO: { label: 'Do it again', tone: 'amber' },
};
export const marksText = (v?: number | null) => (v == null ? '' : Number.isInteger(v) ? String(v) : String(v));

const Row: React.FC<{ w: WorkItem }> = ({ w }) => {
  const s = WORK_STATE[w.state];
  return (
    <Link to={`/portal/work/${w.id}`} className="flex flex-wrap items-center gap-3 px-5 py-4 hover:bg-orange-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary">
      <span className="min-w-0 flex-1">
        <span className="block font-semibold text-secondary">{w.title}</span>
        <span className="block text-xs text-gray-500">
          {w.course} · due {formatWhen(w.dueAt)}{w.state === 'TODO' ? ` (${fromNow(w.dueAt)})` : ''}
          {w.submittedAt ? ` · handed in ${formatWhen(w.submittedAt)}${w.late ? ', late' : ''}` : ''}
        </span>
      </span>
      {w.state === 'CHECKED' && w.maxMarks > 0 && <span className="text-sm font-bold tabular-nums text-secondary">{marksText(w.marks)} / {marksText(w.maxMarks)}</span>}
      <Chip tone={s.tone}>{s.label}</Chip>
      <ChevronRight size={16} className="text-gray-400" aria-hidden="true" />
    </Link>
  );
};

const Group: React.FC<{ title: string; items: WorkItem[] }> = ({ title, items }) => items.length === 0 ? null : (
  <section aria-label={title}>
    <h3 className="mb-2 text-sm font-bold uppercase tracking-wide text-gray-500">{title} ({items.length})</h3>
    <Card className="divide-y divide-gray-100 overflow-hidden">{items.map(w => <Row key={w.id} w={w} />)}</Card>
  </section>
);

const Summary: React.FC<{ c: WorkCounts }> = ({ c }) => (
  <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
    {[['To do', c.todo, 'bg-orange-50 text-orange-800'], ['Waiting for teacher', c.waiting, 'bg-sky-50 text-sky-800'], ['Checked', c.checked, 'bg-emerald-50 text-emerald-800'], ['Missed', c.missed, 'bg-gray-100 text-gray-700']].map(([label, n, tone]) => (
      <div key={label as string} className={cx('rounded-xl p-3', tone as string)}><dt className="text-xs">{label}</dt><dd className="text-2xl font-bold tabular-nums">{n as number}</dd></div>
    ))}
  </dl>
);

/** A student's daily tests and assignments: what is to do, what is with the teacher, what has come back. */
const WorkList: React.FC = () => {
  const [tab, setTab] = useState<'DAILY' | 'ASSIGNMENT'>('DAILY');
  const { data, isLoading, error, refetch } = useQuery({ queryKey: ['portal', 'work'], queryFn: portalApi.workList, staleTime: 10_000, refetchInterval: 60_000 });
  if (isLoading) return <Spinner />;
  if (error || !data) return <ErrorNote onRetry={() => refetch()}>{toPortalError(error).message}</ErrorNote>;
  const items = data.items.filter(i => i.kind === tab);
  const counts = tab === 'DAILY' ? data.daily : data.assignment;
  const todo = items.filter(i => ['TODO', 'OVERDUE', 'REDO'].includes(i.state)).sort((a, b) => a.dueAt.localeCompare(b.dueAt));
  const tabs: { id: typeof tab; label: string; todo: number; Icon: React.ComponentType<{ size?: number; 'aria-hidden'?: boolean }> }[] = [
    { id: 'DAILY', label: 'Daily tests', todo: data.daily.todo, Icon: CalendarCheck },
    { id: 'ASSIGNMENT', label: 'Assignments', todo: data.assignment.todo, Icon: ClipboardList },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-secondary">My work</h1>
        <p className="text-sm text-gray-600">The daily test your teacher sets each day, and the assignments you are given. Hand each one in here before its due time.</p>
      </div>

      <div role="tablist" aria-label="Kind of work" className="flex gap-2 border-b border-gray-200">
        {tabs.map(t => (
          <button key={t.id} role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)}
            className={cx('-mb-px inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
              tab === t.id ? 'border-primary text-primary' : 'border-transparent text-gray-500 hover:text-secondary')}>
            <t.Icon size={16} aria-hidden /> {t.label}
            {t.todo > 0 && <span className="rounded-full bg-primary px-2 py-0.5 text-xs text-white">{t.todo}<span className="sr-only"> to do</span></span>}
          </button>
        ))}
      </div>

      <Summary c={counts} />

      {items.length === 0 ? (
        <Empty title={tab === 'DAILY' ? 'No daily tests yet' : 'No assignments yet'}>
          {tab === 'DAILY' ? 'When your teacher sets the test for the day, it appears here.' : 'When your teacher gives an assignment, it appears here.'}
        </Empty>
      ) : (
        <div className="space-y-6">
          <Group title="To do" items={todo} />
          <Group title="Handed in" items={items.filter(i => i.state === 'SUBMITTED')} />
          <Group title="Checked" items={items.filter(i => i.state === 'CHECKED')} />
          <Group title="Missed" items={items.filter(i => i.state === 'MISSED')} />
        </div>
      )}
    </div>
  );
};

export default WorkList;
