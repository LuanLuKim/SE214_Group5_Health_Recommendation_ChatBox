import type { ArticleDraft, TemplateDraft } from '@health/contracts';
import { getJson } from '../../lib/api';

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
