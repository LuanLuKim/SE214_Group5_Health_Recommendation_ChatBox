import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';
import { runFlows } from './flows.mjs';

const root = fileURLToPath(new URL('../../../', import.meta.url));
const require = createRequire(import.meta.url);
const { chromium } = require(
  process.env.PLAYWRIGHT_CORE_PATH ||
    path.join(root, 'tests/results/uc143-runtime/node_modules/playwright-core'),
);
const output = path.join(
  root,
  process.argv.includes('--full') ? 'tests/results/uc143-phase2' : 'tests/results/uc143-phase1',
);
const web = 'http://127.0.0.1:5175';
const id = '14300000-0000-4000-8000-000000000001';
await mkdir(output, { recursive: true });
const report = {
  commit: execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim(),
  dirty: execFileSync('git', ['status', '--porcelain'], { cwd: root, encoding: 'utf8' }).trim(),
  timestamp: new Date().toISOString(),
  node: process.version,
  viewport: { width: 1280, height: 920 },
  status: 'FAIL',
};
let server;
let browser;
try {
  server = await createServer({
    configFile: false,
    root: path.join(root, 'apps/web'),
    plugins: [react()],
    server: {
      host: '127.0.0.1',
      port: 5175,
      strictPort: true,
      proxy: { '/api': 'http://127.0.0.1:4013' },
    },
  });
  await server.listen();
  browser = await chromium.launch({ channel: 'msedge', headless: true });
  report.browser = browser.version();
  const context = await browser.newContext({
    viewport: report.viewport,
    timezoneId: 'Asia/Bangkok',
  });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${web}/#knowledge`);
  await page.locator('.knowledge-article').first().waitFor();
  await page.locator('#article-keyword').fill('UC143 Bài giả lập 01');
  const listResponse = page.waitForResponse(
    (r) =>
      r.url().includes('/api/v1/knowledge/articles?') &&
      new URL(r.url()).searchParams.get('q') === 'UC143 Bài giả lập 01',
  );
  await page.getByRole('button', { name: 'Tìm kiếm', exact: true }).click();
  const list = await listResponse;
  assert.equal(list.status(), 200);
  const payload = await list.json();
  assert.equal(payload.meta.status, 'DATABASE_RESULTS');
  assert.equal(payload.data.length, 1);
  assert.equal(payload.data[0].id, id);
  const card = page.locator(`.knowledge-article[href="#knowledge?article=${id}"]`);
  await card.waitFor();
  await page.screenshot({ path: path.join(output, 'edge-search.png'), fullPage: true });
  const detailResponse = page.waitForResponse(
    (r) => r.url() === `${web}/api/v1/knowledge/articles/${id}`,
  );
  await card.click();
  const detail = await detailResponse;
  assert.equal(detail.status(), 200);
  const article = (await detail.json()).data;
  await page.getByRole('article', { name: 'Nội dung bài viết', exact: true }).waitFor();
  assert.equal(await page.locator('h1').textContent(), article.title);
  assert.ok(
    (
      await page.getByRole('article', { name: 'Nội dung bài viết', exact: true }).textContent()
    ).includes(article.content),
  );
  await page.screenshot({ path: path.join(output, 'edge-detail.png'), fullPage: true });
  assert.deepEqual(errors, []);
  if (process.argv.includes('--full')) report.flows = await runFlows(page, { root, web, output });
  assert.deepEqual(errors, []);
  report.status = 'PASS';
  report.checks = [
    'Guest keyword search through Docker API',
    'Open matching detail through Docker API',
    'Title and content match API',
    'No unhandled JavaScript errors',
  ];
} catch (error) {
  report.error = error.stack;
  process.exitCode = 1;
} finally {
  await browser?.close();
  await server?.close();
  await writeFile(path.join(output, 'results.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
}
