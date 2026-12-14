import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { ReviewQueueItem, ReviewDetail, ChunkReviewContent } from '@health/contracts';
import { ApiError } from '../../../apps/web/src/lib/api';
import { M1ReviewDetail } from '../../../apps/web/src/modules/safety/review/ReviewDetail';
import {
  loadDetail,
  loadQueue,
  type M1Detail,
} from '../../../apps/web/src/modules/safety/review/reviews';
import { ReviewError } from '../../../apps/web/src/modules/safety/review/ReviewWorkspace';

const item: ReviewQueueItem = {
  id: '00000000-0000-4000-8000-000000000001',
  subjectType: 'RULE',
  title: 'Quy tắc thử',
  reviewStatus: 'PENDING_REVIEW',
  sourceName: 'Nguồn thử',
  sourceUrl: 'https://example.invalid/test',
  submittedAt: null,
  submittedBy: null,
  updatedAt: '2026-12-13T09:20:00Z',
  version: 'a'.repeat(64),
  isSynthetic: false,
};
const rule: Extract<ReviewDetail, { subjectType: 'RULE' }> = {
  subjectType: 'RULE',
  item,
  content: {
    id: item.id,
    name: item.title,
    conditions: { all: ['chest_pain'], any: ['breathlessness', 'new_fact'] },
    careLevel: 'SEEK_CARE_SOON',
    requiredFields: ['fever'],
    specialtyIds: ['cardiology'],
    sourceName: item.sourceName,
    sourceUrl: item.sourceUrl,
    reviewStatus: 'PENDING_REVIEW',
    createdAt: item.updatedAt,
    updatedAt: item.updatedAt,
    isSynthetic: false,
  },
};
function chunk(changes: Partial<ChunkReviewContent> = {}): M1Detail {
  return {
    subjectType: 'CHUNK',
    item: { ...item, subjectType: 'CHUNK', title: 'Tiêu đề đoạn' },
    content: {
      id: item.id,
      articleId: 'article',
      articleTitle: 'Bài về da',
      articleReviewStatus: 'APPROVED',
      chunkKey: 'a:1',
      heading: 'Tiêu đề đoạn',
      headingPath: ['Chăm sóc', 'Da'],
      text: 'Dưỡng ẩm <script>',
      originalText: 'Moisturise.',
      language: 'vi',
      scopeTags: ['ui_leftover', 'new_tag'],
      ruleTags: ['emergency'],
      translationStatus: 'flagged',
      sourceUrl: item.sourceUrl,
      fetchedAt: item.updatedAt,
      ...changes,
    },
  };
}
const render = (detail: M1Detail) =>
  renderToStaticMarkup(createElement(M1ReviewDetail, { detail }));

test('RULE keeps all, any, required fields, specialist IDs and unknown fact codes distinct', () => {
  const html = render(rule);
  for (const value of [
    'Quy tắc thử',
    'Chờ duyệt',
    'Cần đi khám sớm',
    'Tất cả',
    'Đau ngực',
    'Ít nhất một',
    'Khó thở',
    'new_fact',
    'Trường bắt buộc',
    'Sốt',
    'cardiology',
    'Nguồn thử',
    'Cập nhật',
  ])
    assert.ok(html.includes(value), value);
  assert.match(html, /13\/12\/2026 \d{2}:\d{2}/);
  assert.match(html, /href="https:\/\/example.invalid\/test"/);
  assert.doesNotMatch(html, /Ngày gửi|undefined|null|aaaaaaaaaaaaaaaa/);
});

test('RULE omits unsafe source links and explains empty optional groups', () => {
  const html = render({
    ...rule,
    item: { ...item, sourceUrl: 'javascript:alert(1)' },
    content: {
      ...rule.content,
      sourceUrl: 'javascript:alert(1)',
      conditions: { all: ['chest_pain'], any: [] },
      requiredFields: [],
      specialtyIds: [],
    },
  });
  assert.doesNotMatch(html, /href=|javascript:/);
  assert.match(html, /Nguồn thử/);
  assert.match(html, /Không yêu cầu/);
});

test('CHUNK shows article context, warnings, tags, original and escaped translation', () => {
  const html = render(chunk());
  for (const value of [
    'Bài về da',
    'Đã duyệt',
    'Tiêu đề đoạn',
    'Chăm sóc',
    'Ngày lấy nguồn',
    'Moisturise.',
    'Dưỡng ẩm &lt;script&gt;',
    'ui_leftover',
    'new_tag',
    'emergency',
    'Cấp cứu',
    'Cần kiểm tra',
  ])
    assert.ok(html.includes(value), value);
  assert.doesNotMatch(html, /<script>/);
});

test('CHUNK distinguishes translation states and a Vietnamese original without inventing a translation', () => {
  for (const [translationStatus, label] of [
    ['pending', 'Chờ kiểm định'],
    ['auto_verified', 'Đã kiểm tra tự động'],
    ['reviewer_corrected', 'Đã hiệu đính'],
    [null, 'Gốc tiếng Việt'],
  ] as const) {
    const html = render(
      chunk({ translationStatus, originalText: null, heading: null, scopeTags: [], ruleTags: [] }),
    );
    assert.ok(html.includes(label), label);
    assert.match(html, /Tiêu đề đoạn/);
    assert.doesNotMatch(html, /undefined|null/);
    if (!translationStatus) assert.doesNotMatch(html, /Bản dịch/);
  }
});

test('review client loads a filtered page and reads the same UUID by subject type', async (t) => {
  const calls: string[] = [];
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    assert.equal(init.credentials, 'include');
    calls.push(url);
    return Response.json(
      calls.length === 1 ? { data: [item], meta: { total: 21 } } : { data: chunk() },
    );
  });
  const page = await loadQueue('RULE', 20);
  assert.equal(page.total, 21);
  assert.deepEqual(page.items, [item]);
  assert.deepEqual(await loadDetail('CHUNK', item.id), chunk());
  assert.deepEqual(calls, [
    '/api/v1/knowledge/reviews?subjectType=RULE&limit=20&offset=20',
    '/api/v1/knowledge/reviews/' + item.id + '?subjectType=CHUNK',
  ]);
});

test('a private review GET refreshes an expired session and retries once', async (t) => {
  const calls: string[] = [];
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    calls.push(url);
    if (url.endsWith('/csrf')) return Response.json({ data: { token: 'test-token' } });
    if (url.endsWith('/refresh')) {
      assert.equal(new Headers(init.headers).get('X-XSRF-TOKEN'), 'test-token');
      return Response.json({ data: null });
    }
    return calls.length === 1 ? new Response(null, { status: 401 }) : Response.json({ data: rule });
  });
  assert.deepEqual(await loadDetail('RULE', item.id), rule);
  const path = '/api/v1/knowledge/reviews/' + item.id + '?subjectType=RULE';
  assert.deepEqual(calls, [path, '/api/v1/csrf', '/api/v1/accounts/refresh', path]);
});

test('review queue rejects items from another filter and missing pagination', async (t) => {
  const responses = [{ data: [item], meta: { total: 1 } }, { data: [] }];
  t.mock.method(globalThis, 'fetch', async () => Response.json(responses.shift()));
  await assert.rejects(loadQueue('CHUNK', 0), /không hợp lệ/);
  await assert.rejects(loadQueue('RULE', 0), /không hợp lệ/);
});

test('review client rejects mismatched content and malformed tags', async (t) => {
  const sample = chunk();
  const responses = [
    rule,
    { ...sample, item: { ...sample.item, id: 'wrong' } },
    { ...sample, content: { ...sample.content, scopeTags: null } },
  ];
  t.mock.method(globalThis, 'fetch', async () => Response.json({ data: responses.shift() }));
  for (let i = 0; i < 3; i++) await assert.rejects(loadDetail('CHUNK', item.id), /không hợp lệ/);
});

test('review errors retain the request ID and provide the appropriate recovery action', async (t) => {
  t.mock.method(globalThis, 'fetch', async () =>
    Response.json(
      { error: { code: 'NOT_FOUND', message: 'Mục đã thay đổi.', requestId: 'req-17' } },
      { status: 404 },
    ),
  );
  const display = (error: unknown) =>
    renderToStaticMarkup(createElement(ReviewError, { error, onReload: () => {} }));
  await assert.rejects(loadDetail('RULE', item.id), (error: unknown) => {
    assert.ok(error instanceof ApiError);
    assert.equal(error.status, 404);
    assert.match(display(error), /req-17/);
    assert.match(display(error), /Tải lại danh sách/);
    return true;
  });
  assert.match(
    display(new ApiError(403, 'FORBIDDEN', 'Không có quyền.', undefined)),
    /Không có quyền/,
  );
  assert.match(display(new ApiError(401, undefined, '', undefined)), /#login/);
  assert.match(display(new Error('offline')), /Thử lại/);
});
