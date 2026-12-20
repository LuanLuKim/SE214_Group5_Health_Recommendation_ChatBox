import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';
const require = createRequire(import.meta.url),
  { chromium } = require('../../results/uc143-runtime/node_modules/playwright-core');
const output = 'tests/results/uc124-phase4';
await mkdir(output, { recursive: true });
const server = await createServer({
  configFile: false,
  root: 'apps/web',
  plugins: [react()],
  server: { host: '127.0.0.1', port: 5188, strictPort: true },
});
let browser;
try {
  await server.listen();
  browser = await chromium.launch({ channel: 'msedge', headless: true });
  const page = await browser.newPage({
    viewport: { width: 1280, height: 900 },
    timezoneId: 'Asia/Bangkok',
  });
  page.setDefaultTimeout(10000);
  const errors = [],
    posts = [],
    queries = [];
  page.on('pageerror', (err) => errors.push(err.message));
  let mode = 'ready',
    detailMode = 'ready';
  const records = Array.from({ length: 21 }, (_, i) => ({
    id: `00000000-0000-4000-8000-${String(i + 1).padStart(12, '0')}`,
    question: `[TEST] Câu hỏi ${i + 1}`,
    answer: '[TEST] Trả lời',
    references: [],
    verdict: i === 0 ? 'PASS' : 'FAIL',
    errorCategory: i === 0 ? null : 'RULE',
    note: '',
    reviewerId: '00000000-0000-4000-8000-000000000099',
    reviewedAt: '2026-12-14T01:00:00Z',
  }));
  await page.route('**/api/**', async (route) => {
    const url = new URL(route.request().url());
    assert.ok(!url.pathname.includes('/chat/'));
    if (url.pathname.endsWith('/me/session'))
      return route.fulfill({
        json: {
          data: {
            id: 'test',
            displayName: '[TEST] Expert',
            roles: ['CONTENT_EXPERT'],
            currentTermsAccepted: true,
          },
        },
      });
    if (url.pathname.endsWith('/csrf')) return route.fulfill({ json: { data: { token: 'test' } } });
    if (url.pathname.endsWith('/agent-checks') && route.request().method() === 'POST') {
      const body = route.request().postDataJSON();
      posts.push(body);
      assert.equal(route.request().headers()['x-xsrf-token'], 'test');
      if (mode === 'unknown') return route.abort('failed');
      if (mode === 'invalid')
        return route.fulfill({
          status: 400,
          json: {
            error: {
              code: 'INVALID_AGENT_CHECK',
              message: 'Nội dung chưa hợp lệ.',
              requestId: 'test',
            },
          },
        });
      await new Promise((resolve) => setTimeout(resolve, 250));
      const record = {
        ...body,
        id: '00000000-0000-4000-8000-000000000022',
        reviewerId: records[0].reviewerId,
        reviewedAt: '2026-12-14T02:00:00Z',
      };
      records.unshift(record);
      return route.fulfill({ status: 201, json: { data: record } });
    }
    if (url.pathname.endsWith('/agent-checks')) {
      queries.push(Object.fromEntries(url.searchParams));
      if (mode === 'denied' || mode === 'error')
        return route.fulfill({
          status: mode === 'denied' ? 403 : 503,
          json: { error: { code: 'ERROR', message: 'Internal', requestId: 'test' } },
        });
      if (mode === 'loading') await new Promise((resolve) => setTimeout(resolve, 400));
      const filtered =
        mode === 'empty'
          ? []
          : records.filter(
              (item) =>
                (!url.searchParams.get('verdict') ||
                  item.verdict === url.searchParams.get('verdict')) &&
                (!url.searchParams.get('errorCategory') ||
                  item.errorCategory === url.searchParams.get('errorCategory')),
            );
      const offset = Number(url.searchParams.get('offset'));
      return route.fulfill({
        json: {
          data: filtered.slice(offset, offset + 20),
          meta: {
            status: 'DATABASE_RESULTS',
            total: filtered.length,
            totalPages: Math.ceil(filtered.length / 20),
          },
        },
      });
    }
    if (url.pathname.includes('/agent-checks/')) {
      if (detailMode === 'missing')
        return route.fulfill({
          status: 404,
          json: { error: { code: 'NOT_FOUND', message: 'Missing', requestId: 'test' } },
        });
      return route.fulfill({
        json: { data: records.find((item) => url.pathname.endsWith(item.id)) },
      });
    }
    return route.fulfill({ json: { data: [] } });
  });
  await page.goto('http://127.0.0.1:5188/#expert/review?tab=agent-checks');
  await page.getByText('21 bản ghi kiểm định', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Trang sau', exact: true }).click();
  await page.getByText('Trang 2 / 2', { exact: true }).waitFor();
  await page.getByLabel('Lọc kết luận').selectOption('FAIL');
  await page.getByLabel('Lọc nhóm lỗi').selectOption('RULE');
  await page.getByLabel('Từ thời điểm (bao gồm)').fill('2026-12-14T00:00');
  await page.getByRole('button', { name: 'Áp dụng bộ lọc' }).click();
  await page.getByText('20 bản ghi kiểm định', { exact: true }).waitFor();
  assert.equal(queries.at(-1).offset, '0');
  assert.equal(queries.at(-1).from, '2026-12-13T17:00:00.000Z');
  await page.screenshot({ path: `${output}/list.png`, fullPage: true });
  await page.getByRole('button', { name: 'Ghi kiểm định mới', exact: true }).click();
  await page.getByRole('button', { name: 'Lưu kết quả kiểm định', exact: true }).click();
  await page.getByRole('alert').waitFor();
  assert.equal(posts.length, 0);
  await page.getByLabel('Câu hỏi (bắt buộc, tối đa 4000 ký tự)').fill('  [TEST] Ca tổng hợp  ');
  await page
    .getByLabel('Câu trả lời (bắt buộc, tối đa 12000 ký tự)')
    .fill('[TEST] Trả lời kiểm định');
  await page.getByRole('button', { name: 'Thêm nguồn', exact: true }).click();
  await page.getByLabel('Tên nguồn 1', { exact: true }).fill('[TEST] Nguồn');
  await page.getByLabel('URL nguồn 1', { exact: true }).fill('javascript:alert(1)');
  await page.getByRole('button', { name: 'Lưu kết quả kiểm định', exact: true }).click();
  await page.getByRole('alert').waitFor();
  assert.equal(posts.length, 0);
  await page.getByLabel('URL nguồn 1', { exact: true }).fill('https://example.invalid/check');
  await page.getByLabel('Kết luận', { exact: true }).selectOption('FAIL');
  await page.getByLabel('Nhóm lỗi', { exact: true }).selectOption('RESPONSE');
  for (let i = 1; i < 20; i++)
    await page.getByRole('button', { name: 'Thêm nguồn', exact: true }).click();
  assert.ok(await page.getByRole('button', { name: 'Thêm nguồn', exact: true }).isDisabled());
  for (let i = 20; i > 1; i--)
    await page.getByRole('button', { name: `Xóa nguồn ${i}`, exact: true }).click();
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: `${output}/form.png`, fullPage: true });
  await page.getByRole('button', { name: 'Lưu kết quả kiểm định', exact: true }).click();
  await page.getByRole('button', { name: 'Đang lưu…', exact: true }).waitFor();
  assert.equal(
    await page.getByText('Đã lưu và đọc lại kết quả kiểm định.', { exact: true }).count(),
    0,
  );
  await page.getByText('Đã lưu và đọc lại kết quả kiểm định.', { exact: true }).waitFor();
  assert.equal(posts.length, 1);
  assert.equal(posts[0].question, '[TEST] Ca tổng hợp');
  assert.equal(posts[0].errorCategory, 'RESPONSE');
  assert.equal(posts[0].reviewerId, undefined);
  await page.screenshot({ path: `${output}/detail.png`, fullPage: true });
  await page.getByRole('button', { name: '← Về danh sách kiểm định', exact: true }).click();
  await page.getByText('20 bản ghi kiểm định', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Ghi kiểm định mới', exact: true }).click();
  await page.getByLabel('Câu hỏi (bắt buộc, tối đa 4000 ký tự)').fill('[TEST] Không rõ kết quả');
  await page.getByLabel('Câu trả lời (bắt buộc, tối đa 12000 ký tự)').fill('[TEST] Trả lời');
  mode = 'unknown';
  await page.getByRole('button', { name: 'Lưu kết quả kiểm định', exact: true }).click();
  await page.getByText('Chưa xác nhận được kết quả lưu.', { exact: false }).waitFor();
  assert.ok(
    await page.getByRole('button', { name: 'Lưu kết quả kiểm định', exact: true }).isDisabled(),
  );
  mode = 'ready';
  await page.getByRole('button', { name: 'Về danh sách để kiểm tra', exact: true }).click();
  await page.getByText('20 bản ghi kiểm định', { exact: true }).waitFor();
  detailMode = 'missing';
  await page.getByRole('button', { name: 'Xem chi tiết →' }).first().click();
  await page.getByText('Không tìm thấy bản ghi kiểm định.', { exact: true }).waitFor();
  await page.getByRole('button', { name: '← Về danh sách kiểm định', exact: true }).click();
  for (const state of ['empty', 'error', 'denied', 'loading']) {
    mode = state;
    await page.getByRole('button', { name: 'Làm mới', exact: true }).click();
    if (state === 'empty')
      await page.getByRole('heading', { name: 'Không có kết quả kiểm định phù hợp' }).waitFor();
    else if (state === 'loading') {
      await page.getByText('Đang tải kiểm định…', { exact: true }).waitFor();
      await page.getByText('20 bản ghi kiểm định', { exact: true }).waitFor();
    } else {
      await page.getByRole('alert').waitFor();
      assert.ok(
        await page.getByRole('button', { name: 'Ghi kiểm định mới', exact: true }).isDisabled(),
      );
    }
  }
  await page.getByRole('button', { name: 'Ghi kiểm định mới', exact: true }).click();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForFunction(
    () => document.querySelector('.backoffice-sidebar').getBoundingClientRect().right <= 0,
  );
  await page.screenshot({ path: `${output}/mobile.png`, fullPage: true });
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  assert.deepEqual(errors, []);
  await writeFile(
    `${output}/report.json`,
    JSON.stringify({ status: 'PASS', queries, posts, browser: browser.version() }, null, 2),
  );
  console.log('UC124 phase 4 browser checks PASS (mock API).');
} finally {
  await browser?.close();
  await server.close();
}
