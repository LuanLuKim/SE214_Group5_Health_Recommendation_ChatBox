import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { parseEnv } from 'node:util';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';
const require = createRequire(import.meta.url),
  { chromium } = require('../../results/uc143-runtime/node_modules/playwright-core');
const env = { ...parseEnv(await readFile('.env', 'utf8')), ...process.env };
assert.ok(env.DEMO_EXPERT_EMAIL && env.DEMO_EXPERT_PASSWORD, 'Demo expert credentials required');
const output = 'tests/results/uc124-phase4-live';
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
let browser;
const fixtures = [];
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
  page.on('pageerror', (err) => errors.push(err.message));
  const origin = 'http://127.0.0.1:5173';
  await page.goto(`${origin}/#login`);
  await page.getByLabel('Email', { exact: true }).fill(env.DEMO_EXPERT_EMAIL);
  await page.locator('#login-password').fill(env.DEMO_EXPERT_PASSWORD);
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await page.waitForFunction(() => location.hash !== '#login');
  async function read(path, expected = 200) {
    const response = await context.request.get(`${origin}/api/v1${path}`);
    assert.equal(response.status(), expected, `GET ${path}: HTTP ${response.status()}`);
    return (await response.json()).data;
  }
  const session = await read('/accounts/me/session');
  const beforeQueue = await read('/knowledge/reviews?limit=100');
  await page.goto(`${origin}/#expert/review?tab=agent-checks`);
  await page.getByRole('button', { name: 'Ghi kiểm định mới', exact: true }).waitFor();
  const run = Date.now();
  for (const [index, verdict] of ['PASS', 'FAIL'].entries()) {
    await page.getByRole('button', { name: 'Ghi kiểm định mới', exact: true }).click();
    const question = `[TEST] UC124 phase4 ${run} ${verdict}`;
    await page.getByLabel('Câu hỏi (bắt buộc, tối đa 4000 ký tự)').fill(question);
    await page
      .getByLabel('Câu trả lời (bắt buộc, tối đa 12000 ký tự)')
      .fill('[TEST] Cau tra loi tong hop de kiem thu giao dien, khong phai khuyen nghi suc khoe.');
    await page.getByLabel('Kết luận', { exact: true }).selectOption(verdict);
    if (index === 0) {
      await page.getByRole('button', { name: 'Thêm nguồn', exact: true }).click();
      await page.getByLabel('Tên nguồn 1', { exact: true }).fill('[TEST] Nguon tong hop');
      await page
        .getByLabel('URL nguồn 1', { exact: true })
        .fill('https://example.invalid/uc124-phase4');
    } else await page.getByLabel('Nhóm lỗi', { exact: true }).selectOption('CONTENT');
    await page
      .getByLabel('Ghi chú (tối đa 3000 ký tự)')
      .fill(
        index === 0
          ? '[TEST] Ca dat theo ket luan thu cong.'
          : '[TEST] Ca khong dat do thieu nguon.',
      );
    const postPromise = page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname.endsWith('/knowledge/agent-checks') &&
        response.request().method() === 'POST',
    );
    await page.getByRole('button', { name: 'Lưu kết quả kiểm định', exact: true }).click();
    const response = await postPromise;
    assert.equal(response.status(), 201);
    const created = (await response.json()).data;
    fixtures.push({ id: created.id, question, verdict });
    await page.getByText('Đã lưu và đọc lại kết quả kiểm định.', { exact: true }).waitFor();
    const item = await read(`/knowledge/agent-checks/${created.id}`);
    assert.equal(item.question, question);
    assert.equal(item.verdict, verdict);
    assert.equal(item.reviewerId, session.id);
    assert.ok(Number.isFinite(Date.parse(item.reviewedAt)));
    assert.equal(item.errorCategory, index === 0 ? null : 'CONTENT');
    assert.equal(item.references.length, index === 0 ? 1 : 0);
    await page.screenshot({ path: `${output}/${verdict.toLowerCase()}.png`, fullPage: true });
    await page.getByRole('button', { name: '← Về danh sách kiểm định', exact: true }).click();
    await page.getByRole('button', { name: 'Ghi kiểm định mới', exact: true }).waitFor();
  }
  const failItems = await read(
    '/knowledge/agent-checks?verdict=FAIL&errorCategory=CONTENT&limit=100',
  );
  assert.ok(failItems.some((item) => item.id === fixtures[1].id));
  assert.ok(failItems.every((item) => item.verdict === 'FAIL' && item.errorCategory === 'CONTENT'));
  await page.getByLabel('Lọc kết luận').selectOption('FAIL');
  await page.getByLabel('Lọc nhóm lỗi').selectOption('CONTENT');
  await page.getByRole('button', { name: 'Áp dụng bộ lọc' }).click();
  await page.getByText(fixtures[1].question, { exact: true }).waitFor();
  await page
    .getByRole('row')
    .filter({ hasText: fixtures[1].question })
    .getByRole('button', { name: 'Xem chi tiết →' })
    .click();
  await page.getByRole('heading', { name: 'Kết quả kiểm định', exact: true }).waitFor();
  await page.getByText('Không có nguồn tham chiếu', { exact: true }).waitFor();
  assert.equal(await page.getByRole('button', { name: /Sửa|Xóa/ }).count(), 0);
  const afterQueue = await read('/knowledge/reviews?limit=100');
  assert.deepEqual(
    afterQueue.map(({ id, subjectType, version }) => ({ id, subjectType, version })),
    beforeQueue.map(({ id, subjectType, version }) => ({ id, subjectType, version })),
  );
  await read('/knowledge/agent-checks/00000000-0000-4000-8000-000000000000', 404);
  const anonymous = await browser.newContext();
  const unauthorized = await anonymous.request.get(`${origin}/api/v1/knowledge/agent-checks`);
  assert.equal(unauthorized.status(), 401);
  await anonymous.close();
  assert.deepEqual(errors, []);
  await writeFile(
    `${output}/report.json`,
    JSON.stringify(
      {
        status: 'PASS',
        at: new Date().toISOString(),
        fixtures,
        checks: [
          'real login and CSRF',
          'UI PASS with reference',
          'UI FAIL with no references',
          'GET detail readback',
          'reviewer/time from session/server',
          'filter FAIL/CONTENT',
          'read-only detail',
          'PASS leaves queue and versions unchanged',
          '404 missing record',
          '401 anonymous',
        ],
      },
      null,
      2,
    ),
  );
  console.log('UC124 phase 4 LIVE checks PASS; two synthetic manual checks retained.');
} finally {
  await writeFile(`${output}/fixtures.json`, JSON.stringify(fixtures, null, 2));
  await browser?.close();
  await server.close();
}
