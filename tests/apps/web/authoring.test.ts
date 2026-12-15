import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { ArticleDraft, TemplateDraft } from '@health/contracts';
import { ApiError } from '../../../apps/web/src/lib/api';
import { getAuthoringContent } from '../../../apps/web/src/modules/knowledge/authoring-api';
import { AuthoringList } from '../../../apps/web/src/modules/knowledge/AuthoringList';
import {
  authoringDate,
  authoringReducer,
  initialAuthoringState,
  visibleAuthoringItems,
} from '../../../apps/web/src/modules/knowledge/authoring-state';
import {
  authoringArticleHref,
  authoringTemplateHref,
  authoringRoute,
  newArticleHref,
  newTemplateHref,
} from '../../../apps/web/src/modules/knowledge/authoring-navigation';
import { requiredBackOfficeRole, resolveView } from '../../../apps/web/src/routes';

const article: ArticleDraft = {
  id: 'same-id',
  title: '[TEST] Bài viết',
  topic: '[TEST] Chủ đề',
  content: '[TEST] Nội dung',
  sourceName: '[TEST] Nguồn',
  sourceUrl: 'https://example.invalid/source',
  sourceUpdatedAt: null,
  copyrightNotes: '',
  verifiedAt: null,
  reviewStatus: 'DRAFT',
  createdBy: null,
  updatedBy: null,
  createdAt: '2026-12-10T00:00:00Z',
  updatedAt: '2026-12-12T18:00:00Z',
  revision: 1,
  submittedAt: null,
  submittedBy: null,
};
const template: TemplateDraft = {
  ...article,
  title: '[TEST] Mẫu',
  goal: 'SLEEP',
  summary: '',
  activities: [],
  durationDays: null,
  notSuitableFor: [],
  excludedAllergens: [],
  requiresProfile: false,
  applicability: '',
  advisory: '',
  reviewStatus: 'RETURNED',
  createdAt: '2026-12-11T00:00:00Z',
};
function ready() {
  return authoringReducer(initialAuthoringState, {
    type: 'loaded',
    revision: 0,
    data: { articles: [article], templates: [template] },
  });
}
function markup(state = initialAuthoringState) {
  return renderToStaticMarkup(createElement(AuthoringList, { state, dispatch: () => {} }));
}

test('authoring has its own route and preserves public knowledge routes', () => {
  const legacy = '#knowledge?tab=authoring&article=123&action=edit';
  for (const href of [
    '#expert/content',
    '#knowledge?tab=authoring',
    legacy,
    newArticleHref,
    newTemplateHref,
    authoringArticleHref('123', true),
    authoringTemplateHref('456', true),
  ]) {
    assert.equal(resolveView(href), 'expert-content');
    assert.equal(requiredBackOfficeRole(resolveView(href)), 'CONTENT_EXPERT');
  }
  assert.deepEqual(authoringRoute(legacy), { mode: 'edit', id: '123' });
  assert.deepEqual(authoringRoute(authoringArticleHref('123', true)), authoringRoute(legacy));
  assert.deepEqual(authoringRoute(authoringTemplateHref('456', true)), {
    mode: 'template-edit',
    id: '456',
  });
  assert.deepEqual(authoringRoute(newArticleHref), { mode: 'new' });
  assert.deepEqual(authoringRoute(newTemplateHref), { mode: 'new-template' });
  assert.equal(resolveView('#knowledge?tab=facilities'), 'facilities');
  assert.equal(resolveView('#knowledge?article=123'), 'knowledge');
});

test('private lists use cookie credentials, cancellation and retain all editorial states', async (t) => {
  const paths: string[] = [];
  t.mock.method(
    globalThis,
    'fetch',
    async (input: Parameters<typeof fetch>[0], init?: RequestInit) => {
      const path = new URL(String(input), 'http://localhost').pathname;
      paths.push(path);
      assert.equal(init?.credentials, 'include');
      assert.ok(init?.signal instanceof AbortSignal);
      assert.equal(new Headers(init?.headers).get('Accept'), 'application/json');
      return Response.json({
        data: path.endsWith('/articles') ? [article] : [template],
        meta: { total: 1 },
      });
    },
  );
  assert.deepEqual(await getAuthoringContent(), { articles: [article], templates: [template] });
  assert.deepEqual(paths.sort(), [
    '/api/v1/knowledge/authoring/articles',
    '/api/v1/knowledge/authoring/templates',
  ]);
});

test('a failed template request rejects the combined list instead of showing partial articles', async (t) => {
  t.mock.method(globalThis, 'fetch', async (input: Parameters<typeof fetch>[0]) =>
    String(input).endsWith('/articles')
      ? Response.json({ data: [article] })
      : Response.json(
          {
            error: { code: 'ACCESS_DENIED', message: 'Không đủ quyền.', requestId: 'test-denied' },
          },
          { status: 403 },
        ),
  );
  await assert.rejects(
    getAuthoringContent(),
    (error) => error instanceof ApiError && error.status === 403,
  );
});

test('combined list preserves both content kinds with overlapping ids and newest-created order', () => {
  const state = ready();
  assert.deepEqual(
    state.items.map((item) => item.kind),
    ['template', 'article'],
  );
  const html = markup(state);
  assert.ok(html.includes(article.title));
  assert.ok(html.includes(template.title));
  assert.ok(html.includes('Mẫu kế hoạch · Ngủ tốt hơn'));
  assert.ok(html.includes('13/12/2026'));
});

test('status filters work across both kinds including retired content under all', () => {
  const state = ready();
  const filtered = authoringReducer(state, { type: 'filter', filter: 'RETURNED' });
  assert.deepEqual(
    visibleAuthoringItems(filtered).map((item) => item.content.title),
    [template.title],
  );
  const html = markup(filtered);
  assert.ok(!html.includes(article.title));
  assert.ok(html.includes('aria-pressed="true">Trả lại'));
  const retired = authoringReducer(initialAuthoringState, {
    type: 'loaded',
    revision: 0,
    data: { articles: [{ ...article, reviewStatus: 'RETIRED' }], templates: [] },
  });
  assert.ok(markup(retired).includes('Ngừng sử dụng'));
});

test('loading, empty data and an empty filter result have distinct messages', () => {
  assert.ok(markup().includes('Đang tải nội dung'));
  const empty = authoringReducer(initialAuthoringState, {
    type: 'loaded',
    revision: 0,
    data: { articles: [], templates: [] },
  });
  assert.ok(markup(empty).includes('Chưa có nội dung'));
  const filtered = authoringReducer(ready(), { type: 'filter', filter: 'APPROVED' });
  assert.ok(markup(filtered).includes('Không có nội dung phù hợp'));
});

for (const status of [401, 403, 503]) {
  test(`HTTP ${status} clears private content and renders the appropriate recovery`, () => {
    const state = authoringReducer(ready(), {
      type: 'failed',
      revision: 0,
      error: new ApiError(
        status,
        'TEST_ERROR',
        'Kho nội dung tạm thời không khả dụng.',
        'request-test',
      ),
    });
    const html = markup(state);
    assert.deepEqual(state.items, []);
    assert.ok(!html.includes(article.title));
    assert.ok(html.includes('request-test'));
    assert.ok(
      html.includes(
        status === 401 ? 'Cần đăng nhập' : status === 403 ? 'Không đủ quyền' : 'Thử lại',
      ),
    );
    if (status === 403) assert.ok(!html.includes('>Thử lại</button>'));
  });
}

test('retry retains filter, discards stale replies and hides the previous private list', () => {
  const filtered = authoringReducer(ready(), { type: 'filter', filter: 'RETURNED' });
  const retry = authoringReducer(filtered, { type: 'retry' });
  assert.equal(retry.filter, 'RETURNED');
  assert.equal(retry.status, 'loading');
  assert.deepEqual(retry.items, []);
  assert.equal(
    authoringReducer(retry, {
      type: 'loaded',
      revision: 0,
      data: { articles: [article], templates: [] },
    }),
    retry,
  );
  assert.equal(
    authoringReducer(retry, { type: 'failed', revision: 0, error: new Error('stale') }),
    retry,
  );
});

test('network errors are safe and dates are formatted in Vietnam timezone', () => {
  const state = authoringReducer(initialAuthoringState, {
    type: 'failed',
    revision: 0,
    error: new Error('internal details'),
  });
  assert.ok(markup(state).includes('Vui lòng thử lại'));
  assert.ok(!markup(state).includes('internal details'));
  assert.equal(authoringDate('2026-12-12T18:00:00Z'), '13/12/2026');
  assert.equal(authoringDate('bad-date'), 'Chưa có ngày cập nhật');
});
