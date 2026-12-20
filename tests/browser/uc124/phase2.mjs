import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';
const require = createRequire(import.meta.url);
const { chromium } = require('../../results/uc143-runtime/node_modules/playwright-core');
const output = 'tests/results/uc124-phase2';
await mkdir(output, { recursive: true });
const server = await createServer({
  configFile: false,
  root: 'apps/web',
  plugins: [react()],
  server: { host: '127.0.0.1', port: 5185, strictPort: true },
});
let browser;
try {
  await server.listen();
  browser = await chromium.launch({ channel: 'msedge', headless: true });
  const page = await browser.newPage({
    viewport: { width: 1280, height: 900 },
    timezoneId: 'Asia/Bangkok',
  });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  let mode = 'ready';
  let version = 'a'.repeat(64);
  const posts = [];
  const removed = new Set();
  const metadata = {
    sourceName: '[TEST] Nguồn tổng hợp',
    sourceUrl: 'https://example.invalid',
    sourceUpdatedAt: null,
    copyrightNotes: 'Dữ liệu kiểm thử',
    verifiedAt: null,
    reviewStatus: 'PENDING_REVIEW',
    createdBy: null,
    updatedBy: null,
    createdAt: '2026-12-14T00:00:00Z',
    updatedAt: '2026-12-14T01:00:00Z',
    revision: 1,
    submittedAt: null,
    submittedBy: null,
  };
  function item(subjectType) {
    return {
      id: subjectType,
      title: `[TEST] ${subjectType}`,
      subjectType,
      ...metadata,
      version,
      isSynthetic: true,
    };
  }
  await page.route('**/api/**', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.pathname.endsWith('/me/session'))
      return route.fulfill({
        json: {
          data: {
            id: 'test',
            displayName: '[TEST] Chuyên gia',
            roles: ['CONTENT_EXPERT'],
            currentTermsAccepted: true,
          },
        },
      });
    if (url.pathname.endsWith('/csrf'))
      return route.fulfill({ json: { data: { token: 'test-csrf' } } });
    if (url.pathname.endsWith('/decision')) {
      const body = request.postDataJSON();
      posts.push(body);
      assert.equal(request.headers()['x-xsrf-token'], 'test-csrf');
      if (mode === 'conflict')
        return route.fulfill({
          status: 409,
          json: {
            error: { code: 'REVIEW_SUBJECT_CHANGED', message: 'Changed', requestId: 'test' },
          },
        });
      if (mode === 'unknown') return route.abort('failed');
      await new Promise((resolve) => setTimeout(resolve, 300));
      removed.add(body.subjectType);
      return route.fulfill({
        json: {
          data: {
            reviewStatus: body.decision,
            event: {
              id: 'event',
              subjectId: body.subjectType,
              subjectType: body.subjectType,
              subjectVersion: body.version,
              decision: body.decision,
              note: body.note,
              reviewerId: 'test',
              createdAt: '2026-12-14T02:00:00Z',
            },
          },
        },
      });
    }
    if (url.pathname.endsWith('/reviews')) {
      const data = ['ARTICLE', 'TEMPLATE', 'RULE'].filter((type) => !removed.has(type)).map(item);
      return route.fulfill({
        json: {
          data,
          meta: {
            status: 'DATABASE_RESULTS',
            total: data.length,
            totalPages: 1,
            limit: 20,
            offset: 0,
          },
        },
      });
    }
    if (url.pathname.includes('/reviews/')) {
      const subjectType = url.searchParams.get('subjectType');
      if (mode === 'missing' || removed.has(subjectType))
        return route.fulfill({
          status: 404,
          json: { error: { code: 'NOT_FOUND', message: 'Missing', requestId: 'test' } },
        });
      const content =
        subjectType === 'ARTICLE'
          ? {
              ...metadata,
              id: subjectType,
              title: '[TEST] ARTICLE',
              topic: 'Chủ đề tổng hợp',
              content: '<script>window.injected = true</script>\nNội dung đầy đủ để rà soát.',
            }
          : {
              ...metadata,
              id: subjectType,
              title: '[TEST] TEMPLATE',
              goal: 'SLEEP',
              summary: 'Tóm tắt mẫu',
              activities: [{ id: 'a', title: 'Hoạt động thử', description: 'Mô tả hoạt động' }],
              durationDays: 7,
              notSuitableFor: ['Nhóm loại trừ thử'],
              excludedAllergens: ['Dị nguyên thử'],
              requiresProfile: true,
              applicability: 'Đối tượng thử',
              advisory: 'Lưu ý thử',
            };
      return route.fulfill({ json: { data: { subjectType, item: item(subjectType), content } } });
    }
    return route.fulfill({ json: { data: [] } });
  });
  await page.goto('http://127.0.0.1:5185/#expert/review');
  await page.getByRole('link', { name: 'Mở chi tiết →' }).first().click();
  await page.getByRole('heading', { name: '[TEST] ARTICLE', exact: true }).waitFor();
  assert.equal(await page.evaluate(() => window.injected), undefined);
  await page.screenshot({ path: `${output}/article.png`, fullPage: true });
  await page.getByRole('button', { name: 'Trả lại chỉnh sửa', exact: true }).click();
  await page.getByRole('button', { name: 'Xác nhận trả lại', exact: true }).click();
  await page.getByRole('alert').waitFor();
  assert.equal(posts.length, 0);
  await page.getByRole('button', { name: 'Hủy', exact: true }).click();
  await page.getByRole('button', { name: 'Phê duyệt', exact: true }).click();
  await page.getByRole('button', { name: 'Xác nhận phê duyệt', exact: true }).click();
  await page.getByRole('button', { name: 'Đang lưu…', exact: true }).waitFor();
  assert.equal(await page.getByText('Đã phê duyệt nội dung.', { exact: true }).count(), 0);
  await page.getByText('Đã phê duyệt nội dung.', { exact: true }).waitFor();
  assert.equal(posts.length, 1);
  assert.equal(await page.locator('tbody tr').count(), 2);
  await page
    .getByRole('row')
    .filter({ hasText: '[TEST] TEMPLATE' })
    .getByRole('link', { name: 'Mở chi tiết →' })
    .click();
  await page.getByRole('heading', { name: '[TEST] TEMPLATE', exact: true }).waitFor();
  await page.getByText('Dị nguyên thử', { exact: true }).waitFor();
  await page.screenshot({ path: `${output}/template.png`, fullPage: true });
  mode = 'conflict';
  await page.getByRole('button', { name: 'Trả lại chỉnh sửa', exact: true }).click();
  await page.getByLabel('Lý do trả lại (bắt buộc)').fill('  Cần sửa mẫu  ');
  await page.getByRole('button', { name: 'Xác nhận trả lại', exact: true }).click();
  await page
    .getByText('Nội dung đã thay đổi hoặc đã được xử lý. Tải lại chi tiết trước khi quyết định.', {
      exact: true,
    })
    .waitFor();
  assert.equal(
    await page.getByRole('button', { name: 'Xác nhận trả lại', exact: true }).isDisabled(),
    true,
  );
  version = 'b'.repeat(64);
  mode = 'unknown';
  await page.getByRole('button', { name: 'Tải lại chi tiết', exact: true }).click();
  await page.getByRole('button', { name: 'Trả lại chỉnh sửa', exact: true }).click();
  await page.getByLabel('Lý do trả lại (bắt buộc)').fill('Cần sửa');
  await page.getByRole('button', { name: 'Xác nhận trả lại', exact: true }).click();
  await page.getByText('Chưa xác nhận được kết quả lưu.', { exact: false }).waitFor();
  assert.equal(posts.at(-1).version, version);
  assert.equal(
    await page.getByRole('button', { name: 'Xác nhận trả lại', exact: true }).isDisabled(),
    true,
  );
  mode = 'ready';
  await page.getByRole('button', { name: 'Tải lại chi tiết', exact: true }).click();
  await page.getByRole('button', { name: 'Trả lại chỉnh sửa', exact: true }).click();
  await page.getByLabel('Lý do trả lại (bắt buộc)').fill('  Cần sửa mẫu  ');
  await page.getByRole('button', { name: 'Xác nhận trả lại', exact: true }).click();
  await page.getByText('Đã trả lại nội dung để chỉnh sửa.', { exact: true }).waitFor();
  assert.equal(posts.at(-1).note, 'Cần sửa mẫu');
  assert.equal(await page.locator('tbody tr').count(), 1);
  await page.goto('http://127.0.0.1:5185/#expert/review?id=ARTICLE&subjectType=ARTICLE');
  await page
    .getByText('Mục không tồn tại hoặc không còn chờ duyệt. Vui lòng về hàng đợi.', { exact: true })
    .waitFor();
  removed.clear();
  await page.goto('http://127.0.0.1:5185/#expert/review?id=TEMPLATE&subjectType=TEMPLATE');
  await page.getByRole('heading', { name: '[TEST] TEMPLATE', exact: true }).waitFor();
  await page.setViewportSize({ width: 390, height: 844 });
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.screenshot({ path: `${output}/mobile.png`, fullPage: true });
  const badge = page.locator('.review-pending img');
  assert.deepEqual(
    await badge.evaluate((img) => ({
      loaded: img.complete && img.naturalWidth > 0,
      width: img.getBoundingClientRect().width,
      height: img.getBoundingClientRect().height,
    })),
    { loaded: true, width: 8, height: 8 },
  );
  assert.deepEqual(errors, []);
  await writeFile(
    `${output}/report.json`,
    JSON.stringify(
      {
        status: 'PASS',
        browser: browser.version(),
        posts,
        checks: [
          'ARTICLE/TEMPLATE detail',
          'safe text',
          'required return note',
          'cancel',
          'CSRF',
          'no premature success',
          'queue refresh',
          '409 blocks retry',
          'reload gets new version',
          'unknown result blocks retry',
          '404',
          'mobile',
          'badge geometry',
        ],
      },
      null,
      2,
    ),
  );
  console.log('UC124 phase 2 browser checks PASS (mock API).');
} finally {
  await browser?.close();
  await server.close();
}
