import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { ApiSuccess, ArticleSummary } from '@health/contracts';
import {
  articleListReducer,
  articlePagination,
  initialArticleListState,
} from '../../../apps/web/src/modules/knowledge/article-list-state';
import { ArticleList } from '../../../apps/web/src/modules/knowledge/ArticleList';

const article: ArticleSummary = {
  id: '00000000-0000-4000-8000-000000000010',
  title: '[TEST] Bài viết kiểm thử giao diện',
  topic: 'Chủ đề kiểm thử',
  source: {
    id: '00000000-0000-4000-8000-000000000010',
    name: '[TEST] Nguồn giả lập',
    url: 'https://example.invalid/article',
    verifiedAt: '2026-11-01T00:00:00Z',
  },
  updatedAt: '2026-11-02T12:00:00Z',
};

const response: ApiSuccess<ArticleSummary[]> = {
  data: [article],
  meta: { status: 'DATABASE_RESULTS', total: 41, limit: 20, offset: 20, totalPages: 3 },
};

function ready() {
  return articleListReducer(initialArticleListState, { type: 'loaded', revision: 0, response });
}

test('a new search resets pagination even when the previous result is on another page', () => {
  const state = articleListReducer(ready(), {
    type: 'search',
    q: 'từ khóa mới',
    topic: article.topic,
  });
  assert.deepEqual(state.filters, { q: 'từ khóa mới', topic: article.topic, limit: 20, offset: 0 });
  assert.equal(state.status, 'loading');
  assert.equal(state.articles.length, 0);
  assert.equal(state.meta, undefined);
  assert.equal(state.revision, 1);
});

test('pagination uses server totals and offsets rather than the number of displayed articles', () => {
  const pagination = articlePagination(ready().meta);
  assert.ok(pagination);
  assert.equal(pagination.total, 41);
  assert.equal(pagination.page, 2);
  assert.equal(pagination.totalPages, 3);
  assert.equal(pagination.hasPrevious, true);
  assert.equal(pagination.hasNext, true);
  assert.equal(articleListReducer(ready(), { type: 'page', direction: 'next' }).filters.offset, 40);
  assert.equal(
    articleListReducer(ready(), { type: 'page', direction: 'previous' }).filters.offset,
    0,
  );
});

test('page controls cannot request a page before the first or after the last', () => {
  const first = { ...ready(), meta: { ...response.meta!, offset: 0 } };
  const last = { ...ready(), meta: { ...response.meta!, offset: 40 } };
  assert.equal(articleListReducer(first, { type: 'page', direction: 'previous' }), first);
  assert.equal(articleListReducer(last, { type: 'page', direction: 'next' }), last);
  assert.equal(
    articleListReducer(initialArticleListState, { type: 'page', direction: 'next' }),
    initialArticleListState,
  );
});

test('a failure and retry preserve the submitted search and offset', () => {
  const search = articleListReducer(initialArticleListState, {
    type: 'search',
    q: 'từ khóa đã gửi',
    topic: article.topic,
  });
  const loaded = articleListReducer(search, { type: 'loaded', revision: 1, response });
  const next = articleListReducer(loaded, { type: 'page', direction: 'next' });
  const failed = articleListReducer(next, {
    type: 'failed',
    revision: next.revision,
    error: new TypeError('Network unavailable'),
  });
  assert.equal(failed.status, 'error');
  const retry = articleListReducer(failed, { type: 'retry' });
  assert.deepEqual(retry.filters, {
    q: 'từ khóa đã gửi',
    topic: article.topic,
    limit: 20,
    offset: 40,
  });
  assert.equal(retry.status, 'loading');
  assert.equal(retry.revision, failed.revision + 1);
});

test('repeating the same search starts a fresh request', () => {
  const first = articleListReducer(initialArticleListState, { type: 'search', q: '', topic: '' });
  const second = articleListReducer(first, { type: 'search', q: '', topic: '' });
  assert.deepEqual(second.filters, first.filters);
  assert.equal(second.revision, first.revision + 1);
});

test('topic choices come from API articles and survive pagination, empty results and failures', () => {
  const first = ready();
  assert.deepEqual(first.topics, [article.topic]);
  const next = articleListReducer(first, { type: 'page', direction: 'next' });
  const loaded = articleListReducer(next, {
    type: 'loaded',
    revision: next.revision,
    response: { data: [{ ...article, topic: 'Chủ đề khác' }, article] },
  });
  assert.deepEqual(new Set(loaded.topics), new Set([article.topic, 'Chủ đề khác']));
  const filtered = articleListReducer(loaded, {
    type: 'search',
    q: 'không có',
    topic: article.topic,
  });
  const empty = articleListReducer(filtered, {
    type: 'loaded',
    revision: filtered.revision,
    response: { data: [] },
  });
  assert.deepEqual(empty.topics, loaded.topics);
  const failed = articleListReducer(empty, {
    type: 'failed',
    revision: empty.revision,
    error: new Error(),
  });
  assert.deepEqual(failed.topics, loaded.topics);
});

test('late responses and failures from an older request cannot replace a newer search', () => {
  const newer = articleListReducer(ready(), { type: 'search', q: 'mới', topic: '' });
  assert.equal(articleListReducer(newer, { type: 'loaded', revision: 0, response }), newer);
  assert.equal(
    articleListReducer(newer, { type: 'failed', revision: 0, error: new Error('Old failure') }),
    newer,
  );
});

test('loading, empty and failure states provide the documented actions and messages', () => {
  const render = (state: typeof initialArticleListState) =>
    renderToStaticMarkup(createElement(ArticleList, { state, dispatch: () => {} }));
  const loading = render(initialArticleListState);
  assert.ok(loading.includes('Đang tải kết quả…'));
  assert.ok(loading.includes('aria-busy="true"'));

  const empty = render(
    articleListReducer(initialArticleListState, {
      type: 'loaded',
      revision: 0,
      response: {
        data: [],
        meta: { status: 'DATABASE_RESULTS', total: 0, limit: 20, offset: 0, totalPages: 0 },
      },
    }),
  );
  assert.ok(empty.includes('Không tìm thấy bài viết'));
  assert.ok(!empty.includes('Phân trang bài viết'));
  assert.ok(!empty.includes('Trang 1 / 0'));

  const failed = render(
    articleListReducer(initialArticleListState, {
      type: 'failed',
      revision: 0,
      error: new Error(),
    }),
  );
  assert.ok(failed.includes('Chưa tải được bài viết'));
  assert.ok(failed.includes('role="alert"'));
  assert.ok(failed.includes('Thử lại'));
});

test('article cards render API source, Vietnamese date and escaped external text', () => {
  const state = {
    ...ready(),
    articles: [{ ...article, title: '[TEST] <script>alert(1)</script>' }],
  };
  const markup = renderToStaticMarkup(createElement(ArticleList, { state, dispatch: () => {} }));
  assert.ok(markup.includes(article.source.name));
  assert.ok(markup.includes('02/11/2026'));
  assert.ok(markup.includes('&lt;script&gt;'));
  assert.ok(!markup.includes('<script>'));
  assert.ok(markup.includes('Trang 2 / 3'));
  assert.ok(markup.includes('41 bài viết'));
  assert.ok(markup.includes(`href="#knowledge?article=${article.id}"`));
});

test('a disappearing last page returns to a valid offset while keeping filters', () => {
  const selected = {
    ...ready(),
    filters: { q: 'kiểm thử', topic: article.topic, limit: 20, offset: 20 },
  };
  const state = articleListReducer(selected, {
    type: 'loaded',
    revision: selected.revision,
    response: {
      data: [],
      meta: { status: 'DATABASE_RESULTS', total: 20, limit: 20, offset: 20, totalPages: 1 },
    },
  });
  assert.equal(state.status, 'loading');
  assert.deepEqual(state.filters, { ...selected.filters, offset: 0 });
  assert.equal(state.revision, selected.revision + 1);
});

test('removing all results on a later page resets the offset once and then shows empty results', () => {
  const response = {
    data: [],
    meta: { status: 'DATABASE_RESULTS', total: 0, limit: 20, offset: 20, totalPages: 0 },
  };
  const reset = articleListReducer(ready(), { type: 'loaded', revision: 0, response });
  assert.equal(reset.filters.offset, 0);
  assert.equal(reset.status, 'loading');
  const empty = articleListReducer(reset, {
    type: 'loaded',
    revision: reset.revision,
    response: { ...response, meta: { ...response.meta, offset: 0 } },
  });
  assert.equal(empty.status, 'ready');
  assert.deepEqual(empty.articles, []);
});
