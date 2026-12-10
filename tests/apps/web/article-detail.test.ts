import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { ArticleDetail } from '@health/contracts';
import {
  ArticleDetailView,
  sourceHref,
} from '../../../apps/web/src/modules/knowledge/ArticleDetail';
import { articleHref, knowledgeRoute } from '../../../apps/web/src/modules/knowledge/navigation';

const article: ArticleDetail = {
  id: '00000000-0000-4000-8000-000000000010',
  title: '[TEST] Bài viết chi tiết',
  isSynthetic: false,
  topic: 'Chủ đề kiểm thử',
  content: '## [TEST] Tiêu đề nội dung\n\nĐoạn văn **kiểm thử**.\n\n- Mục thứ nhất\n- Mục thứ hai',
  source: {
    id: '00000000-0000-4000-8000-000000000010',
    name: '[TEST] Nguồn giả lập',
    url: 'https://example.invalid/articles/test',
    verifiedAt: '2026-11-01T12:00:00Z',
  },
  updatedAt: '2026-11-02T12:00:00Z',
};

function renderArticle(data = article) {
  return renderToStaticMarkup(
    createElement(ArticleDetailView, {
      state: { status: 'ready', response: { data, meta: { status: 'DATABASE_RESULTS' } } },
      retry: () => {},
    }),
  );
}

// All cases use synthetic fixtures, including the unmarked DATABASE_RESULTS case.
for (const scenario of [
  {
    name: 'synthetic response without a title marker',
    status: 'SYNTHETIC_DATA',
    marked: false,
    fixture: true,
  },
  { name: 'unmarked database article', status: 'DATABASE_RESULTS', marked: false, fixture: false },
  {
    name: 'synthetic database article without a title marker',
    status: 'DATABASE_RESULTS',
    marked: false,
    isSynthetic: true,
    fixture: true,
  },
  {
    name: 'synthetic article without metadata or a title marker',
    status: undefined,
    marked: false,
    isSynthetic: true,
    fixture: true,
  },
  {
    name: 'TEST article in a database response',
    status: 'DATABASE_RESULTS',
    marked: true,
    fixture: true,
  },
  { name: 'TEST article without metadata', status: undefined, marked: true, fixture: true },
]) {
  test(`detail labels distinguish ${scenario.name}`, () => {
    const data = {
      ...article,
      title: scenario.marked ? article.title : 'Bài viết không có nhãn',
      isSynthetic: scenario.isSynthetic ?? false,
    };
    const markup = renderToStaticMarkup(
      createElement(ArticleDetailView, {
        state: {
          status: 'ready',
          response: { data, ...(scenario.status ? { meta: { status: scenario.status } } : {}) },
        },
        retry: () => {},
      }),
    );
    const label = markup.match(/<p class="knowledge-data-label">([^<]+)<\/p>/)?.[1];
    assert.equal(
      label,
      scenario.fixture ? 'Dữ liệu thử nghiệm tổng hợp · [TEST]' : 'Bài viết đã duyệt',
    );
    assert.ok(markup.includes(article.source.name));
    assert.ok(markup.includes('01/11/2026'));
    if (!scenario.fixture) assert.ok(!markup.includes('Dữ liệu thử nghiệm tổng hợp'));
  });
}

test('a missing or unknown response status does not imply approval for an unmarked detail article', () => {
  for (const meta of [undefined, { status: 'UNKNOWN' }]) {
    const markup = renderToStaticMarkup(
      createElement(ArticleDetailView, {
        state: {
          status: 'ready',
          response: {
            data: { ...article, title: 'Bài viết không có nhãn' },
            ...(meta ? { meta } : {}),
          },
        },
        retry: () => {},
      }),
    );
    assert.ok(!markup.includes('knowledge-data-label'));
  }
});

test('details render Markdown, API metadata and distinct update/verification dates', () => {
  const markup = renderArticle();
  assert.ok(markup.includes('<h2>[TEST] Tiêu đề nội dung</h2>'));
  assert.ok(markup.includes('<strong>kiểm thử</strong>'));
  assert.ok(markup.includes('<li>Mục thứ nhất</li>'));
  assert.ok(markup.includes(article.source.name));
  assert.ok(markup.includes('02/11/2026'));
  assert.ok(markup.includes('01/11/2026'));
  assert.ok(markup.includes(`href="${article.source.url}"`));
  assert.ok(markup.includes('rel="noopener noreferrer"'));
  assert.ok(markup.includes('Thông tin chỉ để tham khảo'));
});

test('a Markdown level-one heading does not create another page-level heading', () => {
  const markup = renderArticle({ ...article, content: '# [TEST] Đề mục trong nội dung' });
  assert.equal((markup.match(/<h1\b/g) ?? []).length, 1);
  assert.ok(markup.includes('<h2>[TEST] Đề mục trong nội dung</h2>'));
});

test('existing plain text retains its text and line breaks', () => {
  const content = '[TEST] Dòng thứ nhất.\nDòng thứ hai.';
  const markup = renderArticle({ ...article, content });
  assert.ok(markup.includes(`<p>${content}</p>`));
});

test('article HTML and dangerous Markdown links cannot become executable markup', () => {
  const markup = renderArticle({
    ...article,
    title: '[TEST] <b>Tiêu đề</b>',
    content:
      '<script>alert(1)</script>\n\n<img src="x" onerror="alert(1)">\n\n[Kiểm thử](javascript:alert%281%29)',
  });
  assert.ok(markup.includes('&lt;b&gt;Tiêu đề&lt;/b&gt;'));
  assert.ok(!markup.includes('<script'));
  assert.ok(!markup.includes('onerror='));
  assert.ok(!markup.includes('href="javascript:'));
  assert.ok(markup.includes('Kiểm thử'));
});

test('source URLs allow HTTP(S) and render other schemes only as text', () => {
  assert.equal(sourceHref('https://example.invalid/article'), 'https://example.invalid/article');
  for (const url of ['javascript:alert(1)', 'data:text/html,test', '/relative-source', 'invalid']) {
    assert.equal(sourceHref(url), undefined);
    const markup = renderArticle({ ...article, source: { ...article.source, url } });
    assert.ok(!markup.includes(`href="${url}"`));
  }
});

test('detail loading, not-found and failure states keep a route back to the list', () => {
  for (const status of ['loading', 'not-found', 'error'] as const) {
    const markup = renderToStaticMarkup(
      createElement(ArticleDetailView, {
        state: { status },
        retry: () => {},
      }),
    );
    assert.ok(markup.includes('href="#knowledge"'));
    assert.ok(!markup.includes(article.content));
    assert.ok(!markup.includes('Thông tin bài viết'));
    assert.ok(!markup.includes('knowledge-data-label'));
    if (status === 'loading') {
      assert.ok(markup.includes('Đang tải thông tin…'));
      assert.ok(markup.includes('role="status"'));
    } else if (status === 'not-found') {
      assert.ok(markup.includes('Không tìm thấy bài viết'));
      assert.ok(markup.includes('Về danh sách</a>'));
      assert.ok(!markup.includes('Thử lại'));
    } else {
      assert.ok(markup.includes('Chưa mở được nội dung'));
      assert.ok(markup.includes('Thử lại'));
    }
  }
});

test('an invalid verification date is not replaced by the article update date', () => {
  const markup = renderArticle({ ...article, source: { ...article.source, verifiedAt: '' } });
  assert.ok(markup.includes('Chưa có ngày xác minh'));
  assert.equal((markup.match(/02\/11\/2026/g) ?? []).length, 1);
});

test('article routes round-trip encoded IDs without allowing extra query parameters', () => {
  const id = 'invalid/id?tab=facilities&other=value';
  const route = knowledgeRoute(articleHref(id));
  assert.equal(route.tab, 'articles');
  assert.equal(route.articleId, id);
  assert.equal(knowledgeRoute('#knowledge').articleId, undefined);
  assert.equal(knowledgeRoute('#knowledge?article=').articleId, '');
  assert.equal(knowledgeRoute('#knowledge?tab=facilities&article=ignored').articleId, undefined);
});
