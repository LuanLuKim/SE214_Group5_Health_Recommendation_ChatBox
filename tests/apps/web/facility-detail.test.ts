import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { FacilitySummary } from '@health/contracts';
import {
  FacilityDetailView,
  facilityExternalHref,
} from '../../../apps/web/src/modules/knowledge/FacilityDetail';
import {
  facilityHref,
  facilityIdFromHash,
} from '../../../apps/web/src/modules/knowledge/facility-navigation';
import type { FacilityDetailState } from '../../../apps/web/src/modules/knowledge/useFacility';

const facility: FacilitySummary = {
  id: '00000000-0000-4000-8000-000000000020',
  name: '[TEST] Cơ sở kiểm thử',
  specialties: ['Chuyên khoa A', 'Chuyên khoa B'],
  province: 'Tỉnh kiểm thử',
  address: '[TEST] Địa chỉ giả lập, không có thật',
  officialUrl: 'https://example.invalid/facility?name=A&other=B',
  source: {
    id: 'test-source',
    name: '[TEST] Nguồn kiểm thử',
    url: 'https://example.invalid/source',
    verifiedAt: '2020-03-16T12:00:00Z',
  },
};
const ready = (data = facility): FacilityDetailState => ({ status: 'ready', response: { data } });
const render = (state: FacilityDetailState) =>
  renderToStaticMarkup(createElement(FacilityDetailView, { state, retry: () => {} }));

test('facility deep links preserve the whole ID and only open on the facilities tab', () => {
  assert.equal(facilityIdFromHash(facilityHref(facility.id)), facility.id);
  assert.equal(facilityIdFromHash(facilityHref('bad/id &?+#%')), 'bad/id &?+#%');
  assert.equal(facilityIdFromHash('#knowledge?tab=facilities'), undefined);
  assert.equal(facilityIdFromHash('#knowledge?tab=facilities&facility='), '');
  assert.equal(facilityIdFromHash('#knowledge?facility=private&article=article-id'), undefined);
  assert.equal(facilityIdFromHash('#knowledge'), undefined);
});

test('detail shows API fields, source link and dd/mm/yyyy date without classifying age', () => {
  const markup = render(ready());
  for (const value of [
    facility.name,
    facility.address,
    facility.source.name,
    'Chuyên khoa A, Chuyên khoa B',
    '16/03/2020',
  ]) {
    assert.ok(markup.includes(value));
  }
  assert.ok(markup.includes('href="https://example.invalid/source"'));
  assert.ok(markup.includes('href="https://example.invalid/facility?name=A&amp;other=B"'));
  assert.equal((markup.match(/rel="noopener noreferrer"/g) ?? []).length, 2);
  assert.ok(markup.includes('Dữ liệu thử nghiệm tổng hợp · [TEST]'));
  assert.ok(!markup.includes('Thông tin đã cũ'));
  assert.ok(!markup.includes('Đã xác minh'));
  assert.ok(!markup.includes('Đặt lịch'));
});

test('missing catalogue fields remain missing without invented contact or verification data', () => {
  const markup = render(
    ready({
      ...facility,
      address: '',
      officialUrl: ' ',
      specialties: [],
      source: { ...facility.source, verifiedAt: '' },
    }),
  );
  assert.equal((markup.match(/Chưa có trong danh mục/g) ?? []).length, 3);
  assert.ok(markup.includes('Chưa có ngày xác minh'));
  assert.ok(!markup.includes('href=" "'));
});

test('only absolute HTTP(S) public URLs become clickable', () => {
  assert.equal(
    facilityExternalHref('https://example.invalid/source'),
    'https://example.invalid/source',
  );
  assert.equal(
    facilityExternalHref('http://example.invalid/source'),
    'http://example.invalid/source',
  );
  for (const url of [
    '',
    'bad url',
    '//example.invalid/path',
    '/relative',
    'javascript:alert(1)',
    'data:text/html,test',
    'file:///C:/private',
  ]) {
    assert.equal(facilityExternalHref(url), undefined);
  }
  const markup = render(
    ready({
      ...facility,
      officialUrl: 'javascript:alert(1)',
      source: { ...facility.source, url: 'data:text/html,test' },
    }),
  );
  assert.ok(!markup.includes('href="javascript:'));
  assert.ok(!markup.includes('href="data:'));
  assert.ok(markup.includes('javascript:alert(1)'));
});

test('API text is escaped and a regular record is not marked as a test fixture', () => {
  const markup = render(
    ready({
      ...facility,
      name: '<script>alert(1)</script>',
      address: '<img src=x onerror=alert(1)>',
    }),
  );
  assert.ok(markup.includes('&lt;script&gt;'));
  assert.ok(markup.includes('&lt;img'));
  assert.ok(!markup.includes('<script>'));
  assert.ok(!markup.includes('<img src=x'));
  assert.ok(!markup.includes('Dữ liệu thử nghiệm tổng hợp'));
  const synthetic = render({
    status: 'ready',
    response: {
      data: { ...facility, name: 'Synthetic record' },
      meta: { status: 'SYNTHETIC_DATA' },
    },
  });
  assert.ok(synthetic.includes('Dữ liệu thử nghiệm tổng hợp · [TEST]'));
});

test('loading and retrieval errors never present a facility as loaded; service errors allow retry', () => {
  const loading = render({ status: 'loading' });
  const error = render({ status: 'error' });
  assert.ok(loading.includes('Đang tải thông tin…'));
  assert.ok(error.includes('Chưa tải được thông tin cơ sở'));
  assert.ok(error.includes('Thử lại'));
  assert.ok(error.includes('role="alert"'));
  for (const markup of [loading, error]) {
    assert.ok(!markup.includes(facility.name));
    assert.ok(!markup.includes('Thông tin cơ sở</h2>'));
    assert.ok(markup.includes('href="#knowledge?tab=facilities"'));
  }
});

test('unavailable or unpublished facilities use a generic not-found state and a directory link', () => {
  const markup = render({ status: 'not-found' });
  assert.ok(markup.includes('Không tìm thấy cơ sở y tế'));
  assert.ok(markup.includes('Về danh mục'));
  assert.ok(!markup.includes('Thử lại'));
  assert.ok(!markup.includes(facility.name));
  assert.ok(!markup.includes('chưa xác minh'));
});
