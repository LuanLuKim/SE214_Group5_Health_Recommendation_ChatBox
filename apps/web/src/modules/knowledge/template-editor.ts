import type { TemplateDraft, TemplateActivity } from '@health/contracts';
import type { TemplateDraftInput } from './authoring-api';
import {
  articleError,
  emptyArticleFields,
  sourceDateField,
  validateArticle,
} from './article-editor';

export const templateGoals: Record<TemplateDraft['goal'], string> = {
  SLEEP: 'Ngủ tốt hơn',
  MAINTAIN: 'Giữ cân',
  GAIN: 'Tăng cân',
  LOSE: 'Giảm cân',
};
export interface TemplateFields {
  title: string;
  goal: string;
  summary: string;
  durationDays: string;
  activities: TemplateActivity[];
  notSuitableFor: string;
  excludedAllergens: string;
  requiresProfile: boolean;
  applicability: string;
  advisory: string;
  sourceName: string;
  sourceUrl: string;
  sourceUpdatedAt: string;
  copyrightNotes: string;
}
export type TemplateErrors = Record<string, string>;
export function emptyTemplateFields(): TemplateFields {
  return {
    title: '',
    goal: '',
    summary: '',
    durationDays: '',
    activities: [],
    notSuitableFor: '',
    excludedAllergens: '',
    requiresProfile: false,
    applicability: '',
    advisory: '',
    sourceName: '',
    sourceUrl: '',
    sourceUpdatedAt: '',
    copyrightNotes: '',
  };
}
export function templateFields(template: TemplateDraft): TemplateFields {
  return {
    ...template,
    durationDays: template.durationDays?.toString() ?? '',
    activities: template.activities.map((activity) => ({ ...activity })),
    notSuitableFor: template.notSuitableFor.join('\n'),
    excludedAllergens: template.excludedAllergens.join('\n'),
    sourceUpdatedAt: sourceDateField(template.sourceUpdatedAt),
  };
}
export function validateTemplate(fields: TemplateFields, original?: TemplateDraft) {
  // Source/date rules are identical to article authoring; reuse that contract validation.
  const shared = validateArticle(
    { ...emptyArticleFields, ...fields, topic: '_', content: '_' },
    original,
  );
  const errors: TemplateErrors = Object.fromEntries(
    Object.entries(shared.errors).filter((entry): entry is [string, string] => !!entry[1]),
  );
  if (!Object.hasOwn(templateGoals, fields.goal))
    errors.goal = 'Vui lòng chọn một mục tiêu hợp lệ.';
  const durationDays = Number(fields.durationDays);
  if (
    !/^\d+$/.test(fields.durationDays) ||
    !Number.isInteger(durationDays) ||
    durationDays < 1 ||
    durationDays > 365
  )
    errors.durationDays = 'Nhập số ngày nguyên từ 1 đến 365.';
  for (const key of ['applicability', 'advisory'] as const) {
    if (!fields[key].trim()) errors[key] = 'Vui lòng nhập trường này.';
    else if (fields[key].trim().length > 3000) errors[key] = 'Tối đa 3000 ký tự.';
  }
  if (fields.summary.trim().length > 3000) errors.summary = 'Tối đa 3000 ký tự.';
  const lists = { notSuitableFor: [] as string[], excludedAllergens: [] as string[] };
  for (const key of ['notSuitableFor', 'excludedAllergens'] as const) {
    lists[key] = fields[key]
      .split(/\r?\n/)
      .map((value) => value.trim())
      .filter(Boolean);
    if (lists[key].length > 50 || lists[key].some((value) => value.length > 200))
      errors[key] = 'Tối đa 50 mục, mỗi mục từ 1 đến 200 ký tự; mỗi dòng một mục.';
  }
  if (!fields.activities.length || fields.activities.length > 100)
    errors.activities = 'Cần từ 1 đến 100 hoạt động.';
  const ids = new Set<string>();
  const activities = fields.activities.map((activity, index) => {
    const id = activity.id.trim(),
      title = activity.title.trim(),
      description = activity.description?.trim() ?? '';
    if (!id || id.length > 100 || ids.has(id))
      errors[`activity-${index}-id`] = 'Mã hoạt động bắt buộc, không trùng, tối đa 100 ký tự.';
    ids.add(id);
    if (!title || title.length > 300)
      errors[`activity-${index}-title`] = 'Nhập tên hoạt động từ 1 đến 300 ký tự.';
    if (description.length > 2000)
      errors[`activity-${index}-description`] = 'Mô tả tối đa 2000 ký tự.';
    return { id, title, ...(description ? { description } : {}) };
  });
  const input: TemplateDraftInput = {
    title: shared.input.title,
    goal: fields.goal as TemplateDraft['goal'],
    summary: fields.summary.trim(),
    durationDays,
    activities,
    ...lists,
    requiresProfile: fields.requiresProfile,
    applicability: fields.applicability.trim(),
    advisory: fields.advisory.trim(),
    sourceName: shared.input.sourceName,
    sourceUrl: shared.input.sourceUrl,
    sourceUpdatedAt: shared.input.sourceUpdatedAt,
    copyrightNotes: shared.input.copyrightNotes,
  };
  return { errors, input };
}
export function templateError(error: unknown) {
  const failure = articleError(error);
  return {
    ...failure,
    message: failure.message
      .replaceAll('Bài viết', 'Mẫu kế hoạch')
      .replaceAll('bài viết', 'mẫu kế hoạch'),
  };
}
