import { useEffect, useState } from 'react';
import type { ApiSuccess, ArticleDetail } from '@health/contracts';
import { ApiError, getArticle } from '../../lib/api';

export type ArticleDetailState =
  | { status: 'loading' }
  | { status: 'ready'; response: ApiSuccess<ArticleDetail> }
  | { status: 'not-found' }
  | { status: 'error' };

export function useArticle(id: string) {
  const [state, setState] = useState<ArticleDetailState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setState({ status: 'loading' });
    void getArticle(id, controller.signal)
      .then((response) => {
        if (!controller.signal.aborted) setState({ status: 'ready', response });
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          setState({
            status: error instanceof ApiError && error.status === 404 ? 'not-found' : 'error',
          });
        }
      });
    return () => controller.abort();
  }, [id, attempt]);

  const retry = () => {
    setState({ status: 'loading' });
    setAttempt((value) => value + 1);
  };
  return { state, retry };
}
