export interface KnowledgeRoute {
  tab: 'articles' | 'facilities';
  articleId: string | undefined;
}

export function knowledgeRoute(hash: string): KnowledgeRoute {
  const params = new URLSearchParams(hash.split('?')[1] ?? '');
  const tab = params.get('tab') === 'facilities' ? 'facilities' : 'articles';
  return { tab, articleId: tab === 'articles' ? (params.get('article') ?? undefined) : undefined };
}

export function articleHref(id: string) {
  return `#knowledge?${new URLSearchParams({ article: id })}`;
}
