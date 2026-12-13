export const authoringListHref = '#knowledge?tab=authoring';
export const newArticleHref = `${authoringListHref}&action=new`;
export const newTemplateHref = `${authoringListHref}&action=new-template`;
export function authoringTemplateHref(id: string, edit = false) {
  return `#knowledge?${new URLSearchParams({ tab: 'authoring', template: id, ...(edit ? { action: 'edit' } : {}) })}`;
}
export function authoringArticleHref(id: string, edit = false) {
  return `#knowledge?${new URLSearchParams({ tab: 'authoring', article: id, ...(edit ? { action: 'edit' } : {}) })}`;
}
export type AuthoringRoute =
  | { mode: 'list' | 'new' | 'new-template' }
  | { mode: 'detail' | 'edit' | 'template-detail' | 'template-edit'; id: string };
export function authoringRoute(hash: string): AuthoringRoute {
  const params = new URLSearchParams(hash.split('?')[1] ?? '');
  const templateId = params.get('template');
  if (templateId)
    return {
      mode: params.get('action') === 'edit' ? 'template-edit' : 'template-detail',
      id: templateId,
    };
  const id = params.get('article');
  if (id) return { mode: params.get('action') === 'edit' ? 'edit' : 'detail', id };
  if (params.get('action') === 'new-template') return { mode: 'new-template' };
  return { mode: params.get('action') === 'new' ? 'new' : 'list' };
}
