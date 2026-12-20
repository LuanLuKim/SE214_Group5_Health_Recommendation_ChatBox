import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { ArticleDraft, ReviewStatus } from '@health/contracts';
import { ApiError } from '../../../apps/web/src/lib/api';
import {
  createAuthoringArticle,
  getAuthoringArticle,
  updateAuthoringArticle,
} from '../../../apps/web/src/modules/knowledge/authoring-api';
import {
  articleError,
  articleHasChanges,
  articleFields,
  canEditArticle,
  emptyArticleFields,
  validateArticle,
} from '../../../apps/web/src/modules/knowledge/article-editor';
import {
  authoringArticleHref,
  authoringRoute,
  newArticleHref,
} from '../../../apps/web/src/modules/knowledge/authoring-navigation';
import { ArticleDraftDetail } from '../../../apps/web/src/modules/knowledge/ArticleDraftDetail';
import { ArticleDraftForm } from '../../../apps/web/src/modules/knowledge/ArticleDraftForm';

const article: ArticleDraft = {
  id: 'test-id',
  title: '[TEST] Bài viết',
  topic: '[TEST] Chủ đề',
  content: '<script>alert(1)</script>\n[TEST] Nội dung',
  sourceName: '[TEST] Nguồn',
  sourceUrl: 'https://example.invalid/source',
  sourceUpdatedAt: '2026-12-01T16:30:00+07:00',
  copyrightNotes: '[TEST] Bản quyền',
  verifiedAt: null,
  reviewStatus: 'DRAFT',
  createdBy: null,
  updatedBy: null,
  createdAt: '2026-12-01T00:00:00Z',
  updatedAt: '2026-12-01T00:00:00Z',
  revision: 1,
  submittedAt: null,
  submittedBy: null,
};
const fields = articleFields(article);

test('unchanged normalized article values do not require a save', () => {
  assert.equal(articleHasChanges(fields, article), false);
  assert.equal(articleHasChanges({ ...fields, title: `  ${fields.title}  ` }, article), false);
  assert.equal(articleHasChanges({ ...fields, content: `${fields.content}\nnew` }, article), true);
  assert.equal(articleHasChanges({ ...fields, sourceUpdatedAt: '02/12/2026' }, article), true);
});

test('editor routes preserve encoded ids and separate create/edit/detail from public articles', () => {
  const id = 'test?x=1&action=new/#';
  assert.deepEqual(authoringRoute(authoringArticleHref(id)), { mode: 'detail', id });
  assert.deepEqual(authoringRoute(authoringArticleHref(id, true)), { mode: 'edit', id });
  assert.deepEqual(authoringRoute(newArticleHref), { mode: 'new' });
});

test('article validation requires content and source, enforces lengths, and trims text', () => {
  assert.deepEqual(Object.keys(validateArticle(emptyArticleFields).errors).sort(), [
    'content',
    'sourceName',
    'sourceUrl',
    'title',
    'topic',
  ]);
  const result = validateArticle({ ...fields, title: '  [TEST] Tiêu đề  ' }, article);
  assert.deepEqual(result.errors, {});
  assert.equal(result.input.title, '[TEST] Tiêu đề');
  for (const [key, limit] of Object.entries({
    title: 300,
    topic: 200,
    content: 30000,
    sourceName: 200,
    sourceUrl: 2000,
    copyrightNotes: 3000,
  })) {
    assert.ok(
      validateArticle({ ...fields, [key]: 'a'.repeat(limit + 1) }).errors[
        key as keyof typeof fields
      ],
    );
  }
});

test('source URLs reject scripts, relative URLs and credentials', () => {
  for (const sourceUrl of [
    'javascript:alert(1)',
    '/relative',
    'https://user:pass@example.invalid',
    'https://@example.invalid',
    'https://example.invalid/a b',
    'https:\\example.invalid',
  ]) {
    assert.ok(validateArticle({ ...fields, sourceUrl }).errors.sourceUrl);
  }
  assert.equal(
    validateArticle({ ...fields, sourceUrl: 'http://example.invalid/path' }).errors.sourceUrl,
    undefined,
  );
});

test('source date validates calendar dates, supports unknown and retains the original timestamp when unchanged', () => {
  assert.equal(validateArticle(fields, article).input.sourceUpdatedAt, article.sourceUpdatedAt);
  assert.equal(validateArticle({ ...fields, sourceUpdatedAt: '' }).input.sourceUpdatedAt, null);
  assert.equal(
    validateArticle({ ...fields, sourceUpdatedAt: '29/02/2024' }).input.sourceUpdatedAt,
    '2024-02-29',
  );
  for (const sourceUpdatedAt of [
    '29/02/2026',
    '31/04/2026',
    '01/13/2026',
    '2026-12-01',
    '01/01/0000',
  ]) {
    assert.ok(validateArticle({ ...fields, sourceUpdatedAt }).errors.sourceUpdatedAt);
  }
});

test('private detail API encodes ids and writes send only editable fields with CSRF', async (t) => {
  const calls: { path: string; method: string; body: unknown }[] = [];
  t.mock.method(
    globalThis,
    'fetch',
    async (input: Parameters<typeof fetch>[0], init?: RequestInit) => {
      const path = new URL(String(input), 'http://localhost').pathname;
      const method = init?.method ?? 'GET';
      assert.equal(init?.credentials, 'include');
      calls.push({ path, method, body: init?.body ? JSON.parse(String(init.body)) : null });
      if (path === '/api/v1/csrf') return Response.json({ data: { token: 'test-csrf' } });
      if (method !== 'GET')
        assert.equal(new Headers(init?.headers).get('X-XSRF-TOKEN'), 'test-csrf');
      return Response.json({ data: article }, { status: method === 'POST' ? 201 : 200 });
    },
  );
  await getAuthoringArticle('id/with?query');
  await createAuthoringArticle(article);
  await updateAuthoringArticle('id/with?query', article);
  assert.equal(calls[0]?.path, '/api/v1/knowledge/authoring/articles/id%2Fwith%3Fquery');
  assert.deepEqual(
    calls.map((call) => call.method),
    ['GET', 'GET', 'POST', 'GET', 'PATCH'],
  );
  for (const call of calls.filter((call) => call.method !== 'GET')) {
    assert.deepEqual(Object.keys(call.body as object).sort(), [
      'content',
      'copyrightNotes',
      'sourceName',
      'sourceUpdatedAt',
      'sourceUrl',
      'title',
      'topic',
    ]);
  }
});

test('save errors retain backend codes for conflict handling and do not imply success', async (t) => {
  t.mock.method(globalThis, 'fetch', async (input: Parameters<typeof fetch>[0]) =>
    String(input).endsWith('/csrf')
      ? Response.json({ data: { token: 'test-csrf' } })
      : Response.json(
          {
            error: {
              code: 'CONTENT_CHANGED',
              message: 'Nội dung đã thay đổi.',
              requestId: 'test-request',
            },
          },
          { status: 409 },
        ),
  );
  await assert.rejects(updateAuthoringArticle(article.id, article), (error) => {
    const failure = articleError(error);
    assert.equal(failure.code, 'CONTENT_CHANGED');
    assert.ok(failure.message.includes('vẫn được giữ'));
    assert.equal(failure.requestId, 'test-request');
    return true;
  });
  assert.ok(articleError(new TypeError('network details')).message.includes('chưa xác định'));
  assert.ok(!articleError(new TypeError('network details')).message.includes('network details'));
  assert.equal(articleError(new ApiError(404, 'NOT_FOUND', '', 'test')).status, 404);
});

test('approved articles expose editing without submit or delete, and detail is safe plain text', () => {
  for (const reviewStatus of [
    'DRAFT',
    'RETURNED',
    'PENDING_REVIEW',
    'APPROVED',
    'RETIRED',
  ] as ReviewStatus[]) {
    const html = renderToStaticMarkup(
      createElement(ArticleDraftDetail, { article: { ...article, reviewStatus } }),
    );
    assert.equal(html.includes('Sửa nội dung'), canEditArticle(reviewStatus));
    assert.equal(
      canEditArticle(reviewStatus),
      ['DRAFT', 'RETURNED', 'APPROVED'].includes(reviewStatus),
    );
    assert.equal(html.includes('Gửi duyệt'), ['DRAFT', 'RETURNED'].includes(reviewStatus));
    assert.equal(html.includes('Xóa bản nháp'), ['DRAFT', 'RETURNED'].includes(reviewStatus));
    assert.ok(!html.includes('<script>'));
    assert.ok(html.includes('&lt;script&gt;'));
    assert.ok(html.includes('Chưa xác minh'));
  }
  const html = renderToStaticMarkup(
    createElement(ArticleDraftDetail, {
      article: { ...article, sourceUrl: 'javascript:alert(1)' },
    }),
  );
  assert.ok(!html.includes('href="javascript:'));
});

test('create form uses API fields, labels required data and has no premature success', () => {
  const html = renderToStaticMarkup(createElement(ArticleDraftForm, { onSaved: () => {} }));
  assert.ok(html.includes('Tạo bài viết'));
  assert.ok(html.includes('Ngày cập nhật nguồn'));
  assert.ok(html.includes('Ghi chú bản quyền'));
  assert.ok(!html.includes('Đối tượng không phù hợp'));
  assert.ok(!html.includes('name="verifiedAt"'));
  assert.ok(!html.includes('Đã lưu nháp'));
});
