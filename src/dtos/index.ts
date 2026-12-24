// Course DTOs
export interface CourseRequestDTO {
  name: string;
  description: string;
  duration: string;
  price: number;
  level?: string;
  category: string;
  image?: string;
  /** The course's name in a URL, so an advertisement can link straight to its page. */
  slug?: string;
}

export interface CourseResponseDTO {
  id: string;
  name: string;
  description: string;
  duration: string;
  price: number;
  level?: string;
  category: string;
  image?: string;
}

// Lead DTOs
export interface LeadRequestDTO {
  whatsappConsent?: boolean;
  fullName: string;
  email?: string;
  mobileNumber: string;
  /** Optional because the server only insists on a name and a usable number. */
  education?: string;
  cityName?: string;
  courseInterested?: string;
  background?: string;
  notes?: string;
  /** Where the enquiry came from, so admissions can be credited to the channel that earned them. */
  source?: string;
  sourceDetail?: string;
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  referrerUrl?: string;
  referredById?: string;
}

/** @deprecated the pipeline uses {@link LeadDTO}; kept so older imports still compile. */
export interface LeadResponseDTO {
  id: string;
  fullName: string;
  email?: string;
  mobileNumber: string;
  education: string;
  cityName: string;
  courseInterested?: string;
  status: string;
  createdAt: string;
}

export type StageName =
  | 'NEW' | 'CONTACTED' | 'VISITED' | 'DEMO_BOOKED' | 'DEMO_DONE'
  | 'FEE_DISCUSSION' | 'ENROLLED' | 'LOST';

export type GradeName = 'HOT' | 'WARM' | 'COLD';

export type OutcomeName =
  | 'CONNECTED' | 'NO_ANSWER' | 'THINKING' | 'PARENTS' | 'FEE_OBJECTION'
  | 'COMPARING' | 'SILENT' | 'VISITED' | 'DEMO_BOOKED' | 'DEMO_ATTENDED'
  | 'READY_TO_ENROL' | 'NOT_INTERESTED' | 'WRONG_NUMBER';

export interface LeadDTO {
  /** A counsellor switched the WhatsApp AI off for this student. */
  aiPaused?: boolean;
  id: string;
  fullName: string;
  email?: string;
  mobileNumber: string;
  education?: string;
  cityName?: string;
  courseInterested?: string;
  status: string;
  createdAt: string;

  stage?: StageName;
  stageLabel?: string;
  grade?: GradeName;
  gradeLabel?: string;
  source?: string;
  sourceLabel?: string;
  sourceDetail?: string;
  /** Which advertisement produced this student — the half that decides next month's budget. */
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  background?: string;
  backgroundLabel?: string;

  assignedToId?: string;
  assignedToName?: string;

  nextTouchOn?: string;
  nextTouchNote?: string;
  /** Present only when the next touch has already passed. */
  daysOverdue?: number;
  blankNextTouch: boolean;

  lastTouchAt?: string;
  lastTouchNote?: string;
  firstRespondedAt?: string;
  /** Minutes from enquiry to first human reply — the playbook's five-minute metric. */
  firstResponseMinutes?: number;
  lastInboundAt?: string;
  callAttempts?: number;

  ladderStep?: number;
  ladderTotal?: number;
  ladderPausedUntil?: string;
  ladderPauseReason?: string;
  ladderCurrentTitle?: string;

  batchId?: string;
  batchName?: string;
  feePlan?: string;
  paymentStatus?: string;

  lostReason?: string;
  lostNote?: string;
  /** Set when a lead decayed to lost without ever really being worked. */
  lostUnworked?: boolean;
  updatesOnly?: boolean;
  optedOut?: boolean;
  notes?: string;
}

export interface LeadActivityDTO {
  id: string;
  type: string;
  typeLabel?: string;
  outcome?: OutcomeName;
  outcomeLabel?: string;
  direction?: 'INBOUND' | 'OUTBOUND' | 'INTERNAL';
  summary: string;
  detail?: string;
  createdByName?: string;
  createdAt: string;
}

/** One follow-up in the cross-lead activity log. */
export interface ContactLogDTO {
  id: string;
  leadId: string;
  studentName: string;
  course?: string;
  type: string;
  outcomeLabel?: string;
  note?: string;
  counsellor?: string;
  at: string;
  nextTouchOn?: string | null;
}

export interface LadderStepDTO {
  id: string;
  grade: GradeName;
  stepNo: number;
  dayOffset: number;
  title: string;
  action?: string;
  autoSend?: boolean;
  active?: boolean;
  /** True for steps this lead has already passed. Absent outside a lead's context. */
  reached?: boolean;
}

export interface LeadDetailDTO {
  lead: LeadDTO;
  activities: LeadActivityDTO[];
  ladder?: LadderStepDTO[];
  /** What this student opened of what was sent to them. */
  opens?: AssetOpenDTO[];
}

/**
 * How often a student came back to something that was sent to them.
 *
 * Repeated opens are the strongest signal available without asking — somebody reading the fee
 * sheet three times is deciding.
 */
export interface AssetOpenDTO {
  assetKey: string;
  assetName?: string;
  opens: number;
  firstOpenedAt?: string;
  lastOpenedAt?: string;
}

export interface LeadPatchDTO {
  /** The student's own details — correctable, which they were not before. */
  fullName?: string;
  mobileNumber?: string;
  email?: string;
  cityName?: string;

  grade?: GradeName;
  stage?: StageName;
  source?: string;
  background?: string;
  sourceDetail?: string;
  assignedToId?: string;
  clearOwner?: boolean;
  nextTouchOn?: string;
  nextTouchNote?: string;
  notes?: string;
  courseInterested?: string;
  batchId?: string;
  batchName?: string;
  feePlan?: string;
  paymentStatus?: string;

  lostReason?: string;
  lostNote?: string;
  reason?: string;
}

export interface OutcomeDTO {
  outcome: OutcomeName;
  note?: string;
  lostReason?: string;
}

export interface LeadQueryParams {
  stage?: StageName;
  grade?: GradeName;
  owner?: string;
  q?: string;
  unassignedOnly?: boolean;
  openOnly?: boolean;
  page?: number;
  size?: number;
}

export interface PageResponseDTO<T> {
  items: T[];
  total: number;
  page: number;
  size: number;
  totalPages: number;
}

export interface MyDayDTO {
  awaitingFirstReply: LeadDTO[];
  overdue: LeadDTO[];
  dueToday: LeadDTO[];
  blankNextTouch: LeadDTO[];
  awaitingCount: number;
  overdueCount: number;
  dueTodayCount: number;
  blankNextTouchCount: number;
}

export interface OptionDTO {
  value: string;
  label: string;
  hint?: string;
}

export interface LeadOptionsDTO {
  stages: OptionDTO[];
  grades: OptionDTO[];
  sources: OptionDTO[];
  backgrounds: OptionDTO[];
  outcomes: OptionDTO[];
  lostReasons: OptionDTO[];
}

export interface CaptureResponseDTO {
  id: string;
  fullName: string;
  duplicate: boolean;
  message: string;
}

// User DTOs
export type RoleName =
  | 'SUPER_ADMIN'
  | 'ADMIN'
  | 'MANAGER'
  | 'SALES_EXECUTIVE'
  | 'VIEWER'
  | 'INSTRUCTOR'
  | 'REVIEWER'
  | 'STUDENT'
  | 'NONE';

/**
 * Permissions are the server's answer to "what may this person do".
 * The client uses them to decide what to render; the server re-checks every request,
 * so hiding a control here is a convenience, never a security boundary.
 */
export type PermissionName =
  | 'USER_VIEW' | 'USER_MANAGE' | 'ROLE_ASSIGN' | 'ROLE_ASSIGN_ADMIN'
  | 'LEAD_VIEW_OWN' | 'LEAD_VIEW_ALL' | 'LEAD_CREATE' | 'LEAD_EDIT'
  | 'LEAD_ASSIGN' | 'LEAD_DELETE'
  | 'REPORT_VIEW' | 'REPORT_VIEW_TEAM'
  | 'CONTENT_MANAGE' | 'SETTINGS_MANAGE' | 'AUDIT_VIEW'
  | 'ASSESSMENT_VIEW' | 'ASSESSMENT_MANAGE' | 'ASSESSMENT_GRADE';

export interface UserResponseDTO {
  id: string;
  email: string;
  displayName: string;
  photoURL: string;
  role: string;
  roleLabel?: string;
  active?: boolean;
  permissions?: PermissionName[];
}

// Team management DTOs
export interface StaffUserDTO {
  id: string;
  email: string;
  displayName: string;
  photoURL?: string;
  phone?: string;
  role: RoleName;
  roleLabel: string;
  active: boolean;
  roleLockedByConfig: boolean;
  createdAt?: string;
  lastLoginAt?: string;
}

export interface RoleOptionDTO {
  value: RoleName;
  label: string;
  description: string;
  grantable: boolean;
}

export interface TeamResponseDTO {
  users: StaffUserDTO[];
  roles: RoleOptionDTO[];
}

export interface CreateUserDTO {
  email: string;
  password: string;
  displayName: string;
  phone?: string;
  role: RoleName;
}

export interface AuditEntryDTO {
  id: string;
  actorEmail?: string;
  action: string;
  targetType?: string;
  targetId?: string;
  detail?: string;
  ipAddress?: string;
  createdAt: string;
}

// Hiring DTOs
export interface HiringRequestDTO {
  title: string;
  company: string;
  location: string;
  type: string;
  description: string;
  requirements: string;
  salary?: string;
  link?: string;
}

export interface HiringResponseDTO {
  id: string;
  title: string;
  company: string;
  location: string;
  type: string;
  description: string;
  requirements: string;
  salary?: string;
  link?: string;
  createdAt: string;
}

// Mentor DTOs
export interface MentorRequestDTO {
  name: string;
  role: string;
  description: string;
  imageUrl: string;
  linkedinUrl?: string;
}

export interface MentorResponseDTO {
  id: string;
  name: string;
  role: string;
  description: string;
  imageUrl: string;
  linkedinUrl?: string;
  createdAt: string;
}

// Placed Student DTOs
export interface PlacedStudentRequestDTO {
  name: string;
  company: string;
  role: string;
  salaryPackage: string;
  testimonial: string;
  imageUrl: string;
}

export interface PlacedStudentResponseDTO {
  id: string;
  name: string;
  company: string;
  role: string;
  salaryPackage: string;
  testimonial: string;
  imageUrl: string;
  createdAt: string;
}
// Stats DTOs
export interface StatsResponse {
  totalLeads: number;
  totalCourses: number;
  totalHiring: number;
  totalMentors: number;
  totalPlacedStudents: number;
  monthlyLeads: MonthlyLead[];
}

export interface MonthlyLead {
  name: string;
  leads: number;
}


// ---------- Analytics ----------

export interface MetricDTO {
  key: string;
  label: string;
  /** Null when there is not enough data to state a figure honestly. */
  value: number | null;
  unit: string;
  target: string;
  explanation: string;
  healthy: boolean | null;
  sampleSize: number;
}

export interface FunnelStepDTO {
  stage: string;
  label: string;
  reached: number;
  percentOfTotal: number;
  dropFromPrevious: number | null;
}

export interface SourcePerformanceDTO {
  source: string;
  label: string;
  leads: number;
  enrolled: number;
  conversionRate: number | null;
}

export interface WeeklyCountDTO {
  weekStarting: string;
  leads: number;
}

export interface CounsellorScoreDTO {
  userId: string;
  name: string;
  activeLeads: number;
  enrolled: number;
  conversionRate: number | null;
  overdueTouches: number;
  blankNextTouch: number;
  lostUnworked: number;
  /** Contacts actually made in the window — the work, as distinct from the caseload. */
  followUpsDone: number;
  demosBooked: number;
}

/** A student review as the public page receives it. */
export interface PublicReviewDTO {
  id: string;
  name: string;
  course?: string | null;
  /** What the student wrote. Absent on a video-only review. */
  text?: string | null;
  imageUrl?: string | null;
  /** Absent on a written review. */
  videoUrl?: string | null;
  rating?: number | null;
}

/** A review as the office manages it, published or not. */
export interface ReviewDTO {
  id: string;
  studentName: string;
  courseName?: string | null;
  reviewText?: string | null;
  imageUrl?: string | null;
  videoUrl?: string | null;
  rating?: number | null;
  published: boolean;
  sortOrder: number;
  createdAt?: string;
}

/** New enquiries on one day, including the days nobody enquired. */
export interface DailyCountDTO {
  day: string;
  leads: number;
}

export interface PipelineMetricsDTO {
  metrics: MetricDTO[];
  funnel: FunnelStepDTO[];
  sources: SourcePerformanceDTO[];
  weekly: WeeklyCountDTO[];
  counsellors: CounsellorScoreDTO[];
  daily: DailyCountDTO[];
  totalLeads: number;
  newLeadsInWindow: number;
  demosBookedInWindow: number;
  enrolmentsInWindow: number;
  followUpsInWindow: number;
  missedFollowUps: number;
  windowDescription: string;
}

export interface BoardColumnDTO {
  stage: StageName;
  label: string;
  leads: LeadDTO[];
  /** The real number at this stage; leads may be capped. */
  total: number;
}

export interface BoardDTO {
  columns: BoardColumnDTO[];
  columnLimit: number;
}

export interface DemoDTO {
  id: string;
  leadId: string;
  studentName: string;
  course?: string;
  scheduledAt: string;
  mode: string;
  /** Null until someone marks it — unknown is not the same as did not attend. */
  attended: boolean | null;
  feedback?: string;
  awaitingMarking: boolean;
}

export interface DemoBoardDTO {
  from: string;
  to: string;
  demos: DemoDTO[];
  awaitingMarking: DemoDTO[];
  scheduled: number;
  attended: number;
  attendanceRate: number | null;
}

export interface NotificationDTO {
  id: string;
  kind: string;
  title: string;
  body?: string;
  leadId?: string;
  read: boolean;
  createdAt: string;
}

export interface NotificationListDTO {
  items: NotificationDTO[];
  unread: number;
}

export interface SendPackSummaryDTO {
  key: string;
  name: string;
  situation: string;
}

export interface PreparedAssetDTO {
  key: string;
  name: string;
  type: string;
  url: string;
  sizeLabel?: string;
  tracked: boolean;
}

export interface PreparedPackDTO {
  packKey: string;
  packName: string;
  situation?: string;
  message: string;
  assets: PreparedAssetDTO[];
  /** Minutes of WhatsApp's free-reply window left; null once it has closed. */
  replyWindowMinutesLeft: number | null;
  freeReplyOpen: boolean;
  whatsappUrl: string | null;
  note: string;
  /** True when the swipe delivers to the student directly rather than opening WhatsApp. */
  sendsAutomatically: boolean;
  channel: string;
}

export interface SendOutcomeDTO {
  sent: boolean;
  status: string;
  detail: string;
  /** Set only when the channel cannot send itself and a person has to. */
  handoffUrl: string | null;
  channel: string;
}

export interface SegmentDTO {
  segment: string;
  label: string;
  description: string;
  recipients: number;
  optedOutExcluded: number;
}

export interface SegmentsDTO {
  segments: SegmentDTO[];
  /** False until a messaging provider is connected; a broadcast cannot fan out without one. */
  canSend: boolean;
}

export interface BroadcastDTO {
  id: string;
  title: string;
  message: string;
  segment: string;
  status: string;
  recipientCount?: number;
  sentCount?: number;
  failedCount?: number;
  createdByName?: string;
  createdAt: string;
  sentAt?: string;
}

export interface BatchDTO {
  id: string;
  courseId: string;
  courseName?: string;
  name: string;
  startDate: string;
  timing?: string;
  capacity?: number;
  status: string;
  /** Whether a counsellor can still put somebody in it. */
  takingEnrolments: boolean;
  /** Ready to read out on a call. */
  description: string;
}

export interface EditablePackDTO {
  key: string;
  name: string;
  situation: string;
  coverTemplate: string;
  assetKeys: string[];
  active: boolean;
}

export interface AssetSummaryDTO {
  key: string;
  name: string;
  type: string;
  sizeLabel: string;
}

export interface ScriptsDTO {
  packs: EditablePackDTO[];
  assets: AssetSummaryDTO[];
  /** Placeholder name to a description of what it fills in. */
  placeholders: Record<string, string>;
}


/** A weekday's opening hours. Times are 'HH:mm' or 'HH:mm:ss' as the server sends them. */
export interface WorkingHoursDTO {
  day: string;
  opensAt: string;
  closesAt: string;
  closed: boolean;
}

/** A single date the institute is shut, whatever the weekly pattern says. */
export interface HolidayDTO {
  day: string;
  name: string;
}

/** Who is watching live enquiries, and when. */
export interface DutyShiftDTO {
  id: string;
  userId: string;
  day: string;
  startsAt: string;
  endsAt: string;
}


/**
 * What the assistant thinks a lead should be graded, and why.
 *
 * `applied` is always false — the grade only ever changes when a person presses a button. The
 * grade itself may be absent if the model answered with something that is not one of ours.
 */
export interface GradeSuggestionDTO {
  grade?: GradeName;
  reasoning: string;
  applied: boolean;
}


/** What channel is sending, without exposing any part of a key. */
export interface WhatsAppStatusDTO {
  channel: string;
  sendsAutomatically: boolean;
  /** Only Meta's Cloud API supports the self-test, so the buttons are drawn from this. */
  canTest: boolean;
  detail: string;
}

export interface WhatsAppTestDTO {
  sent: boolean;
  detail: string;
  nextStep: string;
}


/** Something a counsellor can attach to a message: a brochure, a video, a form link. */
export interface AssetDTO {
  coverUrl?: string | null;
  id: string;
  key: string;
  name: string;
  /** PDF | VIDEO | LINK | IMAGE */
  type: string;
  url: string;
  courseId?: string;
  sizeLabel?: string;
  /** Exact size. WhatsApp carries a video only up to 16 MB; larger ones are sent as a link. */
  sizeBytes?: number;
  /** Whether this video also plays on the public Student Reviews page. */
  showOnWebsite?: boolean;
  /** Only links this application serves can be observed being opened. */
  tracked?: boolean;
  active?: boolean;
}


/** What the WhatsApp AI knows and how it behaves, edited under Message Scripts. */
export interface AiReplySettingsDTO {
  enabled: boolean;
  answerFirstMessage: boolean;
  knowledge: string;
  instructions: string;
  handoverTopics: string;
  quietHours: number;
  maxPerDay: number;
}

export interface AiReplyViewDTO {
  settings: AiReplySettingsDTO;
  defaults: AiReplySettingsDTO;
  catalogueWarnings: string[];
  geminiConfigured: boolean;
}

export interface AiPreviewDTO {
  reply: string;
  handoff: boolean;
}

export type ChatKind = 'student' | 'counsellor' | 'ai' | 'automatic' | 'note';

export interface ChatMessageDTO {
  id: string;
  kind: ChatKind;
  text?: string | null;
  label?: string | null;
  by?: string | null;
  at: string;
  status?: string | null;
}

export interface ChatViewDTO {
  messages: ChatMessageDTO[];
  windowOpen: boolean;
  windowClosesAt?: string | null;
  aiOn: boolean;
  aiPaused: boolean;
  channel: string;
}

export interface ChatSendResultDTO {
  sent: boolean;
  detail: string;
  handoffUrl?: string | null;
  chat: ChatViewDTO;
}

/** One student's conversation in the WhatsApp inbox. */
export interface InboxConversationDTO {
  leadId: string;
  name: string;
  phone?: string | null;
  course?: string | null;
  owner?: string | null;
  lastKind: ChatKind;
  lastText?: string | null;
  lastAt: string;
  /** The student wrote last: somebody should answer. */
  waiting: boolean;
  windowOpen: boolean;
  aiPaused: boolean;
  optedOut: boolean;
  messages: number;
}

export interface InboxDTO {
  conversations: InboxConversationDTO[];
  waiting: number;
}
