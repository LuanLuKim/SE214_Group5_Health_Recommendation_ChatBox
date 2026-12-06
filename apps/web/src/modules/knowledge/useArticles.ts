import { useEffect, useReducer } from 'react';
import { getArticles } from '../../lib/api';
import { articleListReducer, initialArticleListState } from './article-list-state';

export function useArticles() {
  const [state, dispatch] = useReducer(articleListReducer, initialArticleListState);

  useEffect(() => {
    const controller = new AbortController();
    const revision = state.revision;
    void getArticles(state.filters, controller.signal)
      .then((response) => {
        if (!controller.signal.aborted) dispatch({ type: 'loaded', revision, response });
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) dispatch({ type: 'failed', revision, error });
      });
    return () => controller.abort();
  }, [state.filters, state.revision]);

  return { state, dispatch };
}
