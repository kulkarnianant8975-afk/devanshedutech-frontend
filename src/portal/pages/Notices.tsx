import React from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell } from 'lucide-react';
import { portalApi } from '../api';
import { Card, formatWhen } from '../ui';

/** What the student has been told and has not yet read. Hidden when there is nothing new. */
const Notices: React.FC = () => {
  const queryClient = useQueryClient();
  const { data } = useQuery({ queryKey: ['portal', 'notices'], queryFn: portalApi.notices, staleTime: 30_000, refetchInterval: 120_000 });
  const fresh = (data?.items ?? []).filter(n => !n.read);
  if (fresh.length === 0) return null;

  const markRead = async () => {
    try {
      await portalApi.noticesRead();
    } finally {
      queryClient.invalidateQueries({ queryKey: ['portal', 'notices'] });
    }
  };

  return (
    <Card className="p-5" >
      <section aria-label="Notices">
        <div className="flex items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 font-bold text-secondary"><Bell size={18} className="text-primary" aria-hidden="true" /> New for you ({data?.unread ?? fresh.length})</h2>
          <button type="button" onClick={markRead} className="min-h-9 rounded-lg px-1 text-sm font-semibold text-gray-600 underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">Mark all as read</button>
        </div>
        <ul className="mt-3 divide-y divide-gray-100">
          {fresh.map(n => (
            <li key={n.id} className="py-2.5 text-sm">
              {n.link
                ? <Link to={n.link} className="font-semibold text-secondary underline decoration-gray-300 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">{n.title}</Link>
                : <span className="font-semibold text-secondary">{n.title}</span>}
              {n.body && <p className="text-gray-600">{n.body}</p>}
              <p className="text-xs text-gray-400">{formatWhen(n.createdAt)}</p>
            </li>
          ))}
        </ul>
      </section>
    </Card>
  );
};

export default Notices;
