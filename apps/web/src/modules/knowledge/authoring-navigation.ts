export const authoringListHref = '#knowledge?tab=authoring';
export const newArticleHref = `${authoringListHref}&action=new`;
export function authoringArticleHref(id: string, edit = false) {
  return `#knowledge?${new URLSearchParams({ tab: 'authoring', article: id, ...(edit ? { action: 'edit' } : {}) })}`;
}
export type AuthoringRoute = { mode: 'list' | 'new' } | { mode: 'detail' | 'edit'; id: string };
export function authoringRoute(hash: string): AuthoringRoute {
  const params = new URLSearchParams(hash.split('?')[1] ?? '');
  const id = params.get('article');
  if (id) return { mode: params.get('action') === 'edit' ? 'edit' : 'detail', id };
  return { mode: params.get('action') === 'new' ? 'new' : 'list' };
}
