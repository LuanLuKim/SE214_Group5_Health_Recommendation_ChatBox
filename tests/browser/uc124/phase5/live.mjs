import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';
const require = createRequire(import.meta.url),
  { chromium } = require('../../../results/uc143-runtime/node_modules/playwright-core');
const compose = 'tests/browser/uc124/phase5/compose.yaml',
  output = 'tests/results/uc124-phase5';
await mkdir(output, { recursive: true });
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
    port: 5189,
    strictPort: true,
    proxy: { '/api': 'http://127.0.0.1:4015' },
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
  const errors = [],
    reads = [],
    writes = [];
  page.on('pageerror', (err) => errors.push(err.message));
  page.on('request', (request) => {
    const path = new URL(request.url()).pathname;
    if (/\/reviews\/[^/]+$/.test(path) && request.method() === 'GET') reads.push(request);
    if (path.endsWith('/decision')) writes.push(request.postDataJSON());
  });
  const origin = 'http://127.0.0.1:5189';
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
  async function rule(label) {
    const created = await api(
      'POST',
      '/safety/rules',
      {
        name: `[TEST] UC124 phase5 ${label}`,
        conditions: { all: ['chest_pain'], any: [] },
        requiredFields: [],
        careLevel: 'INSUFFICIENT_INFO',
        specialtyIds: [],
        sourceName: '[TEST] Nguồn tổng hợp',
        sourceUrl: 'https://example.invalid/uc124',
      },
      201,
    );
    await api('POST', `/safety/rules/${created.id}/submit`, {});
    fixtures.push({ type: 'RULE', id: created.id });
    return created.id;
  }
  async function safetyCheck() {
    const csrf = await context.request.get(`${origin}/api/v1/csrf`);
    const response = await context.request.post(`${origin}/api/v1/chat/messages`, {
      headers: { 'X-XSRF-TOKEN': (await csrf.json()).data.token },
      data: { message: '[TEST] Explicit synthetic fixture check', facts: ['chest_pain'] },
    });
    assert.equal(response.status(), 200);
    const safety = (await response.text())
      .split(/\r?\n/)
      .filter((line) => line.startsWith('data:'))
      .map((line) => JSON.parse(line.slice(5).trim()))
      .find((event) => event.type === 'safety');
    assert.ok(safety);
    return safety.data;
  }
  const ruleId = await rule('approve'),
    staleId = await rule('stale');
  assert.equal((await safetyCheck()).status, 'UNAVAILABLE');
  const article = await api(
    'POST',
    '/knowledge/articles',
    {
      title: '[TEST] UC124 phase5 parent',
      topic: 'Kiểm thử',
      content: '[TEST] Nội dung tổng hợp cho kiểm thử, không phải khuyến nghị sức khỏe.',
      sourceName: '[TEST] Nguồn tổng hợp',
      sourceUrl: 'https://example.invalid/uc124',
    },
    201,
  );
  await api('POST', `/knowledge/articles/${article.id}/submit`, {});
  fixtures.push({ type: 'ARTICLE', id: article.id });
  const chunks = [null, 'auto_verified', 'reviewer_corrected', 'flagged', 'pending', 'return'].map(
    (status, index) => ({
      id: index === 0 ? ruleId : randomUUID(),
      status,
      title: `[TEST] UC124 phase5 chunk ${status ?? 'native'}`,
    }),
  );
  for (const chunk of chunks) {
    const translated = chunk.status !== null;
    const status = chunk.status === 'return' ? 'auto_verified' : chunk.status;
    sql(
      `INSERT INTO knowledge.chunks (id, article_id, chunk_key, heading, heading_path, text, original_text, language, text_sha256, scope_tags, rule_tags, source_url, fetched_at, translation_status) VALUES ('${chunk.id}', '${article.id}', '${chunk.id}', '${chunk.title}', ARRAY['[TEST] Parent'], '[TEST] Ban Viet de doi chieu', ${translated ? "'[TEST] Original source'" : 'NULL'}, 'vi', '${'a'.repeat(64)}', ARRAY['ui_leftover'], ARRAY['emergency'], 'https://example.invalid/uc124', now(), ${status ? `'${status}'` : 'NULL'});`,
    );
    fixtures.push({ type: 'CHUNK', id: chunk.id, translationStatus: status });
  }
  async function open(type, id) {
    const before = reads.length;
    await page.goto(`${origin}/#expert/reviews?${new URLSearchParams({ id, subjectType: type })}`);
    await page.getByRole('button', { name: 'Phê duyệt', exact: true }).waitFor();
    // React StrictMode cancels the first development mount; count completed reads only.
    assert.equal(
      reads.slice(before).filter((request) => !request.failure()).length,
      1,
      'one completed detail read per selection',
    );
    assert.equal(
      await page.getByRole('link', { name: 'Quản trị nội dung', exact: true }).count(),
      1,
    );
  }
  async function decide(decision, note = '') {
    await page
      .getByRole('button', {
        name: decision === 'APPROVED' ? 'Phê duyệt' : 'Trả lại chỉnh sửa',
        exact: true,
      })
      .click();
    if (note) await page.getByLabel('Lý do trả lại (bắt buộc)').fill(note);
    await page
      .getByRole('button', {
        name: decision === 'APPROVED' ? 'Xác nhận phê duyệt' : 'Xác nhận trả lại',
        exact: true,
      })
      .click();
    await page
      .getByText(
        decision === 'APPROVED' ? 'Đã phê duyệt nội dung.' : 'Đã trả lại nội dung để chỉnh sửa.',
        { exact: true },
      )
      .waitFor();
  }
  await open('RULE', ruleId);
  await page.getByText('Tất cả dấu hiệu', { exact: false }).waitFor();
  await page.screenshot({ path: `${output}/rule.png`, fullPage: true });
  await decide('APPROVED');
  assert.equal(
    sql(
      `SELECT review_status || ':' || is_active::text || ':' || (source_verified_at IS NOT NULL)::text FROM safety.rules WHERE id='${ruleId}';`,
    ),
    'APPROVED:true:true',
  );
  await open('RULE', staleId);
  const old = (await api('GET', `/knowledge/reviews/${staleId}?subjectType=RULE`)).item.version;
  sql(`UPDATE safety.rules SET name='[TEST] UC124 phase5 changed' WHERE id='${staleId}';`);
  await page.getByRole('button', { name: 'Phê duyệt', exact: true }).click();
  await page.getByRole('button', { name: 'Xác nhận phê duyệt', exact: true }).click();
  await page.getByText('Nội dung đã thay đổi hoặc đã được xử lý.', { exact: false }).waitFor();
  assert.equal(writes.at(-1).version, old);
  assert.equal(
    sql(`SELECT count(*) FROM knowledge.review_events WHERE subject_id='${staleId}';`),
    '0',
  );
  await page.getByRole('button', { name: 'Tải lại chi tiết', exact: true }).click();
  await page.getByRole('heading', { name: '[TEST] UC124 phase5 changed', exact: true }).waitFor();
  await decide('RETURNED', '[TEST] Cần sửa điều kiện');
  assert.equal(
    sql(
      `SELECT review_status || ':' || is_active::text || ':' || (source_verified_at IS NULL)::text FROM safety.rules WHERE id='${staleId}';`,
    ),
    'RETURNED:false:true',
  );
  assert.notEqual(writes.at(-1).version, old);
  const safety = await safetyCheck();
  assert.equal(safety.status, 'EVALUATED');
  assert.deepEqual(safety.matchedRuleIds, [ruleId]);
  assert.ok(!safety.matchedRuleIds.includes(staleId));
  const native = chunks[0];
  await open('CHUNK', native.id);
  await page.getByText('Gốc tiếng Việt', { exact: true }).waitFor();
  await page.getByText('Còn nội dung giao diện', { exact: true }).waitFor();
  await page.screenshot({ path: `${output}/native.png`, fullPage: true });
  await decide('APPROVED');
  assert.equal(
    sql(`SELECT rag_eligible::text FROM knowledge.chunks WHERE id='${native.id}';`),
    'false',
  );
  await open('ARTICLE', article.id);
  await decide('APPROVED');
  assert.equal(
    sql(`SELECT rag_eligible::text FROM knowledge.chunks WHERE id='${native.id}';`),
    'true',
  );
  for (const chunk of chunks.slice(1)) {
    await open('CHUNK', chunk.id);
    if (['flagged', 'pending'].includes(chunk.status))
      await page.getByText('Trợ lý chưa thể', { exact: false }).waitFor();
    if (chunk.status === 'flagged') {
      await page.screenshot({ path: `${output}/flagged.png`, fullPage: true });
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.setViewportSize({ width: 390, height: 844 });
      await page.waitForFunction(
        () => document.querySelector('.backoffice-sidebar').getBoundingClientRect().right <= 0,
      );
      await page.screenshot({ path: `${output}/mobile.png`, fullPage: true });
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      await page.setViewportSize({ width: 1280, height: 900 });
    }
    const returned = chunk.status === 'return';
    if (returned) {
      await page.getByRole('button', { name: 'Trả lại chỉnh sửa', exact: true }).click();
      await page.getByRole('button', { name: 'Xác nhận trả lại', exact: true }).click();
      await page.getByRole('alert').waitFor();
      await page.getByLabel('Lý do trả lại (bắt buộc)').fill('[TEST] Cần sửa bản dịch');
      await page.getByRole('button', { name: 'Xác nhận trả lại', exact: true }).click();
      await page.getByText('Đã trả lại nội dung để chỉnh sửa.', { exact: true }).waitFor();
    } else await decide('APPROVED');
    const eligible = ['auto_verified', 'reviewer_corrected'].includes(chunk.status);
    assert.equal(
      sql(
        `SELECT review_status || ':' || rag_eligible::text FROM knowledge.chunks WHERE id='${chunk.id}';`,
      ),
      `${returned ? 'RETURNED' : 'APPROVED'}:${eligible}`,
    );
  }
  await page.goto(`${origin}/#expert/review`);
  await page.getByRole('heading', { name: 'Không có nội dung chờ duyệt', exact: true }).waitFor();
  assert.deepEqual(errors, []);
  await writeFile(
    `${output}/report.json`,
    JSON.stringify(
      {
        status: 'PASS',
        fixtures,
        decisions: writes,
        detailReads: reads.length,
        checks: [
          'single route and menu',
          'single detail GET',
          'same UUID RULE/CHUNK isolated by type',
          'RULE activates and verifies on approval',
          'real Safety Gate transitions UNAVAILABLE to EVALUATED using only approved rule',
          'RETURNED RULE inactive',
          'xmin version conflict and reload',
          'no conflict audit',
          'CHUNK needs parent approval',
          'all five translation states',
          'returned CHUNK ineligible',
          'required return reason',
          'mobile layout',
          'queue refresh',
        ],
      },
      null,
      2,
    ),
  );
  console.log('UC124 phase 5 isolated Docker integration PASS.');
} finally {
  await writeFile(`${output}/fixtures.json`, JSON.stringify(fixtures, null, 2));
  await browser?.close();
  await server.close();
}
