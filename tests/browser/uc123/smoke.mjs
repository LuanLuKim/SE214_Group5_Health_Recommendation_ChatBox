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
const output = path.join(root, 'tests/results/uc123-phase4');
await mkdir(output, { recursive: true });
const web = 'http://127.0.0.1:5178';
const report = {
  status: 'FAIL',
  commit: execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim(),
  timestamp: new Date().toISOString(),
  node: process.version,
  checks: [],
  errors: [],
};
const tag = `[TEST] UC123 ${Date.now()}`;
const articleInput = {
  title: `${tag} bài`,
  topic: '[TEST] Chủ đề',
  content: '[TEST] Nội dung kiểm thử, không phải hướng dẫn sức khỏe.',
  sourceName: '[TEST] Nguồn',
  sourceUrl: 'https://example.invalid/uc123',
  sourceUpdatedAt: null,
  copyrightNotes: '[TEST] Dữ liệu giả lập',
};
const templateInput = {
  title: `${tag} mẫu`,
  goal: 'SLEEP',
  summary: '[TEST] Tóm tắt',
  activities: [{ id: 'test-activity', title: '[TEST] Hoạt động' }],
  durationDays: 7,
  notSuitableFor: ['[TEST] Nhóm A'],
  excludedAllergens: ['[TEST] Dị ứng A'],
  requiresProfile: false,
  applicability: '[TEST] Điều kiện',
  advisory: '[TEST] Lời nhắc',
  sourceName: articleInput.sourceName,
  sourceUrl: articleInput.sourceUrl,
  sourceUpdatedAt: null,
  copyrightNotes: '[TEST]',
};
let server, browser;
try {
  server = await createServer({
    configFile: false,
    root: path.join(root, 'apps/web'),
    plugins: [
      react(),
      {
        name: 'uc123-request-pacing',
        configureServer(vite) {
          let nextRequestAt = 0;
          vite.middlewares.use((req, _res, next) => {
            if (!req.url?.startsWith('/api/')) return next();
            const scheduled = Math.max(Date.now(), nextRequestAt);
            nextRequestAt = scheduled + 600; // At most 100 API requests/minute; API.md allows 120/IP.
            setTimeout(next, scheduled - Date.now());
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
  const context = await browser.newContext({
    viewport: { width: 1280, height: 900 },
    timezoneId: 'Asia/Bangkok',
  });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  page.on('pageerror', (error) => report.errors.push(error.message));
  await page.goto(web + '/#knowledge?tab=authoring');
  await page.getByRole('heading', { name: 'Cần đăng nhập', exact: true }).waitFor();
  const request = context.request;
  async function get(url, status = 200) {
    const response = await request.get(web + '/api/v1' + url);
    assert.equal(response.status(), status, url);
    return status === 200 ? (await response.json()).data : null;
  }
  async function write(method, url, data, expected = 200, client = request) {
    const csrf = (await (await client.get(web + '/api/v1/csrf')).json()).data.token;
    const response = await client.fetch(web + '/api/v1' + url, {
      method,
      ...(data === undefined ? {} : { data }),
      headers: { 'X-XSRF-TOKEN': csrf, Origin: web },
    });
    assert.equal(response.status(), expected, `${method} ${url}: ${await response.text()}`);
    return expected === 204 ? null : (await response.json()).data;
  }
  await write('POST', '/accounts/login', {
    email: 'expert@uc123.test',
    password: 'uc123_test_expert_password',
  });
  await page.reload();
  await page.getByRole('link', { name: 'Tạo bài viết', exact: true }).waitFor();
  let creates = 0,
    firstSubmit = true;
  page.on('request', (req) => {
    if (req.method() === 'POST' && new URL(req.url()).pathname === '/api/v1/knowledge/articles')
      creates++;
  });
  // Only this transient submit failure is injected. Saves, retries and all other flows hit PostgreSQL.
  await page.route('**/api/v1/knowledge/articles/*/submit', async (route) => {
    if (firstSubmit) {
      firstSubmit = false;
      return route.fulfill({
        status: 503,
        json: {
          error: {
            code: 'TEST_UNAVAILABLE',
            message: '[TEST] Lỗi gửi tạm thời',
            requestId: 'test-submit-retry',
          },
        },
      });
    }
    await route.continue();
  });
  await page.getByRole('link', { name: 'Tạo bài viết', exact: true }).click();
  for (const [label, key] of [
    ['Tiêu đề *', 'title'],
    ['Chủ đề *', 'topic'],
    ['Nội dung bài viết *', 'content'],
    ['Tên nguồn *', 'sourceName'],
    ['Liên kết nguồn *', 'sourceUrl'],
  ])
    await page.getByLabel(label, { exact: true }).fill(articleInput[key]);
  await page.getByRole('button', { name: 'Gửi duyệt', exact: true }).click();
  await page.getByText('Chưa gửi được để duyệt', { exact: true }).waitFor();
  assert.equal(creates, 1);
  assert.equal(
    await page.getByLabel('Tiêu đề *', { exact: true }).inputValue(),
    articleInput.title,
  );
  await page.screenshot({ path: path.join(output, 'article-submit-error.png'), fullPage: true });
  await page.getByRole('button', { name: 'Gửi duyệt', exact: true }).click();
  await page.getByText('Đã gửi duyệt', { exact: true }).waitFor();
  assert.equal(creates, 1);
  const articleId = new URL(page.url()).hash.match(/article=([^&]+)/)[1];
  assert.equal(
    (await get(`/knowledge/authoring/articles/${articleId}`)).reviewStatus,
    'PENDING_REVIEW',
  );
  await get(`/knowledge/articles/${articleId}`, 404);
  await page.screenshot({ path: path.join(output, 'article-pending.png'), fullPage: true });
  report.checks.push(
    'Article create -> saved draft -> injected submit 503 -> retry without duplicate -> pending read from real API; pending private',
  );
  async function review(id, subjectType, decision) {
    const detail = await get(`/knowledge/reviews/${id}?subjectType=${subjectType}`);
    return write('POST', `/knowledge/reviews/${id}/decision`, {
      subjectType,
      decision,
      version: detail.item.version,
      note: '[TEST] Quyết định phục vụ kiểm thử',
    });
  }
  await review(articleId, 'ARTICLE', 'RETURNED');
  await page.reload();
  await page.getByRole('link', { name: 'Sửa nội dung', exact: true }).click();
  await page.getByLabel('Tiêu đề *', { exact: true }).fill(articleInput.title + ' sửa');
  await page.getByRole('button', { name: 'Gửi duyệt', exact: true }).click();
  await page.getByText('Đã gửi duyệt', { exact: true }).waitFor();
  await review(articleId, 'ARTICLE', 'APPROVED');
  await page.reload();
  await page.getByRole('heading', { name: 'Chi tiết bài viết', exact: true }).waitFor();
  assert.equal(await page.getByRole('button', { name: 'Gửi duyệt', exact: true }).count(), 0);
  assert.equal(await page.getByRole('button', { name: 'Xóa bản nháp', exact: true }).count(), 0);
  assert.equal((await get(`/knowledge/articles/${articleId}`)).title, articleInput.title + ' sửa');
  report.checks.push(
    'UC-17 real return -> edit/resubmit -> approve -> public UC-10 and locked authoring actions',
  );
  const draft = await write(
    'POST',
    '/knowledge/articles',
    { ...articleInput, title: tag + ' xóa' },
    201,
  );
  await page.goto(web + '/#knowledge?tab=authoring&article=' + draft.id);
  await page.getByRole('button', { name: 'Xóa bản nháp', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Xóa bản nháp này?', exact: true });
  await dialog.waitFor();
  assert.equal(
    await dialog
      .getByRole('button', { name: 'Hủy', exact: true })
      .evaluate((node) => node === document.activeElement),
    true,
  );
  await page.screenshot({ path: path.join(output, 'delete-confirmation.png'), fullPage: true });
  await dialog.getByRole('button', { name: 'Hủy', exact: true }).click();
  await get('/knowledge/authoring/articles/' + draft.id);
  await page.getByRole('button', { name: 'Xóa bản nháp', exact: true }).click();
  await dialog.getByRole('button', { name: 'Xác nhận xóa', exact: true }).click();
  await page.getByText('Đã xóa bản nháp', { exact: true }).waitFor();
  await get('/knowledge/authoring/articles/' + draft.id, 404);
  await page.screenshot({ path: path.join(output, 'delete-success.png'), fullPage: true });
  report.checks.push(
    'Article delete modal focuses cancel, cancel keeps database row; confirmed 204 deletes then list success',
  );
  await page.getByRole('link', { name: 'Tạo mẫu kế hoạch', exact: true }).click();
  for (const [label, value] of [
    ['Tiêu đề *', templateInput.title],
    ['Thời lượng (ngày) *', '7'],
    ['Điều kiện áp dụng *', templateInput.applicability],
    ['Lời nhắc hỏi ý kiến nhân viên y tế *', templateInput.advisory],
    ['Tên nguồn *', templateInput.sourceName],
    ['Liên kết nguồn *', templateInput.sourceUrl],
  ])
    await page.getByLabel(label, { exact: true }).fill(value);
  await page.getByLabel('Mục tiêu *', { exact: true }).selectOption('SLEEP');
  await page.getByRole('button', { name: 'Thêm hoạt động', exact: true }).click();
  await page.getByLabel('Tên hoạt động *', { exact: true }).fill('[TEST] Hoạt động');
  await page.getByRole('button', { name: 'Gửi duyệt', exact: true }).click();
  await page.getByText('Đã gửi duyệt', { exact: true }).waitFor();
  const templateId = new URL(page.url()).hash.match(/template=([^&]+)/)[1];
  assert.equal(
    (await get('/knowledge/authoring/templates/' + templateId)).reviewStatus,
    'PENDING_REVIEW',
  );
  await review(templateId, 'TEMPLATE', 'RETURNED');
  await page.reload();
  await page.getByRole('button', { name: 'Gửi duyệt', exact: true }).click();
  await page.getByText('Đã gửi duyệt', { exact: true }).waitFor();
  await review(templateId, 'TEMPLATE', 'APPROVED');
  await page.reload();
  assert.equal(
    (await get('/knowledge/authoring/templates/' + templateId)).reviewStatus,
    'APPROVED',
  );
  const userContext = await browser.newContext();
  await write(
    'POST',
    '/accounts/login',
    { email: 'user@uc123.test', password: 'uc123_test_user_password' },
    200,
    userContext.request,
  );
  const userTemplates = await (
    await userContext.request.get(web + '/api/v1/lifestyle/templates')
  ).json();
  assert.ok(userTemplates.data.templates.some((item) => item.id === templateId));
  const forbidden = await userContext.request.get(web + '/api/v1/knowledge/authoring/templates');
  assert.equal(forbidden.status(), 403);
  const deniedTitle = tag + ' không đủ quyền';
  await write(
    'POST',
    '/knowledge/articles',
    { ...articleInput, title: deniedTitle },
    403,
    userContext.request,
  );
  assert.ok(
    !(await get('/knowledge/authoring/articles')).some((item) => item.title === deniedTitle),
  );
  report.checks.push(
    'Template form save/submit -> real review return -> detail resubmit -> approve -> selectable in UC-12; USER denied authoring',
  );
  const blocked = await write(
    'POST',
    '/knowledge/templates',
    { ...templateInput, title: tag + ' đang dùng' },
    201,
  );
  const invalid = await write(
    'POST',
    '/knowledge/templates',
    { ...templateInput, title: tag + ' mẫu cũ' },
    201,
  );
  // Test-only corruption/in-use fixtures are confined to the isolated uc123 database.
  const sql = `UPDATE lifestyle.templates SET applicability='' WHERE id='${invalid.id}'; INSERT INTO lifestyle.plans(id,user_id,template_id,started_on) SELECT gen_random_uuid(),id,'${blocked.id}',current_date FROM accounts.users WHERE email='user@uc123.test' ON CONFLICT(user_id) WHERE ended_on IS NULL DO UPDATE SET template_id=excluded.template_id;`;
  execFileSync(
    'docker',
    [
      'compose',
      '-f',
      'tests/browser/uc123/compose.yaml',
      'exec',
      '-T',
      'db',
      'psql',
      '-U',
      'uc123',
      '-d',
      'uc123',
      '-v',
      'ON_ERROR_STOP=1',
      '-c',
      sql,
    ],
    { cwd: root, stdio: 'pipe' },
  );
  await page.goto(web + '/#knowledge?tab=authoring&template=' + invalid.id);
  await page.getByRole('button', { name: 'Gửi duyệt', exact: true }).click();
  await page.getByText('Chưa gửi được để duyệt', { exact: true }).waitFor();
  assert.equal((await get('/knowledge/authoring/templates/' + invalid.id)).reviewStatus, 'DRAFT');
  await write('PATCH', '/knowledge/templates/' + invalid.id, {
    applicability: '[TEST] Đã bổ sung',
  });
  await write('POST', '/knowledge/templates/' + invalid.id + '/submit', {});
  await review(invalid.id, 'TEMPLATE', 'RETURNED');
  await page.goto(web + '/#knowledge?tab=authoring&template=' + blocked.id);
  await page.getByRole('button', { name: 'Xóa bản nháp', exact: true }).click();
  await dialog.getByRole('button', { name: 'Xác nhận xóa', exact: true }).click();
  await dialog
    .getByText('Mẫu kế hoạch đang được một lộ trình sử dụng nên không thể xóa.', { exact: true })
    .waitFor();
  await page.screenshot({ path: path.join(output, 'template-in-use.png'), fullPage: true });
  await get('/knowledge/authoring/templates/' + blocked.id);
  await page.setViewportSize({ width: 390, height: 844 });
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.screenshot({ path: path.join(output, 'mobile-delete-error.png'), fullPage: true });
  await dialog.getByRole('button', { name: 'Hủy', exact: true }).click();
  await page.goto(web + '/#knowledge?tab=authoring&template=' + invalid.id);
  await page.getByRole('button', { name: 'Xóa bản nháp', exact: true }).click();
  await dialog.getByRole('button', { name: 'Xác nhận xóa', exact: true }).click();
  await page.getByText('Đã xóa bản nháp', { exact: true }).waitFor();
  await get('/knowledge/authoring/templates/' + invalid.id, 404);
  report.checks.push(
    'Real INVALID_INPUT keeps draft; TEMPLATE_IN_USE keeps row; mobile dialog no overflow; RETURNED template deletes 204',
  );
  assert.deepEqual(report.errors, []);
  report.status = 'PASS';
  await userContext.close();
} catch (error) {
  report.error = error.stack;
  process.exitCode = 1;
} finally {
  await browser?.close();
  await server?.close();
  await writeFile(path.join(output, 'results.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
}
