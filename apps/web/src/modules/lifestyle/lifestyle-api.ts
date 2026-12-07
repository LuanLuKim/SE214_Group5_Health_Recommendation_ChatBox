import { getJson, sendJson } from '../../lib/api';

/** M6 API client (UC-12, UC-13, UC-14). Shapes follow docs/API.md, section M6. */

export type Goal = 'SLEEP' | 'MAINTAIN' | 'GAIN' | 'LOSE';
export type Channel = 'EMAIL' | 'WEB_PUSH';

export interface TemplateSummary {
  id: string;
  title: string;
  goal: Goal;
  summary: string | null;
  durationDays: number | null;
  activityCount: number;
  notSuitableFor: string[];
  sourceUrl: string | null;
}

export interface TemplateCatalog {
  goal: Goal | null;
  profileMissing: boolean;
  templates: TemplateSummary[];
  message: string | null;
}

export interface PlanActivity {
  id: string;
  title: string;
  description: string | null;
}

export interface TemplatePreview {
  id: string;
  title: string;
  goal: Goal;
  summary: string | null;
  durationDays: number | null;
  activities: PlanActivity[];
  notSuitableFor: string[];
  sourceUrl: string | null;
  current: boolean;
  advice: string | null;
}

export interface DailyProgress {
  totalActivities: number;
  completedActivities: number;
  completionRate: number;
}

export interface TodayPlan {
  planId: string;
  templateId: string;
  templateTitle: string;
  startedOn: string;
  date: string;
  progress: DailyProgress;
  planStreak: number;
  activities: { id: string; title: string; completed: boolean; streak: number }[];
}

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

export interface CompletionResult {
  activityId: string;
  date: string;
  completed: boolean;
  streak: number;
  progress: DailyProgress;
}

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

export interface Reminder {
  id: string;
  content: string;
  activityId: string | null;
  localTime: string;
  daysOfWeek: number[];
  timezone: string;
  channel: Channel;
  enabled: boolean;
  disabledReason: string | null;
  nextSendAt: string | null;
  lastDelivery: { scheduledFor: string; status: string; sentAt: string | null } | null;
}

export interface ReminderList {
  reminders: Reminder[];
  availableChannels: Channel[];
}

export interface ReminderInput {
  content?: string;
  activityId?: string | null;
  localTime?: string;
  daysOfWeek?: number[];
  channel?: Channel;
  enabled?: boolean;
}

const base = '/api/v1/lifestyle';
const path = (value: string) => encodeURIComponent(value);

export const getTemplates = (goal: Goal | '', signal?: AbortSignal) =>
  getJson<TemplateCatalog>(`${base}/templates${goal ? `?goal=${goal}` : ''}`, signal);

export const getTemplate = (id: string, signal?: AbortSignal) =>
  getJson<TemplatePreview>(`${base}/templates/${path(id)}`, signal);

export const getPlan = (signal?: AbortSignal) => getJson<TodayPlan>(`${base}/plan`, signal);

export const getPlanHistory = (signal?: AbortSignal) =>
  getJson<{ plans: PastPlan[] }>(`${base}/plans/history`, signal);

export const applyPlan = (templateId: string) =>
  sendJson<AppliedPlan>('PUT', `${base}/plan`, { templateId });

export const setCompletion = (activityId: string, date: string, completed: boolean) =>
  sendJson<CompletionResult>(
    completed ? 'PUT' : 'DELETE',
    `${base}/completions/${path(activityId)}/${path(date)}`,
  );

export const getReminders = (signal?: AbortSignal) =>
  getJson<ReminderList>(`${base}/reminders`, signal);

export const createReminder = (input: ReminderInput) =>
  sendJson<Reminder>('POST', `${base}/reminders`, input);

export const updateReminder = (id: string, input: ReminderInput) =>
  sendJson<Reminder>('PATCH', `${base}/reminders/${path(id)}`, input);

export const deleteReminder = (id: string) =>
  sendJson<null>('DELETE', `${base}/reminders/${path(id)}`);
