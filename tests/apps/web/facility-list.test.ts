import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { ApiSuccess, FacilitySummary } from '@health/contracts';
import { FacilityList } from '../../../apps/web/src/modules/knowledge/FacilityList';
import {
  facilityListReducer,
  initialFacilityListState,
} from '../../../apps/web/src/modules/knowledge/facility-list-state';

const facility: FacilitySummary = {
  id: '00000000-0000-4000-8000-000000000020',
  name: '[TEST] Cơ sở giả lập',
  specialties: ['Chuyên khoa A', 'Chuyên khoa B'],
  province: 'Tỉnh kiểm thử',
  address: '[TEST] Địa chỉ giả lập',
  officialUrl: 'https://example.invalid/facility',
  source: {
    id: 'test',
    name: '[TEST] Nguồn giả lập',
    url: 'https://example.invalid/source',
    verifiedAt: '2026-11-01T12:00:00Z',
  },
};
const response: ApiSuccess<FacilitySummary[]> = {
  data: [facility],
  meta: { status: 'DATABASE_RESULTS', total: 1 },
};
const filters = {
  q: '[TEST] 50%_ & +',
  province: facility.province,
  specialty: facility.specialties[0]!,
};
const ready = () =>
  facilityListReducer(initialFacilityListState, { type: 'loaded', revision: 0, response });
const render = (state: typeof initialFacilityListState) =>
  renderToStaticMarkup(createElement(FacilityList, { state, dispatch: () => {} }));

test('a new search submits all three filters and hides old results while loading', () => {
  const state = facilityListReducer(ready(), { type: 'search', filters });
  assert.deepEqual(state.filters, filters);
  assert.equal(state.revision, 1);
  assert.equal(state.status, 'loading');
  assert.deepEqual(state.facilities, []);
  assert.equal(state.meta, undefined);
  assert.deepEqual(state.provinces, [facility.province]);
});

test('retry after a failure preserves the submitted name, province and specialty', () => {
  const search = facilityListReducer(ready(), { type: 'search', filters });
  const failed = facilityListReducer(search, {
    type: 'failed',
    revision: search.revision,
    error: new Error('Unavailable'),
  });
  const retry = facilityListReducer(failed, { type: 'retry' });
  assert.deepEqual(retry.filters, filters);
  assert.equal(retry.revision, failed.revision + 1);
  assert.equal(retry.status, 'loading');
  assert.deepEqual(retry.specialties, facility.specialties);
});

test('dropdown choices come from API records and keep individual specialties across searches', () => {
  const first = ready();
  const search = facilityListReducer(first, { type: 'search', filters });
  const loaded = facilityListReducer(search, {
    type: 'loaded',
    revision: search.revision,
    response: {
      data: [
        { ...facility, province: 'Tỉnh khác', specialties: ['Chuyên khoa B', 'Chuyên khoa C'] },
      ],
    },
  });
  assert.deepEqual(new Set(loaded.provinces), new Set([facility.province, 'Tỉnh khác']));
  assert.deepEqual(loaded.specialties, ['Chuyên khoa A', 'Chuyên khoa B', 'Chuyên khoa C']);
  const empty = facilityListReducer(loaded, {
    type: 'loaded',
    revision: loaded.revision,
    response: { data: [] },
  });
  assert.deepEqual(empty.specialties, loaded.specialties);
  assert.deepEqual(empty.provinces, loaded.provinces);
});

test('late responses and errors cannot replace a newer search or pollute its dropdown choices', () => {
  const newer = facilityListReducer(ready(), { type: 'search', filters });
  const stale = { data: [{ ...facility, province: 'Tỉnh từ request cũ' }] };
  assert.equal(facilityListReducer(newer, { type: 'loaded', revision: 0, response: stale }), newer);
  assert.equal(
    facilityListReducer(newer, { type: 'failed', revision: 0, error: new Error() }),
    newer,
  );
});

test('repeating the same search starts a new request and preserves backend record order', () => {
  const search = facilityListReducer(ready(), { type: 'search', filters });
  const repeated = facilityListReducer(search, { type: 'search', filters });
  assert.equal(repeated.revision, search.revision + 1);
  const records = [
    { ...facility, id: 'b', name: '[TEST] B' },
    { ...facility, id: 'a', name: '[TEST] A' },
  ];
  const loaded = facilityListReducer(repeated, {
    type: 'loaded',
    revision: repeated.revision,
    response: { data: records },
  });
  assert.deepEqual(loaded.facilities, records);
});

test('cards show the facility name, specialties, province and Vietnamese verification date', () => {
  const markup = render(ready());
  assert.ok(markup.includes(facility.name));
  assert.ok(markup.includes('Chuyên khoa A, Chuyên khoa B · Tỉnh kiểm thử'));
  assert.ok(markup.includes('01/11/2026'));
  assert.ok(markup.includes('Cơ sở có nhãn [TEST]'));
  assert.ok(markup.includes(`href="#knowledge?tab=facilities&amp;facility=${facility.id}"`));
  assert.ok(!markup.includes('Phân trang'));
});

test('an old verification date is displayed without inventing a stale/fresh classification', () => {
  const state = {
    ...ready(),
    facilities: [
      { ...facility, source: { ...facility.source, verifiedAt: '2020-01-01T12:00:00Z' } },
    ],
  };
  const markup = render(state);
  assert.ok(markup.includes('01/01/2020'));
  assert.ok(!markup.includes('Thông tin đã cũ'));
  assert.ok(!markup.includes('Đã xác minh'));
});

test('loading, empty and error states display the Figma messages and retry action', () => {
  assert.ok(render(initialFacilityListState).includes('Đang tải kết quả…'));
  const empty = facilityListReducer(initialFacilityListState, {
    type: 'loaded',
    revision: 0,
    response: { data: [], meta: { status: 'DATABASE_RESULTS', total: 0 } },
  });
  assert.ok(render(empty).includes('Không tìm thấy cơ sở phù hợp'));
  assert.ok(!render(empty).includes('facility-card'));
  const failed = facilityListReducer(initialFacilityListState, {
    type: 'failed',
    revision: 0,
    error: new Error(),
  });
  const markup = render(failed);
  assert.ok(markup.includes('Chưa tải được danh mục cơ sở'));
  assert.ok(markup.includes('role="alert"'));
  assert.ok(markup.includes('Thử lại'));
});

test('external text is escaped and invalid dates do not become invented verification dates', () => {
  const state = {
    ...ready(),
    facilities: [
      {
        ...facility,
        name: '[TEST] <script>alert(1)</script>',
        source: { ...facility.source, verifiedAt: '' },
      },
    ],
  };
  const markup = render(state);
  assert.ok(markup.includes('&lt;script&gt;'));
  assert.ok(!markup.includes('<script>'));
  assert.ok(markup.includes('Chưa có ngày xác minh'));
});
