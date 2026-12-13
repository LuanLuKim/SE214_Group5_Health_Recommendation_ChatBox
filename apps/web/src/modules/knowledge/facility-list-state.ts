import type { ApiSuccess, FacilitySummary } from '@health/contracts';

export interface FacilityFilters {
  q: string;
  province: string;
  specialty: string;
}

export interface FacilityListState {
  filters: FacilityFilters;
  revision: number;
  status: 'loading' | 'ready' | 'error';
  facilities: FacilitySummary[];
  provinces: string[];
  specialties: string[];
  meta: ApiSuccess<FacilitySummary[]>['meta'];
  error: unknown;
}

export const initialFacilityListState: FacilityListState = {
  filters: { q: '', province: '', specialty: '' },
  revision: 0,
  status: 'loading',
  facilities: [],
  provinces: [],
  specialties: [],
  meta: undefined,
  error: undefined,
};

export type FacilityListAction =
  | { type: 'search'; filters: FacilityFilters }
  | { type: 'retry' }
  | { type: 'loaded'; revision: number; response: ApiSuccess<FacilitySummary[]> }
  | { type: 'failed'; revision: number; error: unknown };

function choices(previous: string[], incoming: string[]) {
  return [...new Set([...previous, ...incoming])]
    .filter((value) => value.trim().length > 0)
    .sort((a, b) => a.localeCompare(b, 'vi'));
}

export function facilityListReducer(
  state: FacilityListState,
  action: FacilityListAction,
): FacilityListState {
  switch (action.type) {
    case 'search':
    case 'retry':
      return {
        ...state,
        filters: action.type === 'search' ? action.filters : state.filters,
        revision: state.revision + 1,
        status: 'loading',
        facilities: [],
        meta: undefined,
        error: undefined,
      };
    case 'loaded':
      if (action.revision !== state.revision) return state;
      return {
        ...state,
        status: 'ready',
        facilities: action.response.data,
        provinces: choices(
          state.provinces,
          action.response.data.map((item) => item.province),
        ),
        specialties: choices(
          state.specialties,
          action.response.data.flatMap((item) => item.specialties),
        ),
        meta: action.response.meta,
        error: undefined,
      };
    case 'failed':
      if (action.revision !== state.revision) return state;
      return { ...state, status: 'error', facilities: [], meta: undefined, error: action.error };
  }
}
