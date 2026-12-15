import { useEffect, useReducer } from 'react';
import { getAuthoringContent } from './authoring-api';
import { authoringReducer, initialAuthoringState } from './authoring-state';

export function useAuthoring() {
  const [state, dispatch] = useReducer(authoringReducer, initialAuthoringState);
  useEffect(() => {
    const controller = new AbortController();
    const revision = state.revision;
    void getAuthoringContent(controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) dispatch({ type: 'loaded', revision, data });
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) dispatch({ type: 'failed', revision, error });
      });
    return () => controller.abort();
  }, [state.revision]);
  return { state, dispatch };
}
