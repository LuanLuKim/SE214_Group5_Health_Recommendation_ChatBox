import type { ArticleDraft, TemplateDraft } from '@health/contracts';
import { getJson, sendJson } from '../../lib/api';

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

export async function getAuthoringContent(signal?: AbortSignal) {
  const [articles, templates] = await Promise.all([
    getAuthoringArticles(signal),
    getAuthoringTemplates(signal),
  ]);
  return { articles: articles.data, templates: templates.data };
}
