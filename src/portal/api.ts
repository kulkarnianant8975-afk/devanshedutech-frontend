import axios, { AxiosError } from 'axios';
import { backendUrl } from '../services/api';

/**
 * The student portal's API.
 *
 * Kept apart from the CRM's client on purpose: the exam screen needs to read error codes and
 * retry on its own terms, and none of that belongs in the staff app.
 */
const http = axios.create({
  baseURL: backendUrl ? `${backendUrl}/api` : '/api',
  withCredentials: true,
  timeout: 15000,
});

export const portalEnabledAtBuild = import.meta.env.VITE_PORTAL_ENABLED === 'true';

// ---------------------------------------------------------------- shapes

export interface Option { id: string; text: string; }
export interface QuestionBody {
  prompt: string; options?: Option[] | null; snippet?: string | null; snippetLanguage?: string | null;
  unit?: string | null; passage?: string | null;
}
export interface AnswerKey {
  correct?: string[] | null; value?: number | null; tolerance?: number | null; accepted?: string[] | null;
  caseSensitive?: boolean | null; explanation?: string | null; hint?: string | null; rubric?: string | null;
}
export interface ResponseValue { selected?: string[] | null; value?: string | null; text?: string | null; }

export type QuestionType =
  | 'SINGLE_CHOICE' | 'MULTIPLE_CHOICE' | 'NUMERIC' | 'SHORT_ANSWER'
  | 'OUTPUT_PREDICTION' | 'DEBUGGING' | 'CASE_STUDY' | 'MANUAL';

export interface PaperQuestion {
  id: string; version: number; type: QuestionType; title?: string | null; topic?: string | null;
  body: QuestionBody; marks: number; negative: number; partial?: string | null;
}
export interface PaperSection { id: string; title?: string | null; mandatory: boolean; questions: PaperQuestion[]; }

export interface SavedAnswer { revision: number; response?: ResponseValue | null; flagged: boolean; visited: boolean; savedAt?: string | null; }

export interface PaperView {
  attemptId: string; status: string; lease: string | null; resumed?: boolean;
  test: { id: string; title: string; kind: string; policy: 'PRACTICE' | 'STANDARD' | 'STRICT'; courseId: string; allowedTools?: string | null; strikeThreshold: number };
  sections: PaperSection[];
  answers: Record<string, SavedAnswer>;
  startedAt: string; deadlineAt: string; serverNow: string; strikes: number;
}

export interface Receipt {
  attemptId: string; testId: string; title: string; receiptId: string | null; submittedAt: string | null;
  finalizedBy: string | null; status: string; resultsReleased: boolean; releaseAt?: string | null; practice: boolean;
}

export type TestState = 'UPCOMING' | 'AVAILABLE' | 'IN_PROGRESS' | 'ATTEMPTED' | 'MISSED' | 'EXEMPT' | 'LOCKED';

export interface TestCard {
  id: string; title: string; kind: string; policy: 'PRACTICE' | 'STANDARD' | 'STRICT';
  opensAt?: string | null; closesAt?: string | null; durationSeconds: number;
  state: TestState; reason?: string | null; canStart: boolean; attemptsUsed: number; attemptsAllowed: number;
  resumeAttemptId?: string | null; lastAttemptId?: string | null; lastStatus?: string | null;
  resultsReleased: boolean; lastPercent?: number | null; course?: string; series?: string;
}

export interface TestDetails extends TestCard {
  courseId: string; seriesId: string; syllabus?: string | null; allowedTools?: string | null; integrityRules?: string | null;
  sections: { title?: string | null; questions: number; marks: number; mandatory: boolean }[];
  questions: number; totalMarks: number; negativeMarking: boolean; passPercent: number;
  rankingPolicy: 'UNRANKED' | 'FIRST' | 'BEST'; releaseAt?: string | null; strikeThreshold: number;
  autoSubmitOnStrikes: boolean; lateStartRule: string;
  attempts: { id: string; number: number; status: string; submittedAt?: string | null; receiptId?: string | null }[];
  serverNow: string;
}

export interface StudentMe { id: string; name: string; alias?: string | null; mustChangePassword: boolean; serverNow: string; }

export interface Dashboard {
  student: StudentMe;
  resume: { attemptId: string; testId: string; title: string; course: string; deadlineAt: string } | null;
  next: TestCard | null; upcoming: TestCard[]; practice: TestCard[];
  courses: { courseId: string; name: string; slug?: string | null; batch?: string | null; access: string; accessType: string; expiresOn?: string | null }[];
  series: { id: string; title: string; courseId: string; course: string; module?: string | null; topic?: string | null; total: number; done: number }[];
  recent: { attemptId: string; testId: string; title: string; practice: boolean; submittedAt?: string | null; resultsReleased: boolean; status: string; percent?: number | null; passed?: boolean | null }[];
  weakTopics: { topic: string; accuracy: number; questions: number; practiceTestId?: string | null }[];
  serverNow: string;
}

export interface CourseView {
  courseId: string; name: string; slug?: string | null; batch?: string | null; batchId?: string | null; access: string; accessType: string;
  series: { id: string; title: string; description?: string | null; module?: string | null; topic?: string | null; difficulty?: string | null; tests: TestCard[] }[];
}

export interface BoardRow { rank: number; name: string; me: boolean; score: number; max?: number | null; percentile: number; missed?: number | null; exempt?: number | null; }
export interface Board { scope: string; released: boolean; provisional: boolean; participants: number; top: BoardRow[]; me?: BoardRow | null; note?: string | null; formula: string; }

export interface ResultQuestion {
  id: string; type: QuestionType; title?: string | null; topic: string; body: QuestionBody; marks: number; negative: number;
  awarded: number | null; grading: string; outcome: 'CORRECT' | 'PARTIAL' | 'WRONG' | 'SKIPPED' | 'PENDING';
  response?: ResponseValue | null; feedback?: string | null;
  correct?: { correct?: string[] | null; value?: number | null; tolerance?: number | null; accepted?: string[] | null } | null;
  explanation?: string | null;
}
export interface ResultView extends Receipt {
  attemptNumber: number; courseId: string; seriesId: string; voided: boolean; released: boolean;
  score?: number; maxScore?: number; percent?: number; passed?: boolean | null; passPercent?: number; solutionsShown?: boolean;
  sections?: { title?: string | null; awarded: number; max: number; questions: ResultQuestion[] }[];
  topics?: { topic: string; awarded: number; max: number; accuracy: number }[];
  history?: { at: string; kind: string; oldScore?: number | null; newScore?: number | null; reason?: string | null }[];
  ranked?: boolean; rank?: Board | null; batchRank?: Board | null;
}

export interface Rankings {
  courseId: string; name: string; overall: Board; overallBatch?: Board | null;
  series: { id: string; title: string; course: Board; batch?: Board | null }[];
}

export interface SaveItem { questionId: string; revision: number; response: ResponseValue | null; flagged: boolean; visited: boolean; }
export interface SaveResult { questionId: string; accepted: boolean; revision: number; response?: ResponseValue | null; flagged: boolean; }
export interface EventResult { strikes: number; threshold: number; action: 'NONE' | 'WARN' | 'FLAGGED' | 'SUBMITTED'; message?: string | null; }

// ---------------------------------------------------------------- errors

export interface PortalError { status: number; code?: string; message: string; data?: any; offline: boolean; }

/** Turns whatever axios threw into something a screen can branch on. */
export const toPortalError = (err: unknown): PortalError => {
  const e = err as AxiosError<any>;
  if (!e?.response) {
    return { status: 0, offline: true, message: 'No connection. Your work is kept on this device and will be sent when you are back online.' };
  }
  const data = e.response.data;
  const message = typeof data === 'string' && data.trim() && !/^\s*</.test(data) ? data
    : data?.message ?? (e.response.status === 401 ? 'Please sign in again.' : 'Something went wrong. Please try again.');
  return { status: e.response.status, code: data?.code, message, data, offline: false };
};

const lease = (value: string | null | undefined) => (value ? { headers: { 'X-Attempt-Lease': value } } : {});

// ---------------------------------------------------------------- calls

export const portalApi = {
  status: () => http.get<{ enabled: boolean }>('/public/portal/status').then(r => r.data),
  login: (identifier: string, password: string) =>
    http.post<StudentMe>('/auth/student/login', { identifier, password }).then(r => r.data),
  logout: () => http.post('/auth/logout').then(() => undefined),
  me: () => http.get<StudentMe>('/portal/me').then(r => r.data),
  changePassword: (current: string, next: string) =>
    http.post<StudentMe>('/portal/password', { current, next }).then(r => r.data),

  dashboard: () => http.get<Dashboard>('/portal/dashboard').then(r => r.data),
  course: (course: string) => http.get<CourseView>(`/portal/courses/${course}`).then(r => r.data),
  rankings: (course: string) => http.get<Rankings>(`/portal/courses/${course}/rankings`).then(r => r.data),
  test: (id: string) => http.get<TestDetails>(`/portal/tests/${id}`).then(r => r.data),

  start: (testId: string, takeover = false) =>
    http.post<PaperView>(`/portal/tests/${testId}/attempts`, { takeover }).then(r => r.data),
  attempt: (attemptId: string, leaseId?: string | null) =>
    http.get<PaperView | Receipt>(`/portal/attempts/${attemptId}`, lease(leaseId)).then(r => r.data),
  save: (attemptId: string, leaseId: string, items: SaveItem[]) =>
    http.put<{ saved: SaveResult[]; serverNow: string; deadlineAt: string }>(
      `/portal/attempts/${attemptId}/answers`, { items }, lease(leaseId)).then(r => r.data),
  event: (attemptId: string, leaseId: string, type: string, durationMs?: number, detail?: string) =>
    http.post<EventResult>(`/portal/attempts/${attemptId}/events`, { type, durationMs, detail }, lease(leaseId)).then(r => r.data),
  heartbeat: (attemptId: string, leaseId: string) =>
    http.post<{ serverNow: string; deadlineAt: string; strikes: number; status: string }>(
      `/portal/attempts/${attemptId}/heartbeat`, {}, lease(leaseId)).then(r => r.data),
  submit: (attemptId: string, leaseId: string) =>
    http.post<Receipt>(`/portal/attempts/${attemptId}/submit`, {}, lease(leaseId)).then(r => r.data),
  result: (attemptId: string) => http.get<ResultView>(`/portal/attempts/${attemptId}/result`).then(r => r.data),
};

export { http as portalHttp };
