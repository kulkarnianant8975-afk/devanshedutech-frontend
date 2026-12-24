import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, ChevronLeft, ChevronRight, Lightbulb, PartyPopper } from 'lucide-react';
import { GradeResult, LabApi, LabStatus, ResponseValue, portalApi, toPortalError } from '../api';
import { Button, Card, Chip, ErrorNote, Spinner } from '../ui';
import CodeWorkspace from '../lab/CodeWorkspace';
import SqlWorkspace from '../lab/SqlWorkspace';
import { DIFFICULTY } from './PracticeTrack';

const draftKey = (track: string, key: string) => `portal-practice:${track}:${key}`;

/** One practice problem with its editor. Code is kept on this device as it is typed, and on the server whenever it is run. */
const PracticeProblem: React.FC = () => {
  const { track = '', problem = '' } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { data: p, isLoading, error, refetch } = useQuery({
    queryKey: ['portal', 'practice', track, problem], queryFn: () => portalApi.practiceProblem(track, problem), staleTime: 0, gcTime: 0,
  });
  const [response, setResponse] = useState<ResponseValue | null>(null);
  const [loadedFor, setLoadedFor] = useState('');
  const [result, setResult] = useState<GradeResult | null>(null);
  const [hint, setHint] = useState('');
  const [labStatus, setLabStatus] = useState<LabStatus | null>(null);

  useEffect(() => { portalApi.labStatus().then(setLabStatus).catch(() => setLabStatus({ available: false, languages: [], sql: false, ds: false })); }, []);

  // When a problem arrives, start from what was typed last on this device, else what the server kept, else the starting code.
  useEffect(() => {
    if (!p || loadedFor === `${track}/${problem}`) return;
    let local: ResponseValue | null = null;
    try { const raw = localStorage.getItem(draftKey(track, problem)); local = raw ? JSON.parse(raw) : null; } catch { local = null; }
    const server = p.draft?.source ? { text: p.draft.source, language: p.draft.language ?? undefined } : null;
    setResponse(local?.text ? local : server);
    setResult(null);
    setHint('');
    setLoadedFor(`${track}/${problem}`);
  }, [p, track, problem, loadedFor]);

  const change = useCallback((r: ResponseValue | null) => {
    setResponse(r);
    try {
      if (r?.text) localStorage.setItem(draftKey(track, problem), JSON.stringify({ text: r.text, language: r.language }));
      else localStorage.removeItem(draftKey(track, problem));
    } catch { /* private mode: the server copy is still kept on Run and Submit */ }
  }, [track, problem]);

  const api: LabApi = useMemo(() => ({
    runCode: body => portalApi.practiceRun(track, problem, { source: body.source, stdin: body.stdin, samples: body.samples }),
    runSql: (sql, reset) => portalApi.practiceSql(track, problem, sql, reset),
    grade: r => portalApi.practiceSubmit(track, problem, r.text ?? ''),
  }), [track, problem]);

  const graded = (g: GradeResult) => {
    setResult(g);
    queryClient.invalidateQueries({ queryKey: ['portal', 'practice'] });
  };

  const showHint = async () => {
    try { setHint((await portalApi.practiceHint(track, problem)).hint ?? 'There is no hint for this one.'); }
    catch (err) { setHint(toPortalError(err).message); }
  };

  if (isLoading) return <Spinner />;
  if (error || !p) {
    const e = toPortalError(error);
    return (
      <div className="mx-auto max-w-xl space-y-4">
        <ErrorNote onRetry={e.code === 'LOCKED' ? undefined : () => refetch()}>{e.message}</ErrorNote>
        <Link to={`/portal/practice/${track}`} className="font-semibold text-primary underline">Back to the stages</Link>
      </div>
    );
  }

  const solved = p.status === 'SOLVED' || !!result?.solved;
  const next = result?.next ?? p.next;
  const sql = p.track.kind === 'SQL';

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm text-gray-500">
            <Link to="/portal/practice" className="underline">Practice</Link> / <Link to={`/portal/practice/${p.track.id}`} className="underline">{p.track.title}</Link> / Stage {p.stage}: {p.stageTitle}
          </p>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-bold text-secondary">{p.title}</h1>
            <Chip tone={DIFFICULTY[p.difficulty]}>{p.difficulty}</Chip>
            <Chip>{p.points} points</Chip>
            {solved && <Chip tone="green"><CheckCircle2 size={12} aria-hidden="true" /> Solved</Chip>}
            {!solved && (result?.earned ?? p.earned) > 0 && <Chip tone="amber">{result?.earned ?? p.earned} of {p.points} so far</Chip>}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {p.hasHint && !hint && <Button tone="ghost" className="min-h-9 px-3" onClick={showHint}><Lightbulb size={15} aria-hidden="true" /> Hint</Button>}
          <Button tone="ghost" className="min-h-9 px-3" disabled={!p.previous} onClick={() => p.previous && navigate(`/portal/practice/${p.track.id}/${p.previous.key}`)}><ChevronLeft size={15} aria-hidden="true" /> Previous</Button>
          <Button tone={solved ? 'primary' : 'ghost'} className="min-h-9 px-3" disabled={!next} onClick={() => next && navigate(`/portal/practice/${p.track.id}/${next.key}`)}>Next <ChevronRight size={15} aria-hidden="true" /></Button>
        </div>
      </div>

      {hint && <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900" role="status"><span className="font-semibold">Hint: </span>{hint}</p>}

      {result?.solved && (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4" role="status">
          <p className="flex items-center gap-2 font-bold text-emerald-800"><PartyPopper size={18} aria-hidden="true" /> {result.firstSolve ? `Solved! +${result.gained} points` : 'Solved again. Your points are already counted.'}</p>
          {result.unlockedStage && <p className="mt-1 text-sm font-semibold text-emerald-900">Stage {result.unlockedStage.number} is now open: {result.unlockedStage.title}.</p>}
          {result.explanation && <p className="mt-1 text-sm text-emerald-900"><span className="font-semibold">How it works: </span>{result.explanation}</p>}
          <div className="mt-3 flex flex-wrap gap-2">
            {next && <Button onClick={() => navigate(`/portal/practice/${p.track.id}/${next.key}`)}>Next problem: {next.title} <ChevronRight size={15} aria-hidden="true" /></Button>}
            <Button tone="ghost" onClick={() => navigate(`/portal/practice/${p.track.id}`)}>All stages</Button>
          </div>
        </div>
      )}
      {!result?.solved && p.status === 'SOLVED' && p.explanation && (
        <p className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-900"><span className="font-semibold">How it works: </span>{p.explanation}</p>
      )}

      <Card className="p-4">
        {sql ? (
          <SqlWorkspace key={`${track}/${problem}`} q={p.question} response={response} onChange={change} attemptId={`practice-${track}`} lease=""
            practice available={labStatus ? labStatus.available && labStatus.sql : null} flushNow={() => undefined} api={api} arena onGraded={graded} />
        ) : (
          <CodeWorkspace key={`${track}/${problem}`} q={p.question} response={response} onChange={change} attemptId={`practice-${track}`} lease=""
            practice available={labStatus ? (labStatus.available ? labStatus.languages : []) : null} flushNow={() => undefined} api={api} arena onGraded={graded} />
        )}
      </Card>

      {p.history.length > 0 && (
        <details className="rounded-2xl border border-gray-100 bg-white p-4 text-sm">
          <summary className="cursor-pointer font-semibold text-secondary">Your earlier submissions ({p.history.length})</summary>
          <ul className="mt-2 space-y-1">
            {p.history.map((h, i) => (
              <li key={i} className="flex flex-wrap items-center gap-2 text-gray-700">
                <span className="tabular-nums text-gray-500">{new Date(h.at).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</span>
                <Chip tone={h.verdict === 'ACCEPTED' ? 'green' : h.verdict === 'PARTIAL' ? 'amber' : 'red'}>{h.verdict === 'ACCEPTED' ? 'Solved' : h.verdict === 'PARTIAL' ? 'Partly right' : h.verdict === 'COMPILE_ERROR' ? 'Did not compile' : 'Not yet'}</Chip>
                <span>{h.passed} of {h.total} passed</span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
};

export default PracticeProblem;
