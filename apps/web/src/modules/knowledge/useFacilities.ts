import { useEffect, useReducer } from 'react';
import { getFacilities } from '../../lib/api';
import { facilityListReducer, initialFacilityListState } from './facility-list-state';

export function useFacilities() {
  const [state, dispatch] = useReducer(facilityListReducer, initialFacilityListState);
  useEffect(() => {
    const controller = new AbortController();
    const revision = state.revision;
    void getFacilities(state.filters, controller.signal)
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
