import { ResponseValue, SaveItem, SaveResult, SavedAnswer } from './api';

/**
 * What the exam screen knows about each answer, and the rules for sending it.
 *
 * Kept free of React and of the network so the awkward cases can be tested as plain data:
 * a reply that never arrives, a change made while a save is in flight, and the server holding
 * something newer than this tab.
 */

export interface LocalAnswer {
  /** Counts changes. Bumped on every edit; the server refuses anything not newer than it holds. */
  revision: number;
  response: ResponseValue | null;
  flagged: boolean;
  visited: boolean;
  /** The revision the server last confirmed. Anything above it has not arrived yet. */
  confirmed: number;
}

export type Answers = Record<string, LocalAnswer>;

export const fromServer = (saved: Record<string, SavedAnswer>): Answers => {
  const out: Answers = {};
  for (const [id, a] of Object.entries(saved)) {
    out[id] = { revision: a.revision, response: a.response ?? null, flagged: a.flagged, visited: a.visited, confirmed: a.revision };
  }
  return out;
};

const blank = (): LocalAnswer => ({ revision: 0, response: null, flagged: false, visited: false, confirmed: 0 });

export const isAnswered = (r: ResponseValue | null | undefined): boolean =>
  !!r && ((r.selected?.length ?? 0) > 0 || !!r.value?.trim() || !!r.text?.trim() || (r.cells ?? []).some(c => !!c.trim()));

/** A change by the student. Always a new revision, so it can never be mistaken for an old one. */
export const change = (answers: Answers, questionId: string, patch: Partial<Pick<LocalAnswer, 'response' | 'flagged'>>): Answers => {
  const current = answers[questionId] ?? blank();
  return { ...answers, [questionId]: { ...current, ...patch, visited: true, revision: current.revision + 1 } };
};

/** Opening a question counts as seeing it, and is saved so the palette survives a refresh. */
export const visit = (answers: Answers, questionId: string): Answers => {
  const current = answers[questionId] ?? blank();
  if (current.visited) return answers;
  return { ...answers, [questionId]: { ...current, visited: true, revision: current.revision + 1 } };
};

export const pending = (answers: Answers): SaveItem[] =>
  Object.entries(answers)
    .filter(([, a]) => a.revision > a.confirmed)
    .map(([questionId, a]) => ({ questionId, revision: a.revision, response: a.response, flagged: a.flagged, visited: a.visited }));

export const hasPending = (answers: Answers): boolean => Object.values(answers).some(a => a.revision > a.confirmed);

export interface Applied { answers: Answers; replaced: string[]; }

/**
 * Folds the server's reply into local state.
 *
 * An accepted save confirms that revision; if the student has typed more since, the newer text
 * stays and stays pending. A refused save means the server holds something newer (another tab,
 * usually): its copy replaces ours, and the question is reported so the screen can say so.
 */
export const applySaved = (answers: Answers, results: SaveResult[]): Applied => {
  const next: Answers = { ...answers };
  const replaced: string[] = [];
  for (const r of results) {
    const local = next[r.questionId];
    if (!local) continue;
    if (r.accepted) {
      next[r.questionId] = { ...local, confirmed: Math.max(local.confirmed, r.revision) };
    } else {
      next[r.questionId] = { ...local, revision: r.revision, confirmed: r.revision, response: r.response ?? null, flagged: r.flagged };
      replaced.push(r.questionId);
    }
  }
  return { answers: next, replaced };
};

export type SaveState = 'saved' | 'unsaved' | 'saving' | 'offline';

export const saveState = (answers: Answers, inFlight: boolean, online: boolean): SaveState => {
  if (!hasPending(answers)) return 'saved';
  if (!online) return 'offline';
  return inFlight ? 'saving' : 'unsaved';
};

export type PaletteState = 'answered' | 'unanswered' | 'unseen';

export const paletteState = (a: LocalAnswer | undefined): PaletteState =>
  !a || !a.visited ? 'unseen' : isAnswered(a.response) ? 'answered' : 'unanswered';

export interface Counts { answered: number; unanswered: number; unseen: number; flagged: number; total: number; }

export const counts = (questionIds: string[], answers: Answers): Counts => {
  const c: Counts = { answered: 0, unanswered: 0, unseen: 0, flagged: 0, total: questionIds.length };
  for (const id of questionIds) {
    const a = answers[id];
    c[paletteState(a)] += 1;
    if (a?.flagged) c.flagged += 1;
  }
  return c;
};

/** Time left by the server's clock: the device's own clock only measures how long since we asked. */
export const remainingMs = (deadlineAt: string, serverOffsetMs: number, deviceNow = Date.now()): number =>
  new Date(deadlineAt).getTime() - (deviceNow + serverOffsetMs);

export const serverOffset = (serverNow: string, deviceNow = Date.now()): number =>
  new Date(serverNow).getTime() - deviceNow;

export const formatClock = (ms: number): string => {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(total / 3600), m = Math.floor((total % 3600) / 60), s = total % 60;
  const two = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${two(m)}:${two(s)}` : `${two(m)}:${two(s)}`;
};

/** Remembers the lease for this tab only, so a refresh carries on and a second tab does not. */
const leaseKey = (testId: string) => `portal-exam:${testId}`;

export const rememberLease = (testId: string, attemptId: string, lease: string) => {
  try { sessionStorage.setItem(leaseKey(testId), JSON.stringify({ attemptId, lease })); } catch { /* private mode */ }
};
export const recallLease = (testId: string): { attemptId: string; lease: string } | null => {
  try {
    const raw = sessionStorage.getItem(leaseKey(testId));
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
};
export const forgetLease = (testId: string) => {
  try { sessionStorage.removeItem(leaseKey(testId)); } catch { /* private mode */ }
};
