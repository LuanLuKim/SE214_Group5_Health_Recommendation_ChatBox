import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { parseEnv } from 'node:util';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';
const require = createRequire(import.meta.url);
const { chromium } = require('../../results/uc143-runtime/node_modules/playwright-core');
// Credentials stay in memory; reports contain only synthetic fixture IDs and outcomes.
const env = { ...parseEnv(await readFile('.env', 'utf8')), ...process.env };
assert.ok(
  env.DEMO_EXPERT_EMAIL && env.DEMO_EXPERT_PASSWORD,
  'Demo expert credentials are required in .env',
);
const output = 'tests/results/uc124-phase2-live';
await mkdir(output, { recursive: true });
const server = await createServer({
  configFile: false,
  root: 'apps/web',
  plugins: [react()],
  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: true,
    proxy: { '/api': 'http://127.0.0.1:4000' },
  },
});
const fixtures = [];
let browser;
try {
  await server.listen();
  browser = await chromium.launch({ channel: 'msedge', headless: true });
  const context = await browser.newContext({
    viewport: { width: 1280, height: 900 },
    timezoneId: 'Asia/Bangkok',
  });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  const errors = [];
  const responses = [];
  page.on('response', (response) => {
    const path = new URL(response.url()).pathname;
    if (path.startsWith('/api/')) responses.push({ path, status: response.status() });
  });
  page.on('pageerror', (error) => errors.push(error.message));
  const origin = 'http://127.0.0.1:5173';
  await page.goto(`${origin}/#login`);
  await page.getByLabel('Email', { exact: true }).fill(env.DEMO_EXPERT_EMAIL);
  await page.locator('#login-password').fill(env.DEMO_EXPERT_PASSWORD);
  const loginResponsePromise = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname === '/api/v1/accounts/login' &&
      response.request().method() === 'POST',
  );
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  const loginResponse = await loginResponsePromise;
  assert.equal(loginResponse.status(), 200, `Demo login HTTP ${loginResponse.status()}`);
  try {
    await page.waitForFunction(() => window.location.hash !== '#login');
  } catch {
    console.log(
      JSON.stringify({
        responses,
        alerts: await page.getByRole('alert').allTextContents(),
        cookies: (await context.cookies()).map(({ name, secure, domain, path }) => ({
          name,
          secure,
          domain,
          path,
        })),
      }),
    );
    throw new Error('Login session did not reach workspace');
  }
  const api = async (method, path, body, expected = 200) => {
    const headers = {};
    if (method !== 'GET') {
      const csrf = await context.request.get(`${origin}/api/v1/csrf`);
      assert.equal(csrf.status(), 200);
      headers['X-XSRF-TOKEN'] = (await csrf.json()).data.token;
    }
    const response = await context.request.fetch(`${origin}/api/v1${path}`, {
      method,
      headers,
      ...(body !== undefined ? { data: body } : {}),
    });
    assert.equal(
      response.status(),
      expected,
      `${method} ${path}: unexpected HTTP ${response.status()}`,
    );
    return (await response.json()).data;
  };
  const run = Date.now();
  async function fixture(type, label) {
    const path = type === 'ARTICLE' ? 'articles' : 'templates';
    const common = {
      title: `[TEST] UC124 phase2 ${run} ${label}`,
      sourceName: '[TEST] Nguồn kiểm thử UC124',
      sourceUrl: 'https://example.invalid/uc124',
      sourceUpdatedAt: '2026-12-14',
      copyrightNotes: 'Dữ liệu tổng hợp phục vụ kiểm thử giao diện.',
    };
    const body =
      type === 'ARTICLE'
        ? {
            ...common,
            topic: 'Kiểm thử giao diện',
            content:
              '[TEST] Bài viết tổng hợp kiểm tra quyết định UC-17. Không phải hướng dẫn sức khỏe.',
          }
        : {
            ...common,
            goal: 'SLEEP',
            summary: '[TEST] Mẫu kế hoạch kiểm thử',
            activities: [
              {
                id: 'test',
                title: '[TEST] Hoạt động thử',
                description: 'Không phải khuyến nghị sức khỏe.',
              },
            ],
            durationDays: 7,
            notSuitableFor: [],
            excludedAllergens: [],
            requiresProfile: false,
            applicability: '[TEST] Chỉ dùng cho kiểm thử',
            advisory: '[TEST] Không áp dụng thực tế.',
          };
    const created = await api('POST', `/knowledge/${path}`, body, 201);
    fixtures.push({ id: created.id, type, title: common.title, status: 'DRAFT' });
    await api('POST', `/knowledge/${path}/${created.id}/submit`, {});
    fixtures.at(-1).status = 'PENDING_REVIEW';
    return fixtures.at(-1);
  }
  const article = await fixture('ARTICLE', 'approve');
  const template = await fixture('TEMPLATE', 'return');
  const stale = await fixture('ARTICLE', 'concurrent');
  const detailHref = (fixture) =>
    `${origin}/#expert/review?${new URLSearchParams({ id: fixture.id, subjectType: fixture.type })}`;
  await page.goto(detailHref(article));
  await page.getByRole('heading', { name: article.title, exact: true }).waitFor();
  await page.screenshot({ path: `${output}/article-before.png`, fullPage: true });
  await page.getByRole('button', { name: 'Phê duyệt', exact: true }).click();
  await page.getByRole('button', { name: 'Xác nhận phê duyệt', exact: true }).click();
  await page.getByText('Đã phê duyệt nội dung.', { exact: true }).waitFor();
  const approved = await api('GET', `/knowledge/authoring/articles/${article.id}`);
  assert.equal(approved.reviewStatus, 'APPROVED');
  assert.ok(approved.verifiedAt);
  article.status = approved.reviewStatus;
  const published = await api('GET', `/knowledge/articles/${article.id}`);
  assert.equal(published.id, article.id);
  await page.goto(detailHref(template));
  await page.getByRole('heading', { name: template.title, exact: true }).waitFor();
  await page.getByRole('button', { name: 'Trả lại chỉnh sửa', exact: true }).click();
  await page.getByRole('button', { name: 'Xác nhận trả lại', exact: true }).click();
  await page.getByRole('alert').waitFor();
  await page.getByLabel('Lý do trả lại (bắt buộc)').fill('[TEST] Cần sửa mô tả hoạt động.');
  await page.getByRole('button', { name: 'Xác nhận trả lại', exact: true }).click();
  await page.getByText('Đã trả lại nội dung để chỉnh sửa.', { exact: true }).waitFor();
  const returned = await api('GET', `/knowledge/authoring/templates/${template.id}`);
  assert.equal(returned.reviewStatus, 'RETURNED');
  assert.equal(returned.verifiedAt, null);
  template.status = returned.reviewStatus;
  await page.goto(detailHref(stale));
  await page.getByRole('heading', { name: stale.title, exact: true }).waitFor();
  const detail = await api('GET', `/knowledge/reviews/${stale.id}?subjectType=ARTICLE`);
  await api('POST', `/knowledge/reviews/${stale.id}/decision`, {
    subjectType: 'ARTICLE',
    decision: 'RETURNED',
    version: detail.item.version,
    note: '[TEST] Mô phỏng chuyên gia khác đã xử lý.',
  });
  stale.status = 'RETURNED';
  await page.getByRole('button', { name: 'Phê duyệt', exact: true }).click();
  await page.getByRole('button', { name: 'Xác nhận phê duyệt', exact: true }).click();
  await page
    .getByText('Nội dung đã thay đổi hoặc đã được xử lý. Tải lại chi tiết trước khi quyết định.', {
      exact: true,
    })
    .waitFor();
  await page.screenshot({ path: `${output}/conflict.png`, fullPage: true });
  await page.getByRole('button', { name: 'Tải lại chi tiết', exact: true }).click();
  await page
    .getByText('Mục không tồn tại hoặc không còn chờ duyệt. Vui lòng về hàng đợi.', { exact: true })
    .waitFor();
  for (const type of ['ARTICLE', 'TEMPLATE']) {
    const queue = await api('GET', `/knowledge/reviews?subjectType=${type}&limit=100&offset=0`);
    assert.ok(queue.every((item) => !fixtures.some((fixture) => fixture.id === item.id)));
  }
  assert.deepEqual(errors, []);
  await writeFile(
    `${output}/report.json`,
    JSON.stringify(
      {
        status: 'PASS',
        at: new Date().toISOString(),
        backend: 'http://127.0.0.1:4000',
        browser: browser.version(),
        fixtures,
        checks: [
          'real login',
          'ARTICLE approval in UI',
          'APPROVED readback and verifiedAt',
          'UC10 public detail',
          'TEMPLATE return required note',
          'RETURNED readback',
          'real concurrent decision 409',
          'reload 404',
          'processed fixtures absent from queue',
        ],
      },
      null,
      2,
    ),
  );
  console.log('UC124 phase 2 LIVE checks PASS. Synthetic fixtures retained; see local report.');
} catch (error) {
  await writeFile(`${output}/fixtures.json`, JSON.stringify(fixtures, null, 2));
  throw error;
} finally {
  await browser?.close();
  await server.close();
}
