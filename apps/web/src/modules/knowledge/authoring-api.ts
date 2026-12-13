import type { ArticleDraft, TemplateDraft } from '@health/contracts';
import { getJson, sendJson } from '../../lib/api';

export type AuthoringKind = 'article' | 'template';
export const submitAuthoringArticle = (id: string, signal?: AbortSignal) =>
  sendJson<ArticleDraft>(
    'POST',
    `/api/v1/knowledge/articles/${encodeURIComponent(id)}/submit`,
    {},
    signal,
  );
export const submitAuthoringTemplate = (id: string, signal?: AbortSignal) =>
  sendJson<TemplateDraft>(
    'POST',
    `/api/v1/knowledge/templates/${encodeURIComponent(id)}/submit`,
    {},
    signal,
  );
export const deleteAuthoringContent = (kind: AuthoringKind, id: string, signal?: AbortSignal) =>
  sendJson<void>(
    'DELETE',
    `/api/v1/knowledge/${kind === 'article' ? 'articles' : 'templates'}/${encodeURIComponent(id)}`,
    undefined,
    signal,
  );

export type ArticleDraftInput = Pick<
  ArticleDraft,
  'title' | 'topic' | 'content' | 'sourceName' | 'sourceUrl' | 'sourceUpdatedAt' | 'copyrightNotes'
>;

export const getAuthoringArticle = (id: string, signal?: AbortSignal) =>
  getJson<ArticleDraft>(`/api/v1/knowledge/authoring/articles/${encodeURIComponent(id)}`, signal);

// Explicit allowlist: never send review status, verification date, actor or revision.
function articleBody(input: ArticleDraftInput): ArticleDraftInput {
  const { title, topic, content, sourceName, sourceUrl, sourceUpdatedAt, copyrightNotes } = input;
  return { title, topic, content, sourceName, sourceUrl, sourceUpdatedAt, copyrightNotes };
}
export const createAuthoringArticle = (input: ArticleDraftInput, signal?: AbortSignal) =>
  sendJson<ArticleDraft>('POST', '/api/v1/knowledge/articles', articleBody(input), signal);

export const updateAuthoringArticle = (
  id: string,
  input: ArticleDraftInput,
  signal?: AbortSignal,
) =>
  sendJson<ArticleDraft>(
    'PATCH',
    `/api/v1/knowledge/articles/${encodeURIComponent(id)}`,
    articleBody(input),
    signal,
  );

// Private UC-15 endpoints; never use the public approved-only article list here.
export const getAuthoringArticles = (signal?: AbortSignal) =>
  getJson<ArticleDraft[]>('/api/v1/knowledge/authoring/articles', signal);

export const getAuthoringTemplates = (signal?: AbortSignal) =>
  getJson<TemplateDraft[]>('/api/v1/knowledge/authoring/templates', signal);

export type TemplateDraftInput = Omit<
  TemplateDraft,
  keyof import('@health/contracts').DraftMetadata
> &
  Pick<ArticleDraftInput, 'sourceName' | 'sourceUrl' | 'sourceUpdatedAt' | 'copyrightNotes'>;

export const getAuthoringTemplate = (id: string, signal?: AbortSignal) =>
  getJson<TemplateDraft>(`/api/v1/knowledge/authoring/templates/${encodeURIComponent(id)}`, signal);

function templateBody(input: TemplateDraftInput): TemplateDraftInput {
  const {
    title,
    goal,
    summary,
    durationDays,
    requiresProfile,
    applicability,
    advisory,
    sourceName,
    sourceUrl,
    sourceUpdatedAt,
    copyrightNotes,
  } = input;
  return {
    title,
    goal,
    summary,
    durationDays,
    requiresProfile,
    applicability,
    advisory,
    sourceName,
    sourceUrl,
    sourceUpdatedAt,
    copyrightNotes,
    activities: input.activities.map(({ id, title, description }) => ({
      id,
      title,
      ...(description ? { description } : {}),
    })),
    notSuitableFor: [...input.notSuitableFor],
    excludedAllergens: [...input.excludedAllergens],
  };
}
export const createAuthoringTemplate = (input: TemplateDraftInput, signal?: AbortSignal) =>
  sendJson<TemplateDraft>('POST', '/api/v1/knowledge/templates', templateBody(input), signal);
export const updateAuthoringTemplate = (
  id: string,
  input: TemplateDraftInput,
  signal?: AbortSignal,
) =>
  sendJson<TemplateDraft>(
    'PATCH',
    `/api/v1/knowledge/templates/${encodeURIComponent(id)}`,
    templateBody(input),
    signal,
  );

export async function getAuthoringContent(signal?: AbortSignal) {
  const [articles, templates] = await Promise.all([
    getAuthoringArticles(signal),
    getAuthoringTemplates(signal),
  ]);
  return { articles: articles.data, templates: templates.data };
}
