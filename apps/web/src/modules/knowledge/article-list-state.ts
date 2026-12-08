import type { ApiSuccess, ArticleSummary } from '@health/contracts';

export interface ArticleFilters {
  q: string;
  topic: string;
  limit: number;
  offset: number;
}

export interface ArticleListState {
  filters: ArticleFilters;
  revision: number;
  status: 'loading' | 'ready' | 'error';
  articles: ArticleSummary[];
  topics: string[];
  meta: ApiSuccess<ArticleSummary[]>['meta'];
  error: unknown;
}

export const initialArticleListState: ArticleListState = {
  filters: { q: '', topic: '', limit: 20, offset: 0 },
  revision: 0,
  status: 'loading',
  articles: [],
  topics: [],
  meta: undefined,
  error: undefined,
};

export type ArticleListAction =
  | { type: 'search'; q: string; topic: string }
  | { type: 'page'; direction: 'previous' | 'next' }
  | { type: 'retry' }
  | { type: 'loaded'; revision: number; response: ApiSuccess<ArticleSummary[]> }
  | { type: 'failed'; revision: number; error: unknown };

export function articlePagination(meta: ArticleListState['meta']) {
  if (
    meta?.total === undefined ||
    meta.limit === undefined ||
    meta.limit <= 0 ||
    meta.offset === undefined ||
    meta.totalPages === undefined
  ) {
    return undefined;
  }
  return {
    total: meta.total,
    totalPages: meta.totalPages,
    page: Math.floor(meta.offset / meta.limit) + 1,
    hasPrevious: meta.offset > 0,
    hasNext: meta.offset + meta.limit < meta.total,
    limit: meta.limit,
    offset: meta.offset,
  };
}

function loading(state: ArticleListState, filters = state.filters): ArticleListState {
  return {
    ...state,
    filters,
    revision: state.revision + 1,
    status: 'loading',
    articles: [],
    meta: undefined,
    error: undefined,
  };
}

export function articleListReducer(
  state: ArticleListState,
  action: ArticleListAction,
): ArticleListState {
  switch (action.type) {
    case 'search':
      return loading(state, { ...state.filters, q: action.q, topic: action.topic, offset: 0 });
    case 'retry':
      return loading(state);
    case 'page': {
      const page = articlePagination(state.meta);
      if (
        state.status !== 'ready' ||
        !page ||
        (action.direction === 'previous' ? !page.hasPrevious : !page.hasNext)
      ) {
        return state;
      }
      const offset = Math.max(
        0,
        page.offset + (action.direction === 'previous' ? -page.limit : page.limit),
      );
      return loading(state, { ...state.filters, limit: page.limit, offset });
    }
    case 'loaded':
      if (action.revision !== state.revision) return state;
      {
        // A withdrawn article can make the previously selected last page disappear.
        const page = articlePagination(action.response.meta);
        if (page && page.offset > 0 && page.offset >= page.total) {
          const offset =
            page.total > 0 ? Math.floor((page.total - 1) / page.limit) * page.limit : 0;
          return loading(state, { ...state.filters, limit: page.limit, offset });
        }
      }
      return {
        ...state,
        status: 'ready',
        articles: action.response.data,
        topics: [
          ...new Set([...state.topics, ...action.response.data.map((article) => article.topic)]),
        ]
          .filter((topic) => topic.trim().length > 0)
          .sort((a, b) => a.localeCompare(b, 'vi')),
        meta: action.response.meta,
        error: undefined,
      };
    case 'failed':
      if (action.revision !== state.revision) return state;
      return { ...state, status: 'error', articles: [], meta: undefined, error: action.error };
  }
}
