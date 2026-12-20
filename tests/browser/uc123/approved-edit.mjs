import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';

const root = fileURLToPath(new URL('../../../', import.meta.url));
const require = createRequire(import.meta.url);
const { chromium } = require(
  process.env.PLAYWRIGHT_CORE_PATH ||
    path.join(root, 'tests/results/uc143-runtime/node_modules/playwright-core'),
);
const output = path.join(root, 'tests/results/uc123-approved-edit-phase2');
await mkdir(output, { recursive: true });
const web = 'http://127.0.0.1:5178';
const report = {
  status: 'FAIL',
  commit: execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim(),
  timestamp: new Date().toISOString(),
  node: process.version,
  checks: [],
  errors: [],
  injectedFailures: [503, 409],
};
let server, browser;
try {
  server = await createServer({
    configFile: false,
    root: path.join(root, 'apps/web'),
    plugins: [
      react(),
      {
        name: 'uc123-api-pacing',
        configureServer(vite) {
          let nextAt = 0;
          vite.middlewares.use((req, _res, next) => {
            if (!req.url?.startsWith('/api/')) return next();
            const at = Math.max(Date.now(), nextAt);
            nextAt = at + 600;
            setTimeout(next, at - Date.now());
          });
        },
      },
    ],
    server: {
      host: '127.0.0.1',
      port: 5178,
      strictPort: true,
      proxy: { '/api': 'http://127.0.0.1:4014' },
    },
  });
  await server.listen();
  browser = await chromium.launch({ channel: 'msedge', headless: true });
  report.browser = browser.version();
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  page.setDefaultTimeout(20000);
  page.on('pageerror', (error) => report.errors.push(error.message));
  const client = context.request;
  async function get(url, expected = 200) {
    const response = await client.get(web + '/api/v1' + url);
    assert.equal(response.status(), expected, `${url}: ${await response.text()}`);
    return expected === 200 ? (await response.json()).data : null;
  }
  async function write(method, url, data, expected = 200) {
    const token = (await get('/csrf')).token;
    const response = await client.fetch(web + '/api/v1' + url, {
      method,
      data,
      headers: { 'X-XSRF-TOKEN': token, Origin: web },
    });
    assert.equal(response.status(), expected, `${method} ${url}: ${await response.text()}`);
    return (await response.json()).data;
  }
  async function review(id, decision, subjectType = 'ARTICLE') {
    const detail = await get(`/knowledge/reviews/${id}?subjectType=${subjectType}`);
    return write('POST', `/knowledge/reviews/${id}/decision`, {
      subjectType,
      decision,
      version: detail.item.version,
      note: '[TEST] TC-15-05',
    });
  }
  const tag = `[TEST] UC123 approved ${Date.now()}`;
  await write('POST', '/accounts/login', {
    email: 'expert@uc123.test',
    password: 'uc123_test_expert_password',
  });
  const original = await write(
    'POST',
    '/knowledge/articles',
    {
      title: tag,
      topic: '[TEST] Chủ đề',
      content: '[TEST] Nội dung gốc',
      sourceName: '[TEST] Nguồn',
      sourceUrl: 'https://example.invalid/approved-edit',
      sourceUpdatedAt: '2026-12-01',
      copyrightNotes: '[TEST]',
    },
    201,
  );
  report.articleId = original.id;
  const id = original.id,
    privatePath = `/knowledge/authoring/articles/${id}`;
  await write('POST', `/knowledge/articles/${id}/submit`, {});
  await review(id, 'APPROVED');
  const approved = await get(privatePath);
  assert.equal(approved.reviewStatus, 'APPROVED');
  const published = await get(`/knowledge/articles/${id}`);
  const writes = [];
  page.on('request', (req) => {
    if (
      ['PATCH', 'POST', 'DELETE'].includes(req.method()) &&
      new URL(req.url()).pathname.startsWith('/api/v1/knowledge/')
    )
      writes.push({ method: req.method(), path: new URL(req.url()).pathname });
  });
  const button = (name) => page.getByRole('button', { name, exact: true });
  const link = (name) => page.getByRole('link', { name, exact: true });
  const title = () => page.getByLabel('Tiêu đề *', { exact: true });
  const detailUrl = web + '/#knowledge?tab=authoring&article=' + id;
  async function edit() {
    await link('Sửa nội dung').click();
    await page.getByRole('heading', { name: 'Sửa bài viết', exact: true }).waitFor();
  }
  await page.goto(web + '/#expert');
  await link('Bài viết & mẫu kế hoạch').click();
  await link('Tạo bài viết').waitFor();
  assert.equal(new URL(page.url()).hash, '#expert/content');
  report.checks.push('Expert menu opens actual authoring workspace after real session check');
  await page.goto(detailUrl);
  await edit();
  assert.equal(await button('Lưu nháp').isDisabled(), true);
  assert.equal(await button('Gửi duyệt').count(), 0);
  // Force the submit event too: disabled button alone must not be the only guard.
  await page.locator('form.article-draft-form').evaluate((form) => form.requestSubmit());
  await title().fill('  ' + tag + '  ');
  assert.equal(await button('Lưu nháp').isDisabled(), true);
  await title().fill(tag + ' hủy');
  await link('Hủy chỉnh sửa').click();
  await link('Sửa nội dung').waitFor();
  assert.equal(writes.length, 0);
  assert.deepEqual(await get(privatePath), approved);
  assert.deepEqual(await get(`/knowledge/articles/${id}`), published);
  report.checks.push(
    'Open, unchanged/trim-only submit and cancel after edits: zero knowledge mutations; published article unchanged',
  );

  await edit();
  await title().fill('');
  await button('Lưu nháp').click();
  await page.getByText('Vui lòng nhập trường này.', { exact: true }).waitFor();
  assert.equal(writes.length, 0);
  await title().fill(tag + ' mới');
  const pattern = '**/api/v1/knowledge/articles/' + id;
  await page.route(pattern, (route) =>
    route.request().method() === 'PATCH'
      ? route.fulfill({
          status: 503,
          json: {
            error: {
              code: 'TEST_UNAVAILABLE',
              message: '[TEST] Lưu tạm thời lỗi',
              requestId: 'test-save-503',
            },
          },
        })
      : route.continue(),
  );
  await button('Lưu nháp').click();
  await page.getByText('Chưa lưu được bài viết', { exact: true }).waitFor();
  assert.equal(await title().inputValue(), tag + ' mới');
  assert.deepEqual(await get(privatePath), approved);
  assert.deepEqual(await get(`/knowledge/articles/${id}`), published);
  await page.screenshot({ path: path.join(output, 'approved-save-error.png'), fullPage: true });
  report.checks.push(
    'Invalid input sends no PATCH; injected save 503 retains input and original approved/public row',
  );
  await page.unroute(pattern);
  await page.route(pattern, (route) =>
    route.request().method() === 'PATCH'
      ? route.fulfill({
          status: 409,
          json: {
            error: {
              code: 'CONTENT_CHANGED',
              message: '[TEST] Conflict',
              requestId: 'test-conflict',
            },
          },
        })
      : route.continue(),
  );
  await button('Lưu nháp').click();
  await page.getByText('Mã yêu cầu: test-conflict', { exact: true }).waitFor();
  assert.equal(await button('Lưu nháp').isDisabled(), true);
  assert.equal(await title().inputValue(), tag + ' mới');
  assert.deepEqual(await get(privatePath), approved);
  await page.unroute(pattern);
  report.checks.push(
    'Injected revision conflict preserves input and blocks repeat writes; real server row unchanged',
  );

  await page.goto(detailUrl);
  await edit();
  await title().fill(tag + ' mới');
  const beforeSave = writes.filter((x) => x.method === 'PATCH').length;
  await button('Lưu nháp').click();
  await page.getByText('Đã lưu nháp', { exact: true }).waitFor();
  const draft = await get(privatePath);
  assert.equal(draft.id, id);
  assert.equal(draft.reviewStatus, 'DRAFT');
  assert.equal(draft.title, tag + ' mới');
  assert.equal(draft.revision, approved.revision + 1);
  assert.equal(draft.verifiedAt, null);
  assert.equal(draft.submittedAt, null);
  assert.equal(draft.submittedBy, null);
  assert.equal(draft.createdAt, approved.createdAt);
  assert.equal(draft.createdBy, approved.createdBy);
  assert.equal(writes.filter((x) => x.method === 'PATCH').length, beforeSave + 1);
  await get(`/knowledge/articles/${id}`, 404);
  report.checks.push(
    'Real UI PATCH preserves ID/creator, increments revision, clears verification/submission, returns DRAFT and public 404',
  );

  // Reopen unchanged draft and submit: no accidental extra PATCH before submit.
  await edit();
  assert.equal(await button('Lưu nháp').isDisabled(), true);
  const beforeSubmit = writes.filter((x) => x.method === 'PATCH').length;
  await button('Gửi duyệt').click();
  await page.getByText('Đã gửi duyệt', { exact: true }).waitFor();
  assert.equal(writes.filter((x) => x.method === 'PATCH').length, beforeSubmit);
  assert.equal((await get(privatePath)).reviewStatus, 'PENDING_REVIEW');
  assert.equal(await link('Sửa nội dung').count(), 0);
  await get(`/knowledge/articles/${id}`, 404);
  await review(id, 'RETURNED');
  await page.reload();
  await link('Sửa nội dung').waitFor();
  await button('Gửi duyệt').click();
  await page.getByText('Đã gửi duyệt', { exact: true }).waitFor();
  await review(id, 'APPROVED');
  await page.reload();
  await link('Sửa nội dung').waitFor();
  assert.equal(await button('Gửi duyệt').count(), 0);
  assert.equal(await button('Xóa bản nháp').count(), 0);
  assert.equal((await get(`/knowledge/articles/${id}`)).title, tag + ' mới');
  await page.screenshot({ path: path.join(output, 'approved-again.png'), fullPage: true });
  report.checks.push(
    'Unchanged draft submits without PATCH; pending stays private; real return/resubmit/approve republishes same ID with new title',
  );
  await page.setViewportSize({ width: 390, height: 844 });
  await edit();
  assert.equal(await button('Lưu nháp').isDisabled(), true);
  assert.equal(await button('Gửi duyệt').count(), 0);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  await page.screenshot({ path: path.join(output, 'approved-edit-mobile.png'), fullPage: true });
  await link('Hủy chỉnh sửa').click();
  report.checks.push(
    'Mobile 390x844 approved editor has no horizontal overflow and retains unchanged-save guard',
  );

  const template = await write(
    'POST',
    '/knowledge/templates',
    {
      title: tag + ' mẫu',
      goal: 'SLEEP',
      summary: '[TEST] Tóm tắt',
      activities: [{ id: 'test-activity', title: '[TEST] Hoạt động' }],
      durationDays: 7,
      notSuitableFor: ['[TEST] Nhóm A'],
      excludedAllergens: [],
      requiresProfile: false,
      applicability: '[TEST] Điều kiện',
      advisory: '[TEST] Lời nhắc',
      sourceName: '[TEST] Nguồn',
      sourceUrl: 'https://example.invalid/approved-edit',
      sourceUpdatedAt: null,
      copyrightNotes: '[TEST]',
    },
    201,
  );
  await write('POST', `/knowledge/templates/${template.id}/submit`, {});
  await review(template.id, 'APPROVED', 'TEMPLATE');
  const templateOriginal = await get(`/knowledge/authoring/templates/${template.id}`);
  await page.goto(web + '/#knowledge?tab=authoring&template=' + template.id + '&action=edit');
  await page.getByRole('heading', { name: 'Chi tiết mẫu kế hoạch', exact: true }).waitFor();
  assert.equal(await link('Sửa nội dung').count(), 0);
  assert.equal(await button('Gửi duyệt').count(), 0);
  assert.equal(await button('Xóa bản nháp').count(), 0);
  assert.equal(await page.locator('form').count(), 0);
  assert.deepEqual(await get(`/knowledge/authoring/templates/${template.id}`), templateOriginal);
  assert.equal(
    writes.some((x) => x.path.includes('/templates/')),
    false,
  );
  report.checks.push(
    'Approved template deep edit route stays read-only: no form, edit, submit, delete or template mutation',
  );
  report.writes = writes;
  assert.deepEqual(report.errors, []);
  report.status = 'PASS';
} catch (error) {
  report.errors.push(error.stack || String(error));
  process.exitCode = 1;
} finally {
  await writeFile(path.join(output, 'results.json'), JSON.stringify(report, null, 2));
  await browser?.close();
  await server?.close();
  console.log(JSON.stringify(report, null, 2));
}
