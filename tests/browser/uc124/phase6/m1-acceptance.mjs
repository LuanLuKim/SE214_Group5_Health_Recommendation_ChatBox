import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';
const require = createRequire(import.meta.url),
  { chromium } = require('../../../results/uc143-runtime/node_modules/playwright-core');
const compose = 'tests/browser/uc124/phase6/compose.yaml',
  output = 'tests/results/uc124-phase6',
  origin = 'http://127.0.0.1:5191';
await mkdir(output, { recursive: true });
const report = { status: 'RUNNING', fixtures: [], checks: [] };
function sql(query) {
  return execFileSync(
    'docker',
    [
      'compose',
      '-f',
      compose,
      'exec',
      '-T',
      'db',
      'psql',
      '-U',
      'uc124',
      '-d',
      'uc124',
      '-v',
      'ON_ERROR_STOP=1',
      '-t',
      '-A',
    ],
    { input: query, encoding: 'utf8' },
  ).trim();
}
const server = await createServer({
  configFile: false,
  root: 'apps/web',
  plugins: [react()],
  server: {
    host: '127.0.0.1',
    port: 5191,
    strictPort: true,
    proxy: { '/api': 'http://127.0.0.1:4016' },
  },
});
let browser;
try {
  await server.listen();
  browser = await chromium.launch({ channel: 'msedge', headless: true });
  const context = await browser.newContext({
      viewport: { width: 1280, height: 900 },
      timezoneId: 'Asia/Bangkok',
    }),
    page = await context.newPage();
  page.setDefaultTimeout(15000);
  await page.goto(`${origin}/#login`);
  await page.getByLabel('Email', { exact: true }).fill('uc124-expert@example.invalid');
  await page.locator('#login-password').fill('uc124_expert_test_only_password');
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await page.waitForFunction(() => location.hash !== '#login');
  async function api(method, path, body, expected = 200) {
    const headers = {};
    if (method !== 'GET') {
      const csrf = await context.request.get(`${origin}/api/v1/csrf`);
      headers['X-XSRF-TOKEN'] = (await csrf.json()).data.token;
    }
    const response = await context.request.fetch(`${origin}/api/v1${path}`, {
      method,
      headers,
      ...(body === undefined ? {} : { data: body }),
    });
    assert.equal(response.status(), expected, `${method} ${path}: HTTP ${response.status()}`);
    return (await response.json()).data;
  }
  async function safety() {
    const csrf = await context.request.get(`${origin}/api/v1/csrf`);
    const response = await context.request.post(`${origin}/api/v1/chat/messages`, {
      headers: { 'X-XSRF-TOKEN': (await csrf.json()).data.token },
      data: { message: '[TEST] Explicit acceptance fixture', facts: ['chest_pain'] },
    });
    assert.equal(response.status(), 200);
    return (await response.text())
      .split(/\r?\n/)
      .filter((line) => line.startsWith('data:'))
      .map((line) => JSON.parse(line.slice(5)));
  }
  async function decide(item, type, outcome) {
    await page.goto(
      `${origin}/#expert/review?${new URLSearchParams({ id: item.id, subjectType: type })}`,
    );
    await page
      .getByRole('button', {
        name: outcome === 'APPROVED' ? 'Phê duyệt' : 'Trả lại chỉnh sửa',
        exact: true,
      })
      .click();
    if (outcome === 'RETURNED')
      await page.getByLabel('Lý do trả lại (bắt buộc)').fill('[TEST] Cần sửa nội dung');
    await page
      .getByRole('button', {
        name: outcome === 'APPROVED' ? 'Xác nhận phê duyệt' : 'Xác nhận trả lại',
        exact: true,
      })
      .click();
    await page
      .getByText(
        outcome === 'APPROVED' ? 'Đã phê duyệt nội dung.' : 'Đã trả lại nội dung để chỉnh sửa.',
        { exact: true },
      )
      .waitFor();
  }
  const rule = await api(
    'POST',
    '/safety/rules',
    {
      name: '[TEST] UC124 phase6 emergency fixture',
      conditions: { all: ['chest_pain'], any: [] },
      requiredFields: [],
      careLevel: 'EMERGENCY_NOW',
      specialtyIds: [],
      sourceName: '[TEST] Synthetic acceptance source',
      sourceUrl: 'https://example.invalid/uc124-phase6',
    },
    201,
  );
  await api('POST', `/safety/rules/${rule.id}/submit`, {});
  report.fixtures.push({ type: 'RULE', id: rule.id });
  assert.equal(
    (await safety()).find((event) => event.type === 'safety').data.status,
    'UNAVAILABLE',
  );
  await page.goto(`${origin}/#expert/review`);
  await page.getByLabel('Loại nội dung').selectOption('RULE');
  await page.getByText('1 mục chờ duyệt', { exact: true }).waitFor();
  await page.getByRole('link', { name: 'Mở chi tiết →' }).click();
  await page.getByRole('heading', { name: rule.name, exact: true }).waitFor();
  await page.screenshot({ path: `${output}/rule-emergency-before.png`, fullPage: true });
  await decide(rule, 'RULE', 'APPROVED');
  const events = await safety(),
    decision = events.find((event) => event.type === 'safety').data;
  assert.equal(decision.status, 'EVALUATED');
  assert.equal(decision.careLevel, 'EMERGENCY_NOW');
  assert.deepEqual(decision.matchedRuleIds, [rule.id]);
  assert.ok(events.some((event) => event.type === 'token' && event.data.includes('115')));
  report.checks.push({
    id: 'TC-17-05',
    status: 'PASS',
    description:
      'UC16 submit, UI approval, real backend/FastAPI Safety Gate EMERGENCY_NOW and 115 instruction with explicit test fact',
  });
  const article = await api(
    'POST',
    '/knowledge/articles',
    {
      title: '[TEST] UC124 phase6 RAG parent',
      topic: 'Kiểm thử',
      content: '[TEST] Synthetic acceptance text.',
      sourceName: '[TEST] Source',
      sourceUrl: 'https://example.invalid/uc124-phase6',
    },
    201,
  );
  await api('POST', `/knowledge/articles/${article.id}/submit`, {});
  const chunk = randomUUID();
  report.fixtures.push({ type: 'ARTICLE', id: article.id }, { type: 'CHUNK', id: chunk });
  sql(
    `INSERT INTO knowledge.chunks(id,article_id,chunk_key,heading,text,language,text_sha256,source_url,fetched_at) VALUES ('${chunk}','${article.id}','${chunk}','[TEST] UC124 phase6 chunk','[TEST] Synthetic passage','vi','${'a'.repeat(64)}','https://example.invalid/uc124-phase6',now());`,
  );
  await page.goto(`${origin}/#expert/review`);
  await page.getByLabel('Loại nội dung').selectOption('CHUNK');
  await page.getByText('1 mục chờ duyệt', { exact: true }).waitFor();
  await page.getByText('Cập nhật:', { exact: false }).waitFor();
  assert.equal(
    (await api('GET', `/knowledge/reviews/${chunk}?subjectType=CHUNK`)).item.submittedAt,
    null,
  );
  await decide({ id: chunk }, 'CHUNK', 'APPROVED');
  assert.equal(
    sql(`SELECT rag_eligible::text FROM knowledge.chunks WHERE id='${chunk}';`),
    'false',
  );
  await decide(article, 'ARTICLE', 'APPROVED');
  assert.equal(sql(`SELECT rag_eligible::text FROM knowledge.chunks WHERE id='${chunk}';`), 'true');
  await api('PATCH', `/knowledge/articles/${article.id}`, {
    title: '[TEST] UC124 phase6 edited parent',
  });
  await api('POST', `/knowledge/articles/${article.id}/submit`, {});
  await decide(article, 'ARTICLE', 'RETURNED');
  assert.equal(
    sql(`SELECT rag_eligible::text FROM knowledge.chunks WHERE id='${chunk}';`),
    'false',
  );
  report.checks.push(
    {
      id: 'TC-17-01-M1',
      status: 'PASS',
      description:
        'RULE/CHUNK UI filters, source/status metadata and null submission time kept distinct from update time',
    },
    {
      id: 'TC-17-04-RAG',
      status: 'PASS',
      description: 'Both approvals required; returning parent disables eligible chunk',
    },
  );
  report.status = 'PASS';
  console.log('UC124 phase 6 M1 acceptance PASS.');
} catch (error) {
  report.status = 'FAIL';
  report.error = error.message;
  throw error;
} finally {
  await writeFile(`${output}/m1-report.json`, JSON.stringify(report, null, 2));
  await browser?.close();
  await server.close();
}
