import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { ArticleDetail } from '@health/contracts';
import { getArticle, getArticles } from '../../../apps/web/src/lib/api';
import { ArticleList } from '../../../apps/web/src/modules/knowledge/ArticleList';
import { ArticleDetailView } from '../../../apps/web/src/modules/knowledge/ArticleDetail';
import {
  articleListReducer,
  initialArticleListState,
} from '../../../apps/web/src/modules/knowledge/article-list-state';

test('API client carries opposite synthetic flags into list and detail labels for identical unmarked titles', async (t) => {
  // Both are fixtures; isSynthetic=false simulates a published real article's API response.
  const articles: ArticleDetail[] = [true, false].map((isSynthetic, index) => ({
    id: `00000000-0000-4000-8000-00000000009${index}`,
    title: 'Bài kiểm tra cờ tổng hợp',
    topic: 'Kiểm thử',
    content: 'Nội dung giả lập.',
    source: {
      id: `00000000-0000-4000-8000-00000000009${index}`,
      name: 'Synthetic fixture',
      url: 'https://example.invalid/synthetic-flag',
      verifiedAt: '2026-11-01T00:00:00.000Z',
    },
    updatedAt: '2026-11-02T00:00:00.000Z',
    isSynthetic,
  }));
  const summaries = articles.map(({ content: _content, ...summary }) => summary);
  t.mock.method(globalThis, 'fetch', async (input: Parameters<typeof fetch>[0]) => {
    const url = new URL(String(input), 'http://localhost');
    if (url.pathname === '/api/v1/knowledge/articles') {
      return Response.json({ data: summaries, meta: { status: 'DATABASE_RESULTS', total: 2 } });
    }
    const article = articles.find((item) => url.pathname.endsWith(`/${item.id}`));
    assert.ok(article);
    return Response.json({ data: article, meta: { status: 'DATABASE_RESULTS' } });
  });

  const response = await getArticles();
  assert.deepEqual(
    response.data.map((item) => item.isSynthetic),
    [true, false],
  );
  const state = articleListReducer(initialArticleListState, {
    type: 'loaded',
    revision: 0,
    response,
  });
  const listMarkup = renderToStaticMarkup(
    createElement(ArticleList, { state, dispatch: () => {} }),
  );
  const labels = [...listMarkup.matchAll(/<p class="knowledge-data-label">([^<]+)<\/p>/g)].map(
    (match) => match[1],
  );
  assert.deepEqual(labels, ['Dữ liệu thử nghiệm tổng hợp · [TEST]', 'Bài viết đã duyệt']);

  for (const [index, article] of articles.entries()) {
    const detail = await getArticle(article.id);
    assert.equal(detail.data.isSynthetic, article.isSynthetic);
    const detailMarkup = renderToStaticMarkup(
      createElement(ArticleDetailView, {
        state: { status: 'ready', response: detail },
        retry: () => {},
      }),
    );
    const label = detailMarkup.match(/<p class="knowledge-data-label">([^<]+)<\/p>/)?.[1];
    assert.equal(label, labels[index]);
  }
});
