import { z } from 'zod';

export * from './knowledge-review.js';

export const careLevelSchema = z.enum([
  'EMERGENCY_NOW',
  'SEEK_CARE_SOON',
  'ROUTINE_CONSULT',
  'GENERAL_SELF_CARE_INFO',
  'INSUFFICIENT_INFO',
]);
export type CareLevel = z.infer<typeof careLevelSchema>;
export const roleSchema = z.enum(['USER', 'CONTENT_EXPERT', 'ADMIN']);
export type Role = z.infer<typeof roleSchema>;
export const reviewStatusSchema = z.enum([
  'DRAFT',
  'PENDING_REVIEW',
  'APPROVED',
  'RETURNED',
  'RETIRED',
]);
export type ReviewStatus = z.infer<typeof reviewStatusSchema>;
export const moduleIdSchema = z.enum([
  'safety',
  'knowledge',
  'health',
  'chat',
  'accounts',
  'lifestyle',
]);
export type ModuleId = z.infer<typeof moduleIdSchema>;
export const moduleDescriptorSchema = z.object({
  id: moduleIdSchema,
  number: z.number().int(),
  title: z.string(),
  description: z.string(),
  useCases: z.array(z.string()),
  apiPrefix: z.string(),
  status: z.literal('scaffold'),
});
export type ModuleDescriptor = z.infer<typeof moduleDescriptorSchema>;
export const moduleListSchema = z.array(moduleDescriptorSchema);

export const modules: ModuleDescriptor[] = [
  {
    id: 'safety',
    number: 1,
    title: 'Safety Gate & quy tắc cảnh báo',
    description: 'Đánh giá mức độ cần chú ý bằng quy tắc đã duyệt.',
    useCases: ['UC-07', 'UC-16'],
    apiPrefix: '/api/v1/safety',
    status: 'scaffold',
  },
  {
    id: 'knowledge',
    number: 2,
    title: 'Tra cứu & quản lý nội dung',
    description: 'Kiến thức, cơ sở y tế và quy trình rà soát nội dung.',
    useCases: ['UC-10', 'UC-11', 'UC-15', 'UC-17'],
    apiPrefix: '/api/v1/knowledge',
    status: 'scaffold',
  },
  {
    id: 'health',
    number: 3,
    title: 'Hồ sơ, chỉ số & thống kê',
    description: 'Hồ sơ cá nhân, chỉ số theo ngày và thống kê tổng hợp.',
    useCases: ['UC-04', 'UC-05', 'UC-19'],
    apiPrefix: '/api/v1/health',
    status: 'scaffold',
  },
  {
    id: 'chat',
    number: 4,
    title: 'Hội thoại với trợ lý AI',
    description: 'Hội thoại, phản hồi câu trả lời và lịch sử riêng tư.',
    useCases: ['UC-06', 'UC-08', 'UC-09'],
    apiPrefix: '/api/v1/chat',
    status: 'scaffold',
  },
  {
    id: 'accounts',
    number: 5,
    title: 'Tài khoản & phân quyền',
    description: 'Đăng ký, đồng ý điều khoản, tài khoản và quyền truy cập.',
    useCases: ['UC-01', 'UC-02', 'UC-03', 'UC-18'],
    apiPrefix: '/api/v1/accounts',
    status: 'scaffold',
  },
  {
    id: 'lifestyle',
    number: 6,
    title: 'Lộ trình sinh hoạt & nhắc nhở',
    description: 'Lộ trình từ mẫu đã duyệt, thói quen và nhắc nhở.',
    useCases: ['UC-12', 'UC-13', 'UC-14'],
    apiPrefix: '/api/v1/lifestyle',
    status: 'scaffold',
  },
];

export interface ApiSuccess<T> {
  data: T;
  meta?: {
    status: string;
    total?: number;
    limit?: number;
    offset?: number;
    totalPages?: number;
  };
}
export interface ApiFailure {
  error: { code: string; message: string; requestId: string };
}
export interface SourceReference {
  id: string;
  name: string;
  url: string;
  verifiedAt: string;
}
export interface ArticleSummary {
  id: string;
  title: string;
  topic: string;
  source: SourceReference;
  updatedAt: string;
  isSynthetic: boolean;
}

// UC-15 authoring (backend: knowledge.authoring). Server-managed fields are read-only.
export interface DraftMetadata {
  id: string;
  sourceName: string;
  sourceUrl: string;
  sourceUpdatedAt: string | null;
  copyrightNotes: string;
  verifiedAt: string | null;
  reviewStatus: ReviewStatus;
  createdBy: string | null;
  updatedBy: string | null;
  createdAt: string;
  updatedAt: string;
  revision: number;
  submittedAt: string | null;
  submittedBy: string | null;
}

export interface ArticleDraft extends DraftMetadata {
  title: string;
  topic: string;
  content: string;
}

export interface TemplateActivity {
  id: string;
  title: string;
  description?: string;
}

export interface TemplateDraft extends DraftMetadata {
  title: string;
  goal: 'SLEEP' | 'MAINTAIN' | 'GAIN' | 'LOSE';
  summary: string;
  activities: TemplateActivity[];
  durationDays: number | null;
  notSuitableFor: string[];
  excludedAllergens: string[];
  requiresProfile: boolean;
  applicability: string;
  advisory: string;
}

export interface ArticleDetail extends ArticleSummary {
  content: string;
}
export interface FacilitySummary {
  id: string;
  name: string;
  specialties: string[];
  province: string;
  address: string;
  officialUrl: string;
  source: SourceReference;
}

// UC-11 query of GET /api/v1/knowledge/facilities; specialty is a directory label.
export interface FacilitySearchParams {
  q?: string | undefined;
  province?: string | undefined;
  specialty?: string | undefined;
}

// M1 -> M4: care direction is controlled by reviewed rules, never an LLM.
export interface SafetyDecision {
  status: 'EVALUATED' | 'UNAVAILABLE';
  careLevel: CareLevel | null;
  matchedRuleIds: string[];
  missingFields: string[];
  specialtyIds: string[];
  sources: SourceReference[];
}
export interface SafetyEvaluator {
  evaluate(input: { text: string }): Promise<SafetyDecision>;
}

// UC-16 authoring input. A stored draft is inert until M2 approves a version.
const ruleTermSchema = z.string().trim().min(1).max(120);
export const ruleDraftInputSchema = z.strictObject({
  name: z.string().trim().min(1).max(200),
  conditions: z.strictObject({
    all: z.array(ruleTermSchema).min(1).max(20),
    any: z.array(ruleTermSchema).max(20),
  }),
  requiredFields: z.array(ruleTermSchema).max(20),
  careLevel: careLevelSchema,
  specialtyIds: z.array(ruleTermSchema).max(20),
  sourceName: z.string().trim().min(1).max(200),
  sourceUrl: z
    .url()
    .max(2000)
    .refine((value) => {
      try {
        const url = new URL(value);
        return (
          (url.protocol === 'https:' || url.protocol === 'http:') && !url.username && !url.password
        );
      } catch {
        return false;
      }
    }),
});
export type RuleDraftInput = z.infer<typeof ruleDraftInputSchema>;
export interface SafetyRule extends RuleDraftInput {
  id: string;
  reviewStatus: ReviewStatus;
  isSynthetic: boolean;
  createdAt: string;
  updatedAt: string;
}
// M2 -> M4: implementations must return only approved, current content.
export interface KnowledgeRetriever {
  retrieve(query: string): Promise<ArticleSummary[]>;
}
// M4 -> M2: expert review is limited to the explicitly shared pair, without identity.
export interface AnonymousFeedback {
  id: string;
  reason: 'INCORRECT' | 'IRRELEVANT_SOURCE' | 'UNCLEAR' | 'OTHER';
  note: string;
  attachment: { question: string; answer: string } | null;
  createdAt: string;
}
// M6 UC-13: dates are local calendar days (yyyy-mm-dd) in the backend's app.lifestyle.zone.
export interface DailyProgress {
  totalActivities: number;
  completedActivities: number;
  completionRate: number;
}
export interface ActivityToday {
  id: string;
  title: string;
  completed: boolean;
  streak: number;
}
export interface TodayPlan {
  planId: string;
  templateId: string;
  templateTitle: string;
  startedOn: string;
  date: string;
  progress: DailyProgress;
  planStreak: number;
  activities: ActivityToday[];
}
// Read back from the database after PUT/DELETE /lifestyle/completions/:activityId/:date.
export interface CompletionResult {
  activityId: string;
  date: string;
  completed: boolean;
  streak: number;
  progress: DailyProgress;
}
// M3 UC-04: GET/PUT /health/profile. weightKg is the latest weight in daily_metrics; PUT also records
// today's weight there. Without a profile the fields are null and bmi is null (no BMI without height and weight).
export type HealthSex = 'FEMALE' | 'MALE' | 'OTHER' | 'UNSPECIFIED';
export interface HealthProfile {
  heightCm: number | null;
  weightKg: number | null;
  weightRecordedOn: string | null;
  age: number | null;
  sex: HealthSex | null;
  foodAllergies: string[];
  bmi: number | null;
  bmiNote: string | null;
}
// PUT body: heightCm 50-250, weightKg 20-300, age 18-120, sex required; foodAllergies optional (max 20 items).
export interface HealthProfileInput {
  heightCm: number;
  weightKg: number;
  age: number;
  sex: HealthSex;
  foodAllergies?: string[];
}
// M3 UC-05: GET /health/metrics?period=week|month&to=yyyy-MM-dd, PUT/DELETE /health/metrics/:date.
// A week is the 7 days and a month the 30 days ending on `to`. points holds only days with a record.
export interface HealthMetricPoint {
  date: string;
  weightKg: number | null;
  sleepHours: number | null;
}
// PUT body: weightKg 20-300 and/or sleepHours 0-24, at least one; a metric left out keeps its stored value.
export interface HealthMetricInput {
  weightKg?: number | null;
  sleepHours?: number | null;
}
export type HealthMetricsPeriod = 'week' | 'month';
export interface HealthMetricStat {
  unit: string;
  count: number;
  average: number;
  min: number;
  max: number;
  first?: number;
  last?: number;
  change?: number;
}
export interface HealthMetricInsight {
  code: string;
  severity: 'INFO' | 'WARNING';
  symbol: string;
  message: string;
}
// insightsStatus: OK (summary and insights present), NO_DATA (empty window, no comment), UNAVAILABLE (chart only, retry).
export interface HealthMetricsView {
  period: HealthMetricsPeriod;
  from: string;
  to: string;
  points: HealthMetricPoint[];
  units: { weightKg: string; sleepHours: string };
  insightsStatus: 'OK' | 'NO_DATA' | 'UNAVAILABLE';
  summary: { weight: HealthMetricStat | null; sleep: HealthMetricStat | null } | null;
  insights: HealthMetricInsight[];
  message: string | null;
}
// M6 UC-12: only approved templates; the server checks consent, allergies and profile again on apply.
export type LifestyleGoal = 'SLEEP' | 'MAINTAIN' | 'GAIN' | 'LOSE';
export interface TemplateSummary {
  id: string;
  title: string;
  goal: LifestyleGoal;
  summary: string;
  durationDays: number | null;
  activityCount: number;
  notSuitableFor: string[];
  sourceUrl: string;
}
// GET /lifestyle/templates?goal=. profileMissing: no health profile (suggest updating it);
// message: set when the list is empty (no plan is generated instead).
export interface TemplateCatalog {
  goal: LifestyleGoal | null;
  profileMissing: boolean;
  templates: TemplateSummary[];
  message: string | null;
}
export interface PlanActivity {
  id: string;
  title: string;
  description?: string;
}
// GET /lifestyle/templates/:id. Previewing changes nothing; current: it is the active plan.
export interface TemplatePreview {
  id: string;
  title: string;
  goal: LifestyleGoal;
  summary: string;
  durationDays: number | null;
  activities: PlanActivity[];
  notSuitableFor: string[];
  sourceUrl: string;
  current: boolean;
  advice: string;
}
// PUT /lifestyle/plan {templateId}. changed: false when the template was already active.
// remindersTurnedOff: UC-14 reminders paused because they follow an activity the new plan lacks.
// restorableReminderIds: reminders paused by an earlier switch whose activity this plan has again;
// they stay off until the user turns them on (ask before PATCH {enabled: true}).
export interface AppliedPlan {
  planId: string;
  templateId: string;
  templateTitle: string;
  startedOn: string;
  changed: boolean;
  previousPlanId: string | null;
  remindersTurnedOff: number;
  restorableReminderIds: string[];
}
// GET /lifestyle/plans/history: ended plans, latest first. days counts start and end day;
// completionRate = completionCount / (days * activityCount), 2 decimals, null without activities.
export interface PastPlan {
  planId: string;
  templateId: string;
  templateTitle: string;
  startedOn: string;
  endedOn: string;
  days: number;
  activityCount: number;
  completedDays: number;
  completionCount: number;
  completionRate: number | null;
}
export interface PlanHistory {
  plans: PastPlan[];
}
// M6 UC-14: localTime is HH:mm (24 h) in timezone; daysOfWeek uses ISO 1 = Monday … 7 = Sunday.
// Instants (nextSendAt, scheduledFor, sentAt) are ISO-8601 UTC.
export type ReminderChannel = 'EMAIL' | 'WEB_PUSH';
export interface ReminderDelivery {
  scheduledFor: string;
  status: 'PENDING' | 'SENT' | 'FAILED';
  sentAt: string | null;
}
export interface Reminder {
  id: string;
  content: string;
  activityId: string | null;
  localTime: string;
  daysOfWeek: number[];
  timezone: string;
  channel: ReminderChannel;
  enabled: boolean;
  // PLAN_SWITCH: paused by a plan switch, not counted towards the reminder limit.
  disabledReason: 'PLAN_SWITCH' | null;
  nextSendAt: string | null;
  lastDelivery: ReminderDelivery | null;
}
// GET /lifestyle/reminders. availableChannels: channels the user can turn on now (offer only these).
export interface ReminderList {
  reminders: Reminder[];
  availableChannels: ReminderChannel[];
}
// POST /lifestyle/reminders (localTime and content or activityId required) and
// PATCH /lifestyle/reminders/:id (only the fields sent change; activityId null unlinks).
export interface ReminderInput {
  content?: string;
  activityId?: string | null;
  localTime?: string;
  daysOfWeek?: number[];
  timezone?: string;
  channel?: ReminderChannel;
  enabled?: boolean;
}
