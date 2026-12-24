import React from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { BookOpen, CalendarDays, GraduationCap, KeyRound, Mail, MapPin, Phone, Trophy, UserRound } from 'lucide-react';
import { portalApi, toPortalError } from '../api';
import { Card, Chip, Empty, ErrorNote, Spinner, formatWhen } from '../ui';

const day = (iso?: string | null) => (iso ? new Date(iso).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' }) : null);

const Detail: React.FC<{ icon: React.ReactNode; label: string; value?: string | null }> = ({ icon, label, value }) => (
  <div className="flex items-start gap-3 py-2.5">
    <span className="mt-0.5 text-gray-400" aria-hidden="true">{icon}</span>
    <div className="min-w-0">
      <dt className="text-xs text-gray-500">{label}</dt>
      <dd className="break-words font-medium text-secondary">{value || <span className="font-normal text-gray-400">Not on record</span>}</dd>
    </div>
  </div>
);

const Stat: React.FC<{ label: string; value: React.ReactNode; note?: string }> = ({ label, value, note }) => (
  <div className="rounded-xl bg-gray-50 p-4">
    <dt className="text-xs text-gray-500">{label}</dt>
    <dd className="text-2xl font-bold text-secondary">{value}</dd>
    {note && <p className="text-xs text-gray-500">{note}</p>}
  </div>
);

const ACCESS: Record<string, { label: string; tone: 'green' | 'amber' | 'red' }> = {
  ACTIVE: { label: 'Active', tone: 'green' }, PAUSED: { label: 'Paused', tone: 'amber' }, EXPIRED: { label: 'Access ended', tone: 'red' },
};

/** The student's own page: their details as the institute holds them, their courses and their progress. */
const Profile: React.FC = () => {
  const { data: p, isLoading, error, refetch } = useQuery({ queryKey: ['portal', 'profile'], queryFn: portalApi.profile, staleTime: 30_000 });
  if (isLoading) return <Spinner />;
  if (error || !p) return <ErrorNote onRetry={() => refetch()}>{toPortalError(error).message}</ErrorNote>;

  const initials = p.name.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]?.toUpperCase()).join('') || 'S';
  const s = p.stats;

  return (
    <div className="space-y-6">
      <Card className="p-6">
        <div className="flex flex-wrap items-center gap-5">
          <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-full bg-secondary text-2xl font-bold text-white" aria-hidden="true">{initials}</div>
          <div className="min-w-0 flex-1">
            <h1 className="text-2xl font-bold text-secondary">{p.name}</h1>
            <p className="text-sm text-gray-600">
              {p.courses.length ? p.courses.map(c => c.name).join(' · ') : 'Not enrolled in a course yet'}
            </p>
            {p.memberSince && <p className="mt-1 text-xs text-gray-500">Portal member since {day(p.memberSince)}</p>}
          </div>
          <Link to="/portal/password" className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-gray-200 bg-white px-5 text-sm font-semibold text-secondary hover:border-gray-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">
            <KeyRound size={16} aria-hidden="true" /> Change password
          </Link>
        </div>
      </Card>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        <Card className="p-6">
          <h2 className="font-bold text-secondary">Your details</h2>
          <dl className="mt-2 divide-y divide-gray-100">
            <Detail icon={<UserRound size={18} />} label="Name" value={p.name} />
            <Detail icon={<Phone size={18} />} label={p.mobile ? 'Mobile number (you sign in with this)' : 'Mobile number'} value={p.mobile} />
            <Detail icon={<Mail size={18} />} label={p.email && !p.mobile ? 'Email (you sign in with this)' : 'Email'} value={p.email} />
            <Detail icon={<GraduationCap size={18} />} label="Education" value={p.education} />
            <Detail icon={<MapPin size={18} />} label="City" value={p.city} />
            <Detail icon={<Trophy size={18} />} label="Name other students see on rank lists" value={p.alias} />
          </dl>
          <p className="mt-3 rounded-xl bg-gray-50 p-3 text-xs text-gray-600">
            These are the details the institute holds for you. If something is wrong or missing, tell the office and they will correct it.
            On rank lists other students see only the nickname above, never your real name.
          </p>
        </Card>

        <div className="space-y-6">
          <Card className="p-6">
            <h2 className="font-bold text-secondary">Your progress</h2>
            <dl className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
              <Stat label="Tests taken" value={s.tests} note={s.resultsWaiting ? `${s.resultsWaiting} result${s.resultsWaiting === 1 ? '' : 's'} still to come` : undefined} />
              <Stat label="Average score" value={s.average == null ? '–' : `${s.average}%`} note={s.resultsOut ? `over ${s.resultsOut} result${s.resultsOut === 1 ? '' : 's'}` : 'after your first result'} />
              <Stat label="Best score" value={s.best == null ? '–' : `${s.best}%`} />
              <Stat label="Tests passed" value={s.resultsOut ? `${s.passed} of ${s.resultsOut}` : '–'} />
              <Stat label="Practice sets done" value={s.practice} />
              <Stat label="Bookmarked questions" value={s.bookmarks} />
            </dl>
            <p className="mt-3 text-xs text-gray-500">
              {s.lastActivity ? `Last submission ${formatWhen(s.lastActivity)}. ` : ''}Scores here count only results that have been released.
            </p>
          </Card>

          <Card className="p-6">
            <h2 className="font-bold text-secondary">Your courses</h2>
            <div className="mt-3 space-y-3">
              {p.courses.length === 0 ? <Empty title="No course yet">Your course appears here once the office enrols you.</Empty> : p.courses.map(c => (
                <div key={c.courseId} className="rounded-xl border border-gray-100 p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="flex items-center gap-2 font-semibold text-secondary"><BookOpen size={16} className="text-primary" aria-hidden="true" /> {c.name}</p>
                      <p className="mt-0.5 text-xs text-gray-500">{[c.duration, c.level].filter(Boolean).join(' · ') || 'Course'}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      {c.accessType === 'FREE' && <Chip tone="blue">Free access</Chip>}
                      <Chip tone={ACCESS[c.access]?.tone ?? 'gray'}>{ACCESS[c.access]?.label ?? c.access}</Chip>
                    </div>
                  </div>
                  <p className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-gray-700">
                    <span className="inline-flex items-center gap-1.5"><CalendarDays size={14} className="text-gray-400" aria-hidden="true" />
                      {c.batch ? `Batch ${c.batch}${c.batchTiming ? `, ${c.batchTiming}` : ''}${c.batchStarts ? `, from ${day(c.batchStarts)}` : ''}` : 'Batch not assigned yet'}</span>
                    {c.expiresOn && <span>Access until {day(c.expiresOn)}</span>}
                  </p>
                  <div className="mt-3 flex flex-wrap gap-4 text-sm font-semibold">
                    <Link to={`/portal/course/${c.courseId}`} className="text-primary underline">Tests and labs</Link>
                    <Link to={`/portal/course/${c.courseId}/rankings`} className="text-primary underline">Ranks</Link>
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
};

export default Profile;
