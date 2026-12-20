import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';
const root = fileURLToPath(new URL('../../../', import.meta.url));
const require = createRequire(import.meta.url);
const { chromium } = require(
  process.env.PLAYWRIGHT_CORE_PATH ||
    path.join(root, 'tests/results/uc143-runtime/node_modules/playwright-core'),
);
const output = path.join(root, 'tests/results/uc123-phase4');
await mkdir(output, { recursive: true });
const server = await createServer({
  configFile: false,
  root: path.join(root, 'apps/web'),
  plugins: [react()],
  server: { host: '127.0.0.1', port: 5179, strictPort: true },
});
await server.listen();
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const report = { status: 'FAIL', mockedApi: true, checks: [], errors: [] };
try {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  page.on('pageerror', (e) => report.errors.push(e.message));
  const base = {
    id: 'same-id',
    title: '[TEST] Nội dung kiểm thử',
    topic: '[TEST] Chủ đề',
    content: '[TEST] Nội dung',
    sourceName: '[TEST] Nguồn',
    sourceUrl: 'https://example.invalid/test',
    sourceUpdatedAt: null,
    verifiedAt: null,
    copyrightNotes: '',
    reviewStatus: 'DRAFT',
    revision: 1,
    createdAt: '2026-12-01T00:00:00Z',
    updatedAt: '2026-12-01T00:00:00Z',
    goal: 'SLEEP',
    summary: '',
    activities: [{ id: 'a', title: '[TEST] Hoạt động' }],
    durationDays: 7,
    notSuitableFor: [],
    excludedAllergens: [],
    requiresProfile: false,
    applicability: '[TEST]',
    advisory: '[TEST]',
  };
  let outcome = { status: 200, code: '' },
    writes = 0;
  let state = { article: { ...base }, template: { ...base } };
  await page.route('**/api/**', async (route) => {
    const req = route.request(),
      url = new URL(req.url()),
      method = req.method(),
      pathname = url.pathname;
    if (pathname.endsWith('/csrf'))
      return route.fulfill({ json: { data: { token: 'test-csrf' } } });
    if (pathname.endsWith('/modules')) return route.fulfill({ json: { data: [] } });
    if (pathname.endsWith('/accounts/me/session'))
      return route.fulfill({ json: { data: { roles: ['CONTENT_EXPERT'], currentTermsAccepted: true } } });
    if (pathname.endsWith('/accounts/me'))
      return route.fulfill({ json: { data: { displayName: '[TEST] Biên tập viên' } } });
    const kind = pathname.includes('/templates') ? 'template' : 'article';
    if (method === 'GET')
      return route.fulfill({
        json: {
          data: /\/authoring\/(articles|templates)$/.test(pathname)
            ? state[kind]
              ? [state[kind]]
              : []
            : state[kind],
        },
      });
    writes++;
    await new Promise((r) => setTimeout(r, 180));
    if (outcome.status === 0) return route.abort();
    if (outcome.status >= 400)
      return route.fulfill({
        status: outcome.status,
        json: {
          error: { code: outcome.code, message: '[TEST] Lỗi thao tác', requestId: 'test-fault' },
        },
      });
    if (method === 'DELETE') {
      state[kind] = null;
      return route.fulfill({ status: 204 });
    }
    state[kind] = { ...state[kind], reviewStatus: 'PENDING_REVIEW', revision: 2 };
    return route.fulfill({ json: { data: state[kind] } });
  });
  async function open(kind = 'article') {
    state = { article: { ...base }, template: { ...base } };
    writes = 0;
    await page.goto(`http://127.0.0.1:5179/#knowledge?tab=authoring&${kind}=same-id`);
    await page.reload();
    await page.getByRole('button', { name: 'Gửi duyệt', exact: true }).waitFor();
  }
  for (const [status, code, blocked] of [
    [400, 'INVALID_INPUT', false],
    [401, 'UNAUTHORIZED', true],
    [403, 'ACCESS_DENIED', true],
    [403, 'CSRF_INVALID', false],
    [404, 'NOT_FOUND', true],
    [409, 'CONTENT_CHANGED', true],
    [409, 'CONTENT_NOT_SUBMITTABLE', true],
    [503, 'UNAVAILABLE', false],
    [0, '', true],
  ]) {
    outcome = { status, code };
    await open();
    await page.getByRole('button', { name: 'Gửi duyệt', exact: true }).click();
    await page.getByText('Chưa gửi được để duyệt', { exact: true }).waitFor();
    assert.equal(
      await page.getByRole('button', { name: 'Gửi duyệt', exact: true }).isDisabled(),
      blocked,
    );
    assert.equal(await page.getByText('Đã gửi duyệt', { exact: true }).count(), 0);
    assert.equal(state.article.reviewStatus, 'DRAFT');
    if (status === 401)
      await page.getByRole('link', { name: 'Đăng nhập lại', exact: true }).waitFor();
    report.checks.push(`submit ${status} ${code}: state unchanged, retry blocked=${blocked}`);
  }
  outcome = { status: 200, code: '' };
  await open();
  await page.getByRole('button', { name: 'Xóa bản nháp', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Xóa bản nháp này?', exact: true });
  await dialog.waitFor();
  await page.keyboard.press('Escape');
  assert.equal(writes, 0);
  await page.getByRole('button', { name: 'Xóa bản nháp', exact: true }).click();
  await dialog.getByRole('button', { name: 'Xác nhận xóa', exact: true }).click();
  await dialog.getByRole('button', { name: 'Đang xóa…', exact: true }).waitFor();
  assert.equal(await dialog.getByRole('button', { name: 'Hủy', exact: true }).isDisabled(), true);
  await page.keyboard.press('Escape');
  assert.equal(await dialog.isVisible(), true);
  await page.getByText('Đã xóa bản nháp', { exact: true }).waitFor();
  assert.equal(writes, 1);
  report.checks.push(
    'Escape cancels before DELETE; while deleting cancel/escape blocked; one DELETE and success after 204',
  );
  outcome = { status: 409, code: 'TEMPLATE_IN_USE' };
  await open('template');
  await page.getByRole('button', { name: 'Xóa bản nháp', exact: true }).click();
  await dialog.getByRole('button', { name: 'Xác nhận xóa', exact: true }).click();
  await dialog
    .getByText('Mẫu kế hoạch đang được một lộ trình sử dụng nên không thể xóa.', { exact: true })
    .waitFor();
  assert.equal(
    await dialog.getByRole('button', { name: 'Xác nhận xóa', exact: true }).isDisabled(),
    true,
  );
  await page.screenshot({ path: path.join(output, 'fault-template-in-use.png'), fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.screenshot({ path: path.join(output, 'fault-mobile-delete.png'), fullPage: true });
  await dialog.getByRole('button', { name: 'Hủy', exact: true }).click();
  report.checks.push('TEMPLATE_IN_USE retains template; dialog mobile no horizontal overflow');
  for (const kind of ['article', 'template']) {
    outcome = { status: 200, code: '' };
    await open(kind);
    await page.getByRole('button', { name: 'Gửi duyệt', exact: true }).click();
    await page.getByText('Đã gửi duyệt', { exact: true }).waitFor();
    assert.equal(await page.getByRole('button', { name: 'Xóa bản nháp', exact: true }).count(), 0);
    report.checks.push(
      `${kind} submit rereads pending status and removes edit/delete/submit actions`,
    );
  }
  assert.deepEqual(report.errors, []);
  report.status = 'PASS';
} catch (error) {
  report.error = error.stack;
  process.exitCode = 1;
} finally {
  await browser.close();
  await server.close();
  await writeFile(path.join(output, 'fault-results.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
}
