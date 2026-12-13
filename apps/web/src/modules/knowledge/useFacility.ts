import { useEffect, useState } from 'react';
import type { ApiSuccess, FacilitySummary } from '@health/contracts';
import { ApiError, getFacility } from '../../lib/api';

export type FacilityDetailState =
  | { status: 'loading' }
  | { status: 'ready'; response: ApiSuccess<FacilitySummary> }
  | { status: 'not-found' }
  | { status: 'error' };

export function useFacility(id: string) {
  const [state, setState] = useState<FacilityDetailState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!id.trim()) {
      setState({ status: 'not-found' });
      return;
    }
    const controller = new AbortController();
    void getFacility(id, controller.signal)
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
