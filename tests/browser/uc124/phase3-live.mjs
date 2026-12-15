import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { parseEnv } from 'node:util';
import { execFileSync } from 'node:child_process';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';
const require = createRequire(import.meta.url);
const { chromium } = require('../../results/uc143-runtime/node_modules/playwright-core');
const env = { ...parseEnv(await readFile('.env', 'utf8')), ...process.env };
assert.ok(env.DEMO_EXPERT_EMAIL && env.DEMO_EXPERT_PASSWORD, 'Demo expert credentials required');
const output = 'tests/results/uc124-phase3-live';
await mkdir(output, { recursive: true });
const reason = `[TEST] UC124 phase3 ${Date.now()}`;
const fixtures = ['shared', 'no-share', 'concurrent'].map((kind) => ({
  id: randomUUID(),
  kind,
  status: 'OPEN',
}));
function sql(input) {
  return execFileSync(
    'docker',
    [
      'compose',
      'exec',
      '-T',
      'db',
      'sh',
      '-c',
      'exec psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -v ON_ERROR_STOP=1 -t -A',
    ],
    { input, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] },
  ).trim();
}
// Synthetic anonymous snapshots only; no user/session/message rows or health data.
const rows = fixtures.map(
  (item) =>
    `('${item.id}', '${reason}', '[TEST] Ghi chu nguoi gui a.b@example.invalid 0912 345 678', ${item.kind === 'no-share' ? 'NULL, NULL' : "'[TEST] Cau hoi a.b@example.invalid', '[TEST] Cau tra loi 0912 345 678'"}, 'OPEN')`,
);
sql(
  `INSERT INTO chat.feedback (id, reason, note, shared_question, shared_answer, status) VALUES ${rows.join(',')};`,
);
await writeFile(`${output}/fixtures.json`, JSON.stringify({ reason, fixtures }, null, 2));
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
  async function api(method, path, body, expected = 200) {
    const headers = {};
    if (method !== 'GET') {
      const response = await context.request.get(`${origin}/api/v1/csrf`);
      headers['X-XSRF-TOKEN'] = (await response.json()).data.token;
    }
    const response = await context.request.fetch(`${origin}/api/v1${path}`, {
      method,
      headers,
      ...(body === undefined ? {} : { data: body }),
    });
    assert.equal(response.status(), expected, `${method} ${path}: HTTP ${response.status()}`);
    return (await response.json()).data;
  }
  const listPath = (status) =>
    `/knowledge/feedback?${new URLSearchParams({ reason, status, limit: '100' })}`;
  const open = await api('GET', listPath('OPEN'));
  assert.equal(open.length, 3);
  for (const item of open) {
    assert.deepEqual(
      Object.keys(item).sort(),
      [
        'id',
        'reason',
        'note',
        'sharedQuestion',
        'sharedAnswer',
        'status',
        'createdAt',
        'resolvedAt',
      ].sort(),
    );
    assert.ok(!JSON.stringify(item).includes('a.b@example.invalid'));
    assert.ok(!JSON.stringify(item).includes('0912 345 678'));
  }
  const unshared = open.find((item) => item.id === fixtures[1].id);
  assert.equal(unshared.sharedQuestion, null);
  assert.equal(unshared.sharedAnswer, null);
  await page.goto(`${origin}/#expert/review?tab=feedback`);
  await page.getByLabel('Lý do', { exact: true }).fill(reason);
  await page.getByRole('button', { name: 'Áp dụng bộ lọc' }).click();
  await page.getByText('3 phản hồi', { exact: true }).waitFor();
  await page.screenshot({ path: `${output}/list.png`, fullPage: true });
  // The snapshots are sorted by creation time/id, so locate via attachment/known row ID in the API order.
  const firstIndex = open.findIndex((item) => item.id === fixtures[0].id);
  await page.getByRole('button', { name: 'Xem chi tiết →' }).nth(firstIndex).click();
  await page.getByRole('heading', { name: 'Chi tiết phản hồi', exact: true }).waitFor();
  assert.ok(!(await page.locator('.review-detail').innerText()).includes('a.b@example.invalid'));
  await page.getByRole('button', { name: 'Đánh dấu đã xử lý', exact: true }).click();
  await page.getByRole('alert').waitFor();
  await page
    .getByLabel('Ghi chú hành động (bắt buộc)')
    .fill('[TEST] Nguyen nhan va huong xu ly a.b@example.invalid 0912 345 678');
  await page.getByRole('button', { name: 'Đánh dấu đã xử lý', exact: true }).click();
  await page.getByText('Đã ghi nhận xử lý phản hồi.', { exact: true }).waitFor();
  fixtures[0].status = 'RESOLVED';
  assert.ok(!(await page.locator('.review-detail').innerText()).includes('a.b@example.invalid'));
  assert.ok(!(await page.locator('.review-detail').innerText()).includes('0912 345 678'));
  await page.screenshot({ path: `${output}/resolved.png`, fullPage: true });
  await page.getByRole('button', { name: '← Về danh sách phản hồi', exact: true }).click();
  await page.getByText('2 phản hồi', { exact: true }).waitFor();
  const remaining = await api('GET', listPath('OPEN'));
  const noShareIndex = remaining.findIndex((item) => item.id === fixtures[1].id);
  await page.getByRole('button', { name: 'Xem chi tiết →' }).nth(noShareIndex).click();
  await page.getByText('Không có cặp hỏi–đáp được chia sẻ.', { exact: true }).waitFor();
  await page.getByRole('button', { name: '← Về danh sách phản hồi', exact: true }).click();
  await page.getByText('2 phản hồi', { exact: true }).waitFor();
  await page
    .getByRole('button', { name: 'Xem chi tiết →' })
    .nth(remaining.findIndex((item) => item.id === fixtures[2].id))
    .click();
  await api('PATCH', `/knowledge/feedback/${fixtures[2].id}`, {
    status: 'RESOLVED',
    note: '[TEST] Chuyen gia khac da xu ly',
  });
  fixtures[2].status = 'RESOLVED';
  await page.getByLabel('Ghi chú hành động (bắt buộc)').fill('[TEST] Mo phong xu ly trung');
  await page.getByRole('button', { name: 'Đánh dấu đã xử lý', exact: true }).click();
  await page
    .getByText('Phản hồi không còn tồn tại hoặc đã được xử lý.', { exact: false })
    .waitFor();
  assert.ok(
    await page.getByRole('button', { name: 'Đánh dấu đã xử lý', exact: true }).isDisabled(),
  );
  await page.getByRole('button', { name: 'Về danh sách và tải lại', exact: true }).click();
  await page.getByText('1 phản hồi', { exact: true }).waitFor();
  await page.getByLabel('Trạng thái', { exact: true }).selectOption('RESOLVED');
  await page.getByRole('button', { name: 'Áp dụng bộ lọc' }).click();
  await page.getByText('2 phản hồi', { exact: true }).waitFor();
  const resolved = await api('GET', listPath('RESOLVED'));
  assert.equal(resolved.length, 2);
  assert.equal(
    resolved.find((item) => item.id === fixtures[0].id).note,
    open.find((item) => item.id === fixtures[0].id).note,
  );
  const count = sql(
    `SELECT count(*) FROM knowledge.review_events WHERE subject_type='FEEDBACK' AND subject_id IN ('${fixtures[0].id}', '${fixtures[2].id}') AND decision='RESOLVED';`,
  );
  assert.equal(count, '2');
  const actionSafe = sql(
    `SELECT (note NOT LIKE '%a.b@example.invalid%' AND note NOT LIKE '%0912 345 678%')::text FROM knowledge.review_events WHERE subject_id='${fixtures[0].id}' AND subject_type='FEEDBACK';`,
  );
  assert.equal(actionSafe, 'true');
  assert.deepEqual(errors, []);
  await writeFile(
    `${output}/report.json`,
    JSON.stringify(
      {
        status: 'PASS',
        at: new Date().toISOString(),
        reason,
        fixtures,
        auditEvents: 2,
        checks: [
          'real expert login',
          'strict anonymous DTO',
          'contact redaction',
          'opt-in pair',
          'no-share pair null',
          'UI required note',
          'UI resolve with CSRF',
          'action note redacted',
          'sender note unchanged',
          '409 prevents duplicate audit',
          'OPEN/RESOLVED filters',
        ],
      },
      null,
      2,
    ),
  );
  console.log(
    'UC124 phase 3 LIVE checks PASS; three synthetic anonymous feedback fixtures retained.',
  );
} finally {
  await browser?.close();
  await server.close();
}
