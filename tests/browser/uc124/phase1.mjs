import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';
const require = createRequire(import.meta.url);
const { chromium } = require('../../results/uc143-runtime/node_modules/playwright-core');
const server = await createServer({
  configFile: false,
  root: 'apps/web',
  plugins: [react()],
  server: { host: '127.0.0.1', port: 5184, strictPort: true },
});
let browser;
const output = 'tests/results/uc124-phase1';
await mkdir(output, { recursive: true });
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
  const queries = [];
  await page.route('**/api/**', async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith('/me/session'))
      return route.fulfill({
        json: {
          data: {
            id: 'test-expert',
            displayName: '[TEST] Chuyên gia',
            roles: ['CONTENT_EXPERT'],
            currentTermsAccepted: true,
            currentTermsVersion: 'v1',
          },
        },
      });
    if (url.pathname.endsWith('/reviews')) {
      queries.push(Object.fromEntries(url.searchParams));
      if (mode === 'loading') await new Promise((resolve) => setTimeout(resolve, 500));
      if (mode === 'error' || mode === 'denied')
        return route.fulfill({
          status: mode === 'denied' ? 403 : 503,
          json: { error: { code: 'ERROR', message: 'Internal', requestId: 'test' } },
        });
      const offset = Number(url.searchParams.get('offset'));
      const subjectType = url.searchParams.get('subjectType') || 'ARTICLE';
      const total = mode === 'empty' ? 0 : 21;
      const data =
        total === 0
          ? []
          : Array.from({ length: offset === 0 ? 20 : 1 }, (_, i) => ({
              id: `test-${i + offset}`,
              subjectType,
              title: `[TEST] Nội dung ${i + offset + 1}`,
              reviewStatus: 'PENDING_REVIEW',
              sourceName: 'Nguồn tổng hợp',
              sourceUrl: 'https://example.invalid',
              submittedBy: null,
              submittedAt: null,
              updatedAt: '2026-12-13T08:05:00Z',
              version: 'a'.repeat(64),
              isSynthetic: true,
            }));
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
  await page.goto('http://127.0.0.1:5184/#expert/review');
  await page.getByText('21 mục chờ duyệt', { exact: true }).waitFor();
  assert.equal(await page.locator('tbody tr').count(), 20);
  await page.getByRole('button', { name: 'Trang sau', exact: true }).click();
  await page.getByText('Trang 2 / 2', { exact: true }).waitFor();
  assert.equal(await page.locator('tbody tr').count(), 1);
  await page.getByLabel('Loại nội dung').selectOption('RULE');
  await page.getByText('Trang 1 / 2', { exact: true }).waitFor();
  assert.deepEqual(queries.at(-1), { subjectType: 'RULE', limit: '20', offset: '0' });
  for (const image of await page.locator('.review-page img').all()) {
    assert.ok(await image.evaluate((img) => img.complete && img.naturalWidth > 0));
  }
  await page.screenshot({ path: `${output}/queue-desktop.png`, fullPage: true });
  mode = 'empty';
  await page.getByRole('button', { name: 'Làm mới', exact: true }).click();
  await page.getByRole('heading', { name: 'Không có nội dung chờ duyệt' }).waitFor();
  mode = 'error';
  await page.getByRole('button', { name: 'Làm mới', exact: true }).click();
  await page.getByRole('alert').waitFor();
  assert.match(await page.getByRole('alert').innerText(), /thử lại/);
  mode = 'loading';
  await page.getByRole('button', { name: 'Thử lại', exact: true }).click();
  await page.getByRole('heading', { name: 'Đang tải hàng đợi…' }).waitFor();
  await page.getByText('21 mục chờ duyệt', { exact: true }).waitFor();
  mode = 'denied';
  await page.getByRole('button', { name: 'Làm mới', exact: true }).click();
  await page.getByText('Bạn không có quyền duyệt nội dung.', { exact: true }).waitFor();
  assert.equal(await page.locator('tbody tr').count(), 0);
  mode = 'ready';
  await page.getByRole('button', { name: 'Làm mới', exact: true }).click();
  await page.getByText('21 mục chờ duyệt', { exact: true }).waitFor();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: `${output}/queue-mobile.png`, fullPage: true });
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  assert.deepEqual(errors, []);
  await writeFile(
    `${output}/report.json`,
    JSON.stringify(
      {
        status: 'PASS',
        browser: browser.version(),
        checks: [
          'queue',
          'pagination',
          'filter resets offset',
          'assets load',
          'empty',
          '503 and retry',
          'loading',
          '403 clears data',
          'mobile overflow',
        ],
        queries,
      },
      null,
      2,
    ),
  );
  console.log('UC124 phase 1 browser checks PASS (mocked API; no backend acceptance).');
} finally {
  await browser?.close();
  await server.close();
}
