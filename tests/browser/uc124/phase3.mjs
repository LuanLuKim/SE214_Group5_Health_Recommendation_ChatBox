import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';
const require = createRequire(import.meta.url);
const { chromium } = require('../../results/uc143-runtime/node_modules/playwright-core');
const output = 'tests/results/uc124-phase3';
await mkdir(output, { recursive: true });
const server = await createServer({
  configFile: false,
  root: 'apps/web',
  plugins: [react()],
  server: { host: '127.0.0.1', port: 5187, strictPort: true },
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
    queries = [],
    writes = [];
  page.on('pageerror', (error) => errors.push(error.message));
  let mode = 'ready';
  const resolved = new Set();
  const items = Array.from({ length: 21 }, (_, i) => ({
    id: `00000000-0000-4000-8000-${String(i + 1).padStart(12, '0')}`,
    reason: i === 1 ? '[TEST] Không chia sẻ' : '[TEST] Lý do & +',
    note: '[TEST] Ghi chú người gửi',
    sharedQuestion: i === 1 ? null : '[TEST] Câu hỏi đã ẩn danh',
    sharedAnswer: i === 1 ? null : '[TEST] Câu trả lời đã ẩn danh',
    status: 'OPEN',
    createdAt: '2026-12-14T01:00:00Z',
    resolvedAt: null,
  }));
  await page.route('**/api/**', async (route) => {
    const url = new URL(route.request().url());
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
    if (url.pathname.includes('/knowledge/feedback/') && route.request().method() === 'PATCH') {
      const body = route.request().postDataJSON();
      writes.push(body);
      assert.equal(route.request().headers()['x-xsrf-token'], 'test-csrf');
      if (mode === 'conflict')
        return route.fulfill({
          status: 409,
          json: {
            error: {
              code: 'FEEDBACK_ALREADY_RESOLVED',
              message: 'Already resolved',
              requestId: 'test',
            },
          },
        });
      if (mode === 'unknown') return route.abort('failed');
      const item = items.find((item) => url.pathname.endsWith(item.id));
      await new Promise((resolve) => setTimeout(resolve, 250));
      resolved.add(item.id);
      return route.fulfill({
        json: {
          data: {
            feedback: { ...item, status: 'RESOLVED', resolvedAt: '2026-12-14T02:00:00Z' },
            event: {
              id: 'event',
              subjectType: 'FEEDBACK',
              subjectId: item.id,
              decision: 'RESOLVED',
              note: '[TEST] Ghi chú hành động đã che',
              subjectVersion: null,
              reviewerId: 'test',
              createdAt: '2026-12-14T02:00:00Z',
            },
          },
        },
      });
    }
    if (url.pathname.endsWith('/knowledge/feedback')) {
      queries.push(Object.fromEntries(url.searchParams));
      if (mode === 'denied' || mode === 'error')
        return route.fulfill({
          status: mode === 'denied' ? 403 : 503,
          json: { error: { code: 'ERROR', message: 'Internal', requestId: 'test' } },
        });
      if (mode === 'loading') await new Promise((resolve) => setTimeout(resolve, 500));
      let filtered = items
        .filter((item) => (url.searchParams.get('status') === 'RESOLVED') === resolved.has(item.id))
        .filter(
          (item) =>
            !url.searchParams.get('reason') || item.reason === url.searchParams.get('reason'),
        );
      if (mode === 'empty') filtered = [];
      const total = filtered.length,
        offset = Number(url.searchParams.get('offset'));
      const data = filtered
        .slice(offset, offset + 20)
        .map((item) =>
          resolved.has(item.id)
            ? { ...item, status: 'RESOLVED', resolvedAt: '2026-12-14T02:00:00Z' }
            : item,
        );
      if (mode === 'private') data[0] = { ...data[0], userId: 'PRIVATE_ID_MUST_NOT_RENDER' };
      return route.fulfill({
        json: {
          data,
          meta: {
            status: 'DATABASE_RESULTS',
            total,
            limit: 20,
            offset,
            totalPages: Math.ceil(total / 20),
          },
        },
      });
    }
    return route.fulfill({ json: { data: [] } });
  });
  await page.goto('http://127.0.0.1:5187/#expert/review?tab=feedback');
  await page.getByText('21 phản hồi', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Trang sau', exact: true }).click();
  await page.getByText('Trang 2 / 2', { exact: true }).waitFor();
  assert.equal(queries.at(-1).offset, '20');
  await page.getByLabel('Lý do', { exact: true }).fill('[TEST] Lý do & +');
  await page.getByLabel('Từ thời điểm (bao gồm)').fill('2026-12-14T00:00');
  await page.getByLabel('Đến thời điểm (không bao gồm)').fill('2026-12-15T00:00');
  await page.getByRole('button', { name: 'Áp dụng bộ lọc' }).click();
  await page.getByText('20 phản hồi', { exact: true }).waitFor();
  assert.equal(queries.at(-1).offset, '0');
  assert.equal(queries.at(-1).from, '2026-12-13T17:00:00.000Z');
  assert.equal(queries.at(-1).to, '2026-12-14T17:00:00.000Z');
  await page.screenshot({ path: `${output}/list.png`, fullPage: true });
  await page.getByRole('button', { name: 'Xem chi tiết →' }).first().click();
  await page.getByText('[TEST] Câu hỏi đã ẩn danh', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Đánh dấu đã xử lý', exact: true }).click();
  await page.getByRole('alert').waitFor();
  assert.equal(writes.length, 0);
  await page
    .getByLabel('Ghi chú hành động (bắt buộc)')
    .fill('  [TEST] Nguyên nhân và hướng xử lý  ');
  await page.screenshot({ path: `${output}/detail.png`, fullPage: true });
  await page.getByRole('button', { name: 'Đánh dấu đã xử lý', exact: true }).click();
  await page.getByRole('button', { name: 'Đang lưu…', exact: true }).waitFor();
  assert.equal(await page.getByText('Đã ghi nhận xử lý phản hồi.', { exact: true }).count(), 0);
  await page.getByText('Đã ghi nhận xử lý phản hồi.', { exact: true }).waitFor();
  assert.equal(writes.length, 1);
  assert.equal(writes[0].note, '[TEST] Nguyên nhân và hướng xử lý');
  await page.getByText('[TEST] Ghi chú người gửi', { exact: true }).waitFor();
  await page.getByText('[TEST] Ghi chú hành động đã che', { exact: true }).waitFor();
  assert.equal(
    await page.getByRole('button', { name: 'Đánh dấu đã xử lý', exact: true }).count(),
    0,
  );
  await page.getByRole('button', { name: '← Về danh sách phản hồi', exact: true }).click();
  await page.getByText('19 phản hồi', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Đặt lại', exact: true }).click();
  await page.getByText('20 phản hồi', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Xem chi tiết →' }).first().click();
  await page.getByText('Không có cặp hỏi–đáp được chia sẻ.', { exact: true }).waitFor();
  mode = 'conflict';
  await page.getByLabel('Ghi chú hành động (bắt buộc)').fill('[TEST] Xử lý');
  await page.getByRole('button', { name: 'Đánh dấu đã xử lý', exact: true }).click();
  await page
    .getByText('Phản hồi không còn tồn tại hoặc đã được xử lý.', { exact: false })
    .waitFor();
  assert.ok(
    await page.getByRole('button', { name: 'Đánh dấu đã xử lý', exact: true }).isDisabled(),
  );
  await page.getByRole('button', { name: 'Về danh sách và tải lại', exact: true }).click();
  await page.getByText('20 phản hồi', { exact: true }).waitFor();
  mode = 'unknown';
  await page.getByRole('button', { name: 'Xem chi tiết →' }).first().click();
  await page.getByLabel('Ghi chú hành động (bắt buộc)').fill('[TEST] Xử lý');
  await page.getByRole('button', { name: 'Đánh dấu đã xử lý', exact: true }).click();
  await page.getByText('Chưa xác nhận được kết quả lưu.', { exact: false }).waitFor();
  assert.ok(
    await page.getByRole('button', { name: 'Đánh dấu đã xử lý', exact: true }).isDisabled(),
  );
  mode = 'ready';
  await page.getByRole('button', { name: 'Về danh sách và tải lại', exact: true }).click();
  await page.getByText('20 phản hồi', { exact: true }).waitFor();
  await page.getByLabel('Trạng thái', { exact: true }).selectOption('RESOLVED');
  await page.getByRole('button', { name: 'Áp dụng bộ lọc' }).click();
  await page.getByText('1 phản hồi', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Xem chi tiết →' }).click();
  assert.equal(
    await page.getByRole('button', { name: 'Đánh dấu đã xử lý', exact: true }).count(),
    0,
  );
  await page.getByRole('button', { name: '← Về danh sách phản hồi', exact: true }).click();
  for (const testMode of ['empty', 'error', 'private', 'denied', 'loading']) {
    mode = testMode;
    await page.getByRole('button', { name: 'Làm mới', exact: true }).click();
    if (mode === 'empty')
      await page.getByRole('heading', { name: 'Không có phản hồi phù hợp' }).waitFor();
    else if (mode === 'loading') {
      await page.getByText('Đang tải phản hồi…', { exact: true }).waitFor();
      await page.getByText('1 phản hồi', { exact: true }).waitFor();
    } else {
      await page.getByRole('alert').waitFor();
      assert.equal(await page.locator('tbody tr').count(), 0);
    }
    assert.equal(await page.getByText('PRIVATE_ID_MUST_NOT_RENDER', { exact: false }).count(), 0);
  }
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
    JSON.stringify({ status: 'PASS', queries, writes, browser: browser.version() }, null, 2),
  );
  console.log('UC124 phase 3 browser checks PASS (mock API).');
} finally {
  await browser?.close();
  await server.close();
}
