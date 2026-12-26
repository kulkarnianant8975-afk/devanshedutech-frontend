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
export interface CodeSample { input?: string | null; output?: string | null; explanation?: string | null; }
export interface CodeSpec {
  languages: string[]; starter?: Record<string, string> | null; samples?: CodeSample[] | null; constraints?: string | null;
  timeLimitMs?: number | null; memoryMb?: number | null;
}
export interface SqlTable {
  name: string; rowCount?: number | null;
  columns: { name: string; type: string; nullable?: boolean | null; primaryKey?: boolean | null }[];
  foreignKeys: { column: string; refTable: string; refColumn: string }[];
  sampleColumns: string[]; sampleRows: (string | null)[][];
}
export interface SqlSpec { mode: 'read' | 'write'; tables?: SqlTable[] | null; }
export interface DsSpec {
  datasetId: string; target?: string | null; idColumn?: string | null; task?: string | null; metric?: string | null;
  higherIsBetter?: boolean | null; guided?: boolean | null; starterCells?: string[] | null; maxGraded?: number | null;
}
export interface QuestionBody {
  prompt: string; options?: Option[] | null; snippet?: string | null; snippetLanguage?: string | null;
  unit?: string | null; passage?: string | null; code?: CodeSpec | null; sql?: SqlSpec | null; ds?: DsSpec | null;
}
export interface CodeTest { id: string; input: string; expected: string; weight: number; visible: boolean; group?: string | null; }
export interface CodeKey { tests: CodeTest[]; compare: 'EXACT' | 'TOKENS' | 'NUMERIC'; tolerance?: number | null; reference: Record<string, string>; maxSubmissions?: number | null; }
export interface SqlFixture { id: string; name: string; setup: string; }
export interface SqlKey { fixtures: SqlFixture[]; reference: string; orderMatters: boolean; checkColumnNames: boolean; numericScale?: number | null; check?: string | null; }
export interface DsKey { zeroAt?: number | null; fullAt?: number | null; rerun?: boolean | null; }
export interface AnswerKey {
  correct?: string[] | null; value?: number | null; tolerance?: number | null; accepted?: string[] | null;
  caseSensitive?: boolean | null; explanation?: string | null; hint?: string | null; rubric?: string | null;
  code?: CodeKey | null; sql?: SqlKey | null; ds?: DsKey | null;
}
export interface ResponseValue {
  selected?: string[] | null; value?: string | null; text?: string | null;
  /** For code: the language of `text`, and the other languages' drafts. */
  language?: string | null; drafts?: Record<string, string> | null;
  /** For a notebook: its cells, in order. */
  cells?: string[] | null;
}

export type QuestionType =
  | 'SINGLE_CHOICE' | 'MULTIPLE_CHOICE' | 'NUMERIC' | 'SHORT_ANSWER'
  | 'OUTPUT_PREDICTION' | 'DEBUGGING' | 'CASE_STUDY' | 'MANUAL' | 'CODING' | 'SQL' | 'DATA_SCIENCE';

export const LAB_TYPES: QuestionType[] = ['CODING', 'SQL', 'DATA_SCIENCE'];
export const isLab = (type: string) => (LAB_TYPES as string[]).includes(type);

export interface PaperQuestion {
  id: string; version: number; type: QuestionType; title?: string | null; topic?: string | null;
  body: QuestionBody; marks: number; negative: number; partial?: string | null;
}
export interface PaperSection {
  id: string; title?: string | null; timeLimitSeconds?: number | null; mandatory: boolean; questions: PaperQuestion[];
  /** A "solve any N" section: only the N best answers count. */
  countBest?: number | null;
}
/** A section with its own time limit. Its clock starts when the section is first opened. */
export interface SectionTimer { limitSeconds: number; closesAt?: string | null; locked: boolean; }
export type SectionTimers = Record<string, SectionTimer>;

export interface SavedAnswer {
  revision: number; response?: ResponseValue | null; flagged: boolean; visited: boolean; savedAt?: string | null;
  submittedAt?: string | null; submissions?: number;
}

/** One test case as a student may see it: private cases carry no input or output. */
export interface CaseReport {
  id: string; group: string; visible: boolean; outcome: 'PASSED' | 'WRONG' | 'RUNTIME_ERROR' | 'TIMEOUT' | 'MEMORY' | 'OUTPUT_LIMIT' | 'NOT_RUN';
  weight: number; input?: string | null; expected?: string | null; actual?: string | null; stderr?: string | null; timeMs?: number | null;
}
export interface LabFeedback {
  kind: 'CODE' | 'SQL' | 'DS' | 'UNAVAILABLE'; heldBack?: boolean; message?: string;
  status?: string; compileError?: string | null; language?: string; passed?: number; total?: number;
  groups?: { group: string; passed: number; total: number }[]; cases?: CaseReport[]; memoryKb?: number | null;
  fixtures?: { fixture: string; sample: boolean; outcome: string; reason?: string | null }[];
  metric?: string; score?: number | null; problems?: string[]; rows?: number;
}
export interface RunResult {
  mode: 'custom' | 'samples'; status: string; compileError?: string | null; stdout?: string | null; stderr?: string | null;
  exitCode?: number | null; timeMs?: number | null; memoryKb?: number | null; passed?: number; total?: number; cases?: CaseReport[];
}
export interface GradeResult {
  recorded: boolean; submittedAt: string; submissions: number; limit: number; rule: string; graded: boolean;
  feedback?: LabFeedback | null; awarded?: number; marks?: number; message?: string;
  /** Only in the practice area. */
  verdict?: 'ACCEPTED' | 'PARTIAL' | 'WRONG' | 'COMPILE_ERROR'; passed?: number; total?: number; solved?: boolean; firstSolve?: boolean;
  earned?: number; gained?: number; explanation?: string | null; unlockedStage?: { number: number; title: string } | null;
  next?: { key: string; title: string } | null;
}
/** How a workspace reaches the server. An exam attempt and the practice area each supply their own. */
export interface LabApi {
  runCode: (body: { language: string; source: string; stdin?: string; samples?: boolean }) => Promise<RunResult>;
  grade: (response: ResponseValue) => Promise<GradeResult>;
  runSql: (sql: string, reset?: boolean) => Promise<SqlRunResult>;
}
export interface SqlRunResult {
  ok: boolean; reset?: boolean; columns?: { name: string; type: string }[]; rows?: (string | null)[][]; rowCount?: number;
  truncated?: boolean; command?: string | null; timeMs?: number; mode?: string;
  error?: { message: string; detail?: string | null; hint?: string | null; line?: number | null; column?: number | null };
}
export interface ColumnStats {
  name: string; type: 'number' | 'text'; missing: number; unique: number; min?: number | null; max?: number | null;
  mean?: number | null; std?: number | null; median?: number | null; bins: { label: string; count: number }[];
}
export interface DatasetMeta {
  name: string; version: number; description?: string | null; task: string; target?: string | null; idColumn: string;
  dictionary?: { column: string; meaning?: string | null; unit?: string | null }[] | null;
  stats: { rows: number; columns: number; fields: ColumnStats[] }; testRows: number; metric?: string | null;
  higherIsBetter?: boolean | null; guided: boolean;
}
export interface DatasetPage { columns: string[]; rows: string[][]; total: number; matching: number; page: number; size: number; part: 'train' | 'test'; }
export interface CellOutput {
  type: 'stream' | 'text' | 'table' | 'image'; text?: string | null; stderr?: boolean | null; columns?: string[] | null;
  rows?: (string | number | boolean | null)[][] | null; shape?: number[] | null; truncated?: boolean | null; png?: string | null;
}
export interface CellResult { ok: boolean; error?: string | null; gone?: boolean; outputs: CellOutput[]; }
export interface LabStatus { available: boolean; languages: string[]; sql: boolean; ds: boolean; }

export interface PaperView {
  attemptId: string; status: string; lease: string | null; resumed?: boolean;
  test: { id: string; title: string; kind: string; policy: 'PRACTICE' | 'STANDARD' | 'STRICT'; courseId: string; allowedTools?: string | null; strikeThreshold: number; autoSubmitAt?: number; camera?: boolean };
  sections: PaperSection[];
  answers: Record<string, SavedAnswer>;
  startedAt: string; deadlineAt: string; serverNow: string; strikes: number;
  sectionTimers?: SectionTimers; clipboardAllowed?: boolean; bookmarks?: string[]; hints?: string[];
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
  sections: { title?: string | null; questions: number; marks: number; mandatory: boolean; countBest?: number | null }[];
  questions: number; totalMarks: number; negativeMarking: boolean; passPercent: number;
  rankingPolicy: 'UNRANKED' | 'FIRST' | 'BEST'; releaseAt?: string | null; strikeThreshold: number;
  autoSubmitOnStrikes: boolean; autoSubmitAt?: number; lateStartRule: string; labs?: string[];
  /** The exam is watched by the student's own camera. */
  camera?: boolean;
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
  response?: ResponseValue | null; feedback?: string | null; lab?: LabFeedback | null; reference?: Record<string, string> | null;
  correct?: { correct?: string[] | null; value?: number | null; tolerance?: number | null; accepted?: string[] | null } | null;
  explanation?: string | null;
}
export interface ResultView extends Receipt {
  attemptNumber: number; courseId: string; seriesId: string; voided: boolean; released: boolean;
  score?: number; maxScore?: number; percent?: number; passed?: boolean | null; passPercent?: number; solutionsShown?: boolean;
  sections?: { title?: string | null; awarded: number; max: number; seconds?: number | null; questions: ResultQuestion[]; countBest?: number | null }[];
  reviews?: ReviewRequest[]; bookmarks?: string[];
  topics?: { topic: string; awarded: number; max: number; accuracy: number }[];
  history?: { at: string; kind: string; oldScore?: number | null; newScore?: number | null; reason?: string | null }[];
  ranked?: boolean; rank?: Board | null; batchRank?: Board | null;
}

export interface ReviewRequest {
  id: string; questionId?: string | null; message: string; status: 'OPEN' | 'ACCEPTED' | 'DECLINED'; reply?: string | null;
  createdAt: string; handledAt?: string | null;
}
export interface PortalNotice { id: string; kind: string; title: string; body?: string | null; link?: string | null; createdAt: string; read: boolean; }
export interface ReviewItem {
  questionId: string; attemptId: string; test: string; title: string; topic?: string | null; type: QuestionType;
  awarded?: number; marks?: number; outcome?: 'WRONG' | 'PARTIAL' | 'SKIPPED'; resultsOut?: boolean; createdAt?: string;
}

export interface StudentProfile {
  name: string; email?: string | null; mobile?: string | null; alias?: string | null; memberSince?: string | null;
  education?: string | null; city?: string | null;
  courses: { courseId: string; name: string; duration?: string | null; level?: string | null; batch?: string | null; batchTiming?: string | null;
    batchStarts?: string | null; access: string; accessType: string; expiresOn?: string | null; since?: string | null }[];
  stats: { tests: number; practice: number; resultsOut: number; resultsWaiting: number; average?: number | null; best?: number | null;
    passed: number; lastActivity?: string | null; bookmarks: number };
}

export interface PracticeTrackCard {
  id: string; title: string; kind: 'CODE' | 'SQL'; about: string; problems: number; solved: number; points: number; maxPoints: number;
  stages: number; stage: number; stageTitle: string; recommended: boolean; started: boolean; next?: { key: string; title: string } | null;
}
export interface PracticeBoardRow { rank: number; name: string; me: boolean; points: number; solved: number; }
export interface PracticeHome {
  points: number; solved: number; tracks: PracticeTrackCard[]; available: boolean;
  leaderboard: { top: PracticeBoardRow[]; me?: PracticeBoardRow | null; students: number };
}
export interface PracticeProblemRow { key: string; title: string; difficulty: 'Easy' | 'Medium' | 'Hard'; points: number; status: 'NEW' | 'ATTEMPTED' | 'SOLVED'; earned: number; attempts: number; }
export interface PracticeStage {
  number: number; title: string; about: string; unlocked: boolean; solved: number; total: number; neededForNext: number; toUnlock: number;
  points: number; maxPoints: number; problems: PracticeProblemRow[];
}
export interface PracticeTrack { id: string; title: string; kind: 'CODE' | 'SQL'; about: string; stage: number; stages: PracticeStage[]; points: number; maxPoints: number; }
export interface PracticeProblem {
  track: { id: string; title: string; kind: 'CODE' | 'SQL' }; key: string; title: string; difficulty: 'Easy' | 'Medium' | 'Hard'; points: number;
  stage: number; stageTitle: string; question: PaperQuestion; status: 'NEW' | 'ATTEMPTED' | 'SOLVED'; earned: number; attempts: number;
  draft?: { language?: string | null; source: string } | null; hasHint: boolean; explanation?: string | null;
  previous?: { key: string; title: string } | null; next?: { key: string; title: string } | null;
  history: { at: string; verdict: string; passed: number; total: number; language?: string | null }[];
}

export type WorkState = 'TODO' | 'OVERDUE' | 'MISSED' | 'SUBMITTED' | 'CHECKED' | 'REDO';
export interface WorkItem {
  id: string; kind: 'DAILY' | 'ASSIGNMENT'; title: string; course: string; dueAt: string; maxMarks: number; state: WorkState; canSubmit: boolean;
  late: boolean; submittedAt?: string | null; marks?: number | null; closed: boolean;
}
export interface WorkCounts { total: number; todo: number; waiting: number; checked: number; missed: number; }
export interface WorkList { items: WorkItem[]; daily: WorkCounts; assignment: WorkCounts; serverNow: string; }
export interface WorkDetail extends WorkItem {
  instructions: string; link?: string | null; attachmentName?: string | null; attachmentSize?: number | null;
  allowText: boolean; allowLink: boolean; allowFile: boolean; acceptLate: boolean; maxFileMb: number; serverNow: string;
  submission?: {
    text?: string | null; link?: string | null; fileName?: string | null; fileSize?: number | null; submittedAt: string; late: boolean;
    status: 'SUBMITTED' | 'CHECKED' | 'REDO'; marks?: number | null; feedback?: string | null; checkedAt?: string | null; times: number;
  } | null;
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
  /** One photo from the student's own camera during a watched exam. Live video is never sent. */
  cameraPhoto: (attemptId: string, leaseId: string, kind: string, photo: Blob) => {
    const form = new FormData();
    form.append('kind', kind);
    form.append('photo', photo, 'frame.jpg');
    return http.post<EventResult>(`/portal/attempts/${attemptId}/camera`, form, { ...lease(leaseId), timeout: 30000 }).then(r => r.data);
  },
  event: (attemptId: string, leaseId: string, type: string, durationMs?: number, detail?: string) =>
    http.post<EventResult>(`/portal/attempts/${attemptId}/events`, { type, durationMs, detail }, lease(leaseId)).then(r => r.data),
  heartbeat: (attemptId: string, leaseId: string) =>
    http.post<{ serverNow: string; deadlineAt: string; strikes: number; status: string }>(
      `/portal/attempts/${attemptId}/heartbeat`, {}, lease(leaseId)).then(r => r.data),
  submit: (attemptId: string, leaseId: string) =>
    http.post<Receipt>(`/portal/attempts/${attemptId}/submit`, {}, lease(leaseId)).then(r => r.data),
  result: (attemptId: string) => http.get<ResultView>(`/portal/attempts/${attemptId}/result`).then(r => r.data),

  profile: () => http.get<StudentProfile>('/portal/profile').then(r => r.data),
  notices: () => http.get<{ unread: number; items: PortalNotice[] }>('/portal/notices').then(r => r.data),
  noticesRead: () => http.post('/portal/notices/read').then(() => undefined),
  reviewList: () => http.get<{ bookmarks: ReviewItem[]; mistakes: ReviewItem[] }>('/portal/review').then(r => r.data),
  focusSection: (attemptId: string, leaseId: string, sectionId: string) =>
    http.post<{ sectionTimers: SectionTimers; serverNow: string }>(`/portal/attempts/${attemptId}/sections/${sectionId}/focus`, {}, lease(leaseId)).then(r => r.data),
  bookmark: (attemptId: string, questionId: string, on: boolean) =>
    http.put<{ on: boolean }>(`/portal/attempts/${attemptId}/questions/${questionId}/bookmark`, { on }).then(r => r.data),
  hint: (attemptId: string, leaseId: string, questionId: string) =>
    http.post<{ questionId: string; hint?: string | null }>(`/portal/attempts/${attemptId}/questions/${questionId}/hint`, {}, lease(leaseId)).then(r => r.data),
  askReview: (attemptId: string, questionId: string | null, message: string) =>
    http.post<{ id: string; status: string }>(`/portal/attempts/${attemptId}/reviews`, { questionId, message }).then(r => r.data),

  workList: () => http.get<WorkList>('/portal/work').then(r => r.data),
  workOne: (id: string) => http.get<WorkDetail>(`/portal/work/${id}`).then(r => r.data),
  /** Sent as a form, because it may carry a file. A large file on a slow line needs time. */
  workSubmit: (id: string, body: { text?: string; link?: string; file?: File | null; keepFile?: boolean }, onProgress?: (percent: number) => void) => {
    const form = new FormData();
    if (body.text) form.append('text', body.text);
    if (body.link) form.append('link', body.link);
    if (body.file) form.append('file', body.file);
    form.append('keepFile', String(!!body.keepFile));
    return http.post<WorkDetail>(`/portal/work/${id}/submit`, form, {
      timeout: 300000, onUploadProgress: e => { if (onProgress && e.total) onProgress(Math.round((e.loaded / e.total) * 100)); },
    }).then(r => r.data);
  },
  /** Addresses of downloads. The browser fetches them itself, with the student's own session. */
  workFileUrl: (id: string) => `${http.defaults.baseURL}/portal/work/${id}/file`,
  workAttachmentUrl: (id: string) => `${http.defaults.baseURL}/portal/work/${id}/attachment`,

  practiceHome: () => http.get<PracticeHome>('/portal/practice').then(r => r.data),
  practiceTrack: (track: string) => http.get<PracticeTrack>(`/portal/practice/${track}`).then(r => r.data),
  practiceProblem: (track: string, key: string) => http.get<PracticeProblem>(`/portal/practice/${track}/${key}`).then(r => r.data),
  practiceHint: (track: string, key: string) => http.post<{ hint?: string | null }>(`/portal/practice/${track}/${key}/hint`).then(r => r.data),
  practiceRun: (track: string, key: string, body: { source: string; stdin?: string; samples?: boolean }) =>
    http.post<RunResult>(`/portal/practice/${track}/${key}/run`, body, { timeout: 90000 }).then(r => r.data),
  practiceSql: (track: string, key: string, sql: string, reset = false) =>
    http.post<SqlRunResult>(`/portal/practice/${track}/${key}/sql`, { sql, reset }, { timeout: 60000 }).then(r => r.data),
  practiceSubmit: (track: string, key: string, source: string) =>
    http.post<GradeResult>(`/portal/practice/${track}/${key}/submit`, { source }, { timeout: 180000 }).then(r => r.data),

  labStatus: () => http.get<LabStatus>('/portal/labs/status').then(r => r.data),
  runCode: (attemptId: string, leaseId: string, questionId: string, body: { language: string; source: string; stdin?: string; samples?: boolean }) =>
    http.post<RunResult>(`/portal/attempts/${attemptId}/questions/${questionId}/run`, body, { ...lease(leaseId), timeout: 90000 }).then(r => r.data),
  gradeQuestion: (attemptId: string, leaseId: string, questionId: string, response: ResponseValue) =>
    http.post<GradeResult>(`/portal/attempts/${attemptId}/questions/${questionId}/grade`, response, { ...lease(leaseId), timeout: 180000 }).then(r => r.data),
  dataset: (attemptId: string, questionId: string) =>
    http.get<DatasetMeta>(`/portal/attempts/${attemptId}/questions/${questionId}/dataset`).then(r => r.data),
  datasetRows: (attemptId: string, questionId: string, params: Record<string, unknown>) =>
    http.get<DatasetPage>(`/portal/attempts/${attemptId}/questions/${questionId}/dataset/rows`, { params }).then(r => r.data),
  dsOpen: (attemptId: string, leaseId: string, questionId: string) =>
    http.post<{ ok: boolean; error?: string | null }>(`/portal/attempts/${attemptId}/questions/${questionId}/ds/open`, {}, { ...lease(leaseId), timeout: 150000 }).then(r => r.data),
  dsExec: (attemptId: string, leaseId: string, questionId: string, code: string) =>
    http.post<CellResult>(`/portal/attempts/${attemptId}/questions/${questionId}/ds/exec`, { code }, { ...lease(leaseId), timeout: 90000 }).then(r => r.data),
  dsInterrupt: (attemptId: string, leaseId: string, questionId: string) =>
    http.post(`/portal/attempts/${attemptId}/questions/${questionId}/ds/interrupt`, {}, lease(leaseId)).then(() => undefined),
  runSql: (attemptId: string, leaseId: string, questionId: string, sql: string, reset = false) =>
    http.post<SqlRunResult>(`/portal/attempts/${attemptId}/questions/${questionId}/sql`, { sql, reset }, { ...lease(leaseId), timeout: 60000 }).then(r => r.data),
};

export { http as portalHttp };
