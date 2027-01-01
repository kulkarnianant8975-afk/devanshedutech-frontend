import { AnswerKey, Board, LabFeedback, QuestionBody, QuestionType, ResponseValue, SqlFixture, SqlTable, portalHttp as http } from './api';

/** What the staff "Tests" tab talks to. Every call is re-checked on the server against the member of staff's courses. */

export interface StaffCourse { id: string; name: string; slug?: string | null; batches: { id: string; name: string; startDate?: string }[]; students: number; series: number; }
export interface RunnerStatus { available: boolean; configured: boolean; languages: string[]; sql: boolean; ds: boolean; problems: string[]; queue: { queued: number; running: number; failed: number }; }
export interface Overview { courses: StaffCourse[]; canManage: boolean; canGrade: boolean; canManageStudents: boolean; canAssignStaff?: boolean; awaitingMarking: number; runner: RunnerStatus; serverNow: string; }

export interface BankQuestion {
  id: string; courseId: string; type: QuestionType; title?: string | null; module?: string | null; topic?: string | null; tags?: string | null;
  difficulty?: string | null; status: 'DRAFT' | 'ACTIVE' | 'ARCHIVED'; version: number; defaultMarks: number;
  body: QuestionBody; key?: AnswerKey | null; updatedAt?: string; lab?: boolean; verified?: boolean; verifyNote?: string | null;
}
export type QuestionInput = Omit<BankQuestion, 'id' | 'version' | 'updatedAt' | 'lab' | 'verified' | 'verifyNote'>;

export interface ConfigItem { questionId: string; marks: number; negative: number; partial?: string | null; }
export interface ConfigSection { id: string; title: string; timeLimitSeconds?: number | null; mandatory: boolean; items: ConfigItem[]; countBest?: number | null; }
export interface TestConfig {
  syllabus?: string | null; allowedTools?: string | null; integrityRules?: string | null; passPercent: number;
  rankingPolicy: 'FIRST' | 'BEST'; shuffleQuestions: boolean; shuffleOptions: boolean; strikeThreshold: number;
  autoSubmitOnStrikes: boolean; showSolutions: boolean; floorAtZero: boolean; sections: ConfigSection[];
  /** Leaving the test this many times submits it. 0 = never. Missing on older tests, which use 5. */
  autoSubmitAfter?: number | null;
  /** Students are watched by their own camera during the exam. */
  camera?: boolean | null;
}
export interface StaffTest {
  id: string; seriesId: string; courseId: string; title: string; kind: string; policy: 'PRACTICE' | 'STANDARD' | 'STRICT';
  status: 'DRAFT' | 'PUBLISHED' | 'CLOSED'; closed: boolean; opensAt?: string | null; closesAt?: string | null;
  durationSeconds: number; maxAttempts: number; releaseAt?: string | null; resultsReleasedAt?: string | null;
  weight: number; required: boolean; freeAccess: boolean; version: number; config: TestConfig;
  attempts: number; inProgress: number; awaitingReview: number; locked: boolean; problems?: string[];
}
export type TestInput = Pick<StaffTest, 'seriesId' | 'title' | 'kind' | 'policy' | 'opensAt' | 'closesAt' | 'durationSeconds'
  | 'maxAttempts' | 'releaseAt' | 'weight' | 'required' | 'freeAccess' | 'config'>;

/** How many students have a test, and how many of them have written it. `batch` is null when the whole course has it. */
export interface TestReach { students: number; wrote: number; notYet: number; batch?: string | null; }

export interface StaffSeries {
  id: string; courseId: string; batchId?: string | null; title: string; description?: string | null; module?: string | null;
  topic?: string | null; difficulty?: string | null; status: string; tests: StaffTest[];
}

export interface AttemptRow {
  attemptId: string; userId: string; name: string; batch?: string | null; number: number; status: string; startedAt: string;
  deadlineAt: string; submittedAt?: string | null; finalizedBy?: string | null; answered: number; questions: number;
  lastSaveAt?: string | null; online: boolean; lastSeenAt?: string | null; strikes: number; flagged: boolean; extraSeconds: number;
  voided: boolean; score?: number | null; maxScore?: number | null; percent?: number | null; passed?: boolean | null; toMark: number;
  /** On a camera-watched test: ON once a photo has arrived, NONE when the student has no camera, WAITING before either. */
  camera?: 'ON' | 'NONE' | 'WAITING' | null;
  /** How many moments the camera counted (a phone, a second person, an empty seat). */
  cameraFlags?: number;
}

export interface ReviewQuestion {
  id: string; type: QuestionType; title?: string | null; topic?: string | null; body: QuestionBody; marks: number; negative: number;
  key?: AnswerKey | null; response?: ResponseValue | null; awarded?: number | null; grading?: string | null; feedback?: string | null;
  lab?: LabFeedback | null;
}
export interface AttemptReview {
  attemptId: string; testId: string; test: string; student: string; userId: string; status: string; startedAt: string; deadlineAt: string;
  submittedAt?: string | null; finalizedBy?: string | null; receiptId?: string | null; score?: number | null; maxScore?: number | null;
  percent?: number | null; passed?: boolean | null; strikes: number; flagged: boolean; voided: boolean; extraSeconds: number;
  questions: ReviewQuestion[];
  events: { type: string; category: string; at: string; merged: number; durationMs?: number | null; detail?: string | null }[];
  /** The paper's parts in this student's order. Missing on a reply from an older server. */
  parts?: { title?: string | null; countBest?: number | null; questionIds: string[] }[];
  /** Whether the test was watched by camera, and the photos kept from this attempt. */
  camera?: boolean;
  photos?: { id: string; kind: string; counted: boolean; at: string }[];
  history: { at: string; kind: string; questionId?: string | null; oldScore?: number | null; newScore?: number | null; reason?: string | null; by?: string | null }[];
}

export interface StaffStudent {
  userId: string; name: string; mobile?: string | null; email?: string | null; alias?: string | null; active: boolean;
  lastLoginAt?: string | null; mustChangePassword: boolean;
  enrolments: { courseId: string; course: string; batchId?: string | null; batch?: string | null; status: string; accessType: string; expiresOn?: string | null }[];
}
export interface Candidate { leadId: string; name?: string; mobile?: string; email?: string | null; courseId?: string | null; course?: string | null; batchId?: string | null; }

const get = <T,>(url: string, params?: Record<string, unknown>) => http.get<T>(`/portal/admin${url}`, { params }).then(r => r.data);
const post = <T,>(url: string, body?: unknown) => http.post<T>(`/portal/admin${url}`, body ?? {}).then(r => r.data);
const put = <T,>(url: string, body?: unknown) => http.put<T>(`/portal/admin${url}`, body ?? {}).then(r => r.data);

export const staffApi = {
  overview: () => get<Overview>('/overview'),

  students: (courseId?: string) => get<StaffStudent[]>('/students', courseId ? { courseId } : undefined),
  candidates: () => get<Candidate[]>('/students/candidates'),
  createStudent: (body: { leadId: string; email?: string; courseId?: string; batchId?: string; accessType?: string; expiresOn?: string | null }) =>
    post<{ userId: string; name: string; mobile: string; oneTimePassword: string }>('/students', body),
  addStudent: (body: { name: string; mobile?: string; email?: string; courseId: string; batchId?: string | null; newBatchName?: string; password?: string; mustChangePassword?: boolean }) =>
    post<AddedStudent>('/students/new', body),
  resetPassword: (userId: string) => post<{ userId: string; oneTimePassword: string }>(`/students/${userId}/password`),
  enrol: (userId: string, body: { courseId: string; batchId?: string | null; accessType?: string; status?: string; expiresOn?: string | null }) =>
    put(`/students/${userId}/enrolments`, body),

  questions: (courseId: string, q?: string, type?: string) => get<BankQuestion[]>('/questions', { courseId, q, type }),
  // Saving a lab question also runs its reference solution in the runner, which takes a few seconds.
  saveQuestion: (id: string | null, body: QuestionInput) => (id
    ? http.put<BankQuestion>(`/portal/admin/questions/${id}`, body, { timeout: 180000 }).then(r => r.data)
    : http.post<BankQuestion>('/portal/admin/questions', body, { timeout: 180000 }).then(r => r.data)),
  duplicateQuestion: (id: string) => post<BankQuestion>(`/questions/${id}/duplicate`),
  verifyQuestion: (id: string) => http.post<BankQuestion>(`/portal/admin/questions/${id}/verify`, {}, { timeout: 180000 }).then(r => r.data),
  regradeLabs: (attemptId: string) => post<{ requeued: number }>(`/attempts/${attemptId}/regrade-labs`),

  datasets: (courseId: string) => get<StaffDataset[]>('/datasets', { courseId }),
  createDataset: (body: DatasetInput) => post<StaffDataset>('/datasets', body),
  // The one-screen test maker.
  quickTables: (courseId: string) => get<TableSet[]>('/quick/sql-tables', { courseId }),
  quickCsvTables: (courseId: string, tables: { name: string; csv: string }[]) =>
    http.post<TableSet>('/portal/admin/quick/sql-tables/csv', { courseId, tables }, { timeout: 60000 }).then(r => r.data),
  quickTrySql: (courseId: string, fixtures: SqlFixture[], query: string) =>
    http.post<SqlTry>('/portal/admin/quick/try-sql', { courseId, fixtures, query }, { timeout: 60000 }).then(r => r.data),
  quickTryCode: (courseId: string, language: string, source: string, inputs: string[]) =>
    http.post<CodeTry[]>('/portal/admin/quick/try-code', { courseId, language, source, inputs }, { timeout: 120000 }).then(r => r.data),
  /** Saves the questions and the test together. Programs and queries are checked first, so it can take a minute. */
  quickTest: (body: QuickTestInput) => http.post<QuickTestMade>('/portal/admin/quick/test', body, { timeout: 300000 }).then(r => r.data),
  /** Gives a test that exists to other batches of its course, or to another course. Each batch gets its own copy. */
  giveTest: (id: string, body: { courseId: string; batchIds: string[]; opensAt?: string | null; closesAt?: string | null; publish: boolean }) =>
    http.post<TestGiven>(`/portal/admin/quick/tests/${id}/give`, body, { timeout: 120000 }).then(r => r.data),
  /** Writes the question and the test for a dataset and publishes them. Runs a model once to set the marking, so it can take half a minute. */
  datasetProject: (id: string, body: { title?: string; marks?: number; minutes?: number; batchId?: string | null }) =>
    http.post<ProjectMade>(`/portal/admin/datasets/${id}/project`, body, { timeout: 240000 }).then(r => r.data),

  series: (courseId: string) => get<StaffSeries[]>('/series', { courseId }),
  saveSeries: (id: string | null, body: Partial<StaffSeries>) => (id ? put<StaffSeries>(`/series/${id}`, body) : post<StaffSeries>('/series', body)),
  test: (id: string) => get<StaffTest>(`/tests/${id}`),
  saveTest: (id: string | null, body: TestInput) => (id ? put<StaffTest>(`/tests/${id}`, body) : post<StaffTest>('/tests', body)),
  testAction: (id: string, action: 'publish' | 'unpublish' | 'close' | 'release' | 'unrelease') => post<StaffTest>(`/tests/${id}/${action}`),
  testReach: (id: string) => get<TestReach>(`/tests/${id}/reach`),
  /** Opens a closed test again until `closesAt`; with `everyone`, those who wrote it get one more try. */
  reopenTest: (id: string, body: { closesAt: string | null; everyone: boolean }) => post<StaffTest>(`/tests/${id}/reopen`, body),
  /** Marks every program, query and notebook of a test again, for the students who have finished. */
  remarkLabs: (id: string) => post<{ students: number; answers: number }>(`/tests/${id}/remark-labs`),
  /** Where a photo from a camera-watched exam is served from, for an <img>. */
  cameraPhotoUrl: (photoId: string) => `${http.defaults.baseURL}/portal/admin/camera/${photoId}`,
  /** The whole paper with its answers, for staff. */
  answerKey: (id: string) => get<KeyedPaper>(`/tests/${id}/answer-key`),
  preview: (id: string) => get<{ test: { title: string; policy: string; durationSeconds: number }; sections: { id: string; title?: string; questions: { id: string; type: QuestionType; body: QuestionBody; marks: number; negative: number }[] }[] }>(`/tests/${id}/preview`),
  attempts: (id: string) => get<AttemptRow[]>(`/tests/${id}/attempts`),
  testBoard: (id: string, batchId?: string) => get<Board>(`/tests/${id}/leaderboard`, batchId ? { batchId } : undefined),
  seriesBoard: (id: string, batchId?: string) => get<Board>(`/series/${id}/leaderboard`, batchId ? { batchId } : undefined),
  exempt: (testId: string, userId: string, reason: string) => post(`/tests/${testId}/exemptions`, { userId, reason }),
  regrade: (testId: string, questionId: string, key: AnswerKey, reason: string) =>
    post<{ scoresChanged: number }>(`/tests/${testId}/regrade`, { questionId, key, reason }),

  attempt: (id: string) => get<AttemptReview>(`/attempts/${id}`),
  mark: (id: string, questionId: string, awarded: number, feedback: string, reason?: string) =>
    post<{ status: string; score: number; maxScore: number; percent: number }>(`/attempts/${id}/marks`, { questionId, awarded, feedback, reason }),
  extend: (id: string, seconds: number, reason: string) => post(`/attempts/${id}/extend`, { seconds, reason }),
  recover: (id: string, reason: string) => post(`/attempts/${id}/recover`, { reason }),
  voidAttempt: (id: string, reason: string) => post(`/attempts/${id}/void`, { reason }),
  marking: () => get<{ attemptId: string; testId: string; test: string; student: string; submittedAt?: string; toMark: number }[]>('/marking'),

  work: (courseId: string) => get<StaffWork[]>('/work', { courseId }),
  saveWork: (id: string | null, body: WorkInput) => (id ? put<{ id: string }>(`/work/${id}`, body) : post<{ id: string }>('/work', body)),
  attachToWork: (id: string, file: File) => { const form = new FormData(); form.append('file', file); return http.post(`/portal/admin/work/${id}/attachment`, form, { timeout: 300000 }).then(() => undefined); },
  detachFromWork: (id: string) => http.delete(`/portal/admin/work/${id}/attachment`).then(() => undefined),
  workAction: (id: string, action: 'publish' | 'close') => post(`/work/${id}/${action}`),
  deleteWork: (id: string) => http.delete(`/portal/admin/work/${id}`).then(() => undefined),
  workSubmissions: (id: string) => get<{ work: StaffWork; rows: WorkRow[] }>(`/work/${id}/submissions`),
  checkWork: (submissionId: string, body: { marks?: number | null; feedback?: string; redo?: boolean }) => post(`/work/submissions/${submissionId}/check`, body),
  workFileUrl: (submissionId: string) => `${http.defaults.baseURL}/portal/admin/work/submissions/${submissionId}/file`,
  workAttachmentUrl: (id: string) => `${http.defaults.baseURL}/portal/admin/work/${id}/attachment`,
  editStudent: (userId: string, body: { name: string; mobile?: string; email?: string }) => put<{ userId: string; name: string }>(`/students/${userId}`, body),
  attention: () => get<AttentionRow[]>('/attention'),
  practice: (courseId: string) => get<PracticeRow[]>('/practice', { courseId }),
  analytics: (testId: string) => get<TestAnalytics>(`/tests/${testId}/analytics`),
  notStarted: (testId: string) => get<{ userId: string; name: string; batch?: string | null }[]>(`/tests/${testId}/not-started`),
  /** The results file is fetched with the session, then handed to the browser to save. */
  exportResults: async (testId: string) => {
    const res = await http.get<Blob>(`/portal/admin/tests/${testId}/export.csv`, { responseType: 'blob' });
    const named = /filename="([^"]+)"/.exec(String(res.headers['content-disposition'] ?? ''));
    const url = URL.createObjectURL(res.data);
    const a = document.createElement('a');
    a.href = url;
    a.download = named?.[1] ?? 'results.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },
  unexempt: (testId: string, userId: string) => http.delete(`/portal/admin/tests/${testId}/exemptions/${userId}`).then(() => undefined),
  importQuestions: (courseId: string, csv: string, commit: boolean) =>
    http.post<ImportResult>('/portal/admin/questions/import', { courseId, csv, commit }, { timeout: 120000 }).then(r => r.data),

  reviews: (status: 'OPEN' | 'ACCEPTED' | 'DECLINED' = 'OPEN') => get<StaffReview[]>('/reviews', { status }),
  resolveReview: (id: string, accepted: boolean, reply: string) => post<{ id: string; status: string }>(`/reviews/${id}/resolve`, { accepted, reply }),

  accommodation: (userId: string) => get<Accommodation>(`/students/${userId}/accommodation`),
  setAccommodation: (userId: string, body: Omit<Accommodation, 'userId'>) => put<Accommodation>(`/students/${userId}/accommodation`, body),

  packs: (courseId: string) => get<ContentPack[]>(`/courses/${courseId}/packs`),
  // Adding a set checks every lab question in the code runner on the way, which can take a minute.
  addPack: (courseId: string, pack: string) => http.post<{ pack: string; result: string[] }>(`/portal/admin/courses/${courseId}/packs/${pack}`, {}, { timeout: 300000 }).then(r => r.data),
  hidePack: (courseId: string, pack: string) => http.delete(`/portal/admin/courses/${courseId}/packs/${pack}`).then(() => undefined),

  staff: () => get<StaffMember[]>('/staff'),
  setScope: (userId: string, courses: { courseId: string; batchId?: string | null }[]) => put(`/staff/${userId}/scope`, { courses }),
};

export interface AttentionRow {
  attemptId: string; testId: string; test: string; student: string; strikes: number; endedAutomatically: boolean; inProgress: boolean;
  at?: string | null; score?: number | null; maxScore?: number | null; status: string;
}
export interface AddedStudent {
  userId: string; name: string; existing: boolean; batchId?: string | null; signInWith?: string | null; alsoSignInWith?: string | null;
  oneTimePassword?: string | null; mustChangePassword?: boolean;
}
export interface PracticeRow { userId: string; name: string; points: number; solved: number; attempted: number; tracks: Record<string, number>; lastActive?: string | null; }
export interface WorkInput {
  courseId: string; batchId?: string | null; kind: 'DAILY' | 'ASSIGNMENT'; title: string; instructions: string; link?: string | null; dueAt: string | null;
  maxMarks: number; allowText: boolean; allowLink: boolean; allowFile: boolean; acceptLate: boolean;
}
export interface StaffWork extends WorkInput {
  id: string; batch?: string | null; attachmentName?: string | null; attachmentSize?: number | null; status: 'DRAFT' | 'PUBLISHED' | 'CLOSED';
  publishedAt?: string | null; overdue: boolean; students: number; submitted: number; toCheck: number; checked: number;
}
export interface WorkRow {
  userId: string; name: string; batch?: string | null; status: 'NOT_SUBMITTED' | 'SUBMITTED' | 'CHECKED' | 'REDO'; submissionId?: string | null;
  submittedAt?: string | null; late: boolean; text?: string | null; link?: string | null; fileName?: string | null; fileSize?: number | null;
  marks?: number | null; feedback?: string | null; checkedAt?: string | null; times: number;
}
export interface ContentPack { id: string; title: string; about: string; state: 'NONE' | 'SHOWN' | 'HIDDEN'; }
export interface TestAnalytics {
  eligible: number; started: number; submitted: number; graded: number; completion?: number | null; average?: number | null;
  median?: number | null; highest?: number | null; lowest?: number | null; passRate?: number | null;
  distribution: { label: string; count: number }[];
  questions: { id: string; title: string; type: QuestionType; topic?: string | null; average: number; fullMarks: number; skipped: number; answeredBy: number }[];
  topics: { topic: string; accuracy: number }[];
  batches: { batch: string; students: number; average: number; passRate: number }[];
}
export interface ImportRow { line: number; type: string; title: string; topic: string; problems: string[]; saved: boolean; }
export interface ImportResult { total: number; ready: number; saved: number; rows: ImportRow[]; }
export interface StaffReview {
  id: string; attemptId: string; testId: string; test: string; student: string; questionId?: string | null; question?: string | null;
  message: string; status: string; reply?: string | null; createdAt: string; handledAt?: string | null;
}
export interface Accommodation { userId: string; extraTimePercent: number; allowClipboard: boolean; note?: string | null; }
export interface StaffMember { userId: string; name: string; role: string; courses: { courseId: string; batchId?: string | null }[]; }

/** The columns the question import understands, with one worked row of each common kind. */
export const IMPORT_TEMPLATE = [
  'type,title,topic,difficulty,marks,prompt,option_a,option_b,option_c,option_d,correct,tolerance,accepted,explanation',
  'single choice,Mutable type,Lists,easy,1,Which of these is mutable?,tuple,list,str,int,b,,,A list can be changed after it is made',
  'multiple choice,Even numbers,Numbers,easy,2,Which are even?,2,3,4,5,"a,c",,,2 and 4 divide by two',
  'numeric,Half of seven,Arithmetic,easy,1,What is 7 / 2?,,,,,3.5,0.01,,',
  'short answer,Function keyword,Functions,medium,1,Which keyword defines a function?,,,,,,,def,',
  'manual,Explain a loop,Loops,medium,5,Explain in your own words what a for loop does.,,,,,,,,',
].join('\n');

export interface TableSet { id: string; name: string; about?: string | null; fixtures: SqlFixture[]; tables: SqlTable[] }
export interface SqlTry { ok: boolean; columns: string[]; rows: (string | null)[][]; rowCount?: number | null; problem?: string | null }
export interface CodeTry { input: string; ok: boolean; output: string; problem?: string | null }
export interface QuickQuestion { questionId?: string | null; create?: { type: QuestionType; title?: string | null; body: QuestionBody; key: AnswerKey } | null; marks: number }
export interface QuickTestInput {
  courseId: string; seriesId?: string | null; batchId?: string | null; title: string; mode: 'PRACTICE' | 'EXAM'; minutes: number;
  attempts?: number | null; closesAt?: string | null; publish: boolean; questions?: QuickQuestion[] | null;
  /** A longer paper in parts. With countBest a part is "solve any N". */
  sections?: { title: string; countBest?: number | null; questions: QuickQuestion[] }[] | null;
  syllabus?: string | null; shuffleQuestions?: boolean | null; shuffleOptions?: boolean | null; passPercent?: number | null;
  /** When students can start. Empty: as soon as it is given. */
  opensAt?: string | null;
  /** Several batches: each gets its own copy on the same questions. Empty: batchId, or everyone. */
  batchIds?: string[] | null;
  /** For an exam: fullscreen, and copy, cut and paste switched off. */
  strict?: boolean | null;
  /** The teacher's own instructions, shown to students before they start. */
  instructions?: string | null;
  /** For an exam: watch each student by their own camera. */
  camera?: boolean | null;
}
export interface QuickTestMade { testId: string; title: string; status: string; questions: number; marks: number; tests?: number }
/** What came of giving a test to more students: one copy for each batch, or one for the whole course (batch empty). */
export interface TestGiven {
  title: string; courseId: string; course: string; status: string; questionsCopied: number;
  given: { testId: string; batchId?: string | null; batch?: string | null; status: string }[];
}
/** A test's whole paper with its answers, as staff see it. */
export interface KeyedPaper {
  test: { id: string; title: string; policy: string; status: string; durationSeconds: number; questions: number; totalMarks: number; shuffled: boolean };
  sections: { title?: string | null; countBest?: number | null; marks: number; questions: { id: string; type: QuestionType; title?: string | null; marks: number; body: QuestionBody; key?: AnswerKey | null }[] }[];
}
export interface ProjectMade { testId: string; title: string; metric: string; guessScore: number; modelScore: number; marks: number; minutes: number }
export interface StaffDataset {
  /** The tests that hold a question built on this dataset. Empty: students do not have it yet. */
  projects?: { testId: string; title: string; status: string }[];
  id: string; courseId: string; name: string; version: number; description?: string | null; task: 'classification' | 'regression' | 'clustering';
  target?: string | null; idColumn: string; dictionary?: { column: string; meaning?: string | null; unit?: string | null }[];
  stats: { rows: number; columns: number; fields: { name: string; type: string; missing: number; unique: number }[] }; testRows: number; createdAt?: string;
}
export interface DatasetInput {
  courseId: string; name: string; description?: string; task: string; targetColumn?: string; idColumn?: string;
  dictionary?: { column: string; meaning?: string; unit?: string }[]; csv: string; testFraction?: number; seed?: number;
}

export const emptyConfig = (): TestConfig => ({
  syllabus: '', allowedTools: '', integrityRules: '', passPercent: 40, rankingPolicy: 'FIRST', shuffleQuestions: false,
  shuffleOptions: false, strikeThreshold: 3, autoSubmitOnStrikes: false, autoSubmitAfter: 5, showSolutions: true, floorAtZero: true,
  sections: [{ id: 's1', title: 'Section A', mandatory: true, items: [] }],
});

/** datetime-local works in the browser's own zone; the server keeps UTC. */
export const toLocalInput = (iso?: string | null): string => {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
export const fromLocalInput = (value: string): string | null => (value ? new Date(value).toISOString() : null);
