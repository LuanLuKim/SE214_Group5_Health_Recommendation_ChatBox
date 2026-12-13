import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';

const root = fileURLToPath(new URL('../../../', import.meta.url));
const require = createRequire(import.meta.url);
const runtime = path.join(root, 'tests/results/uc143-runtime/node_modules');
process.env.SE_CACHE_PATH = path.join(root, 'tests/results/uc143-runtime/selenium-cache');
process.env.SE_AVOID_STATS = 'true';
const { Builder, By, until, Key } = require(path.join(runtime, 'selenium-webdriver'));
const chrome = require(path.join(runtime, 'selenium-webdriver/chrome'));
const edge = require(path.join(runtime, 'selenium-webdriver/edge'));
const firefox = require(path.join(runtime, 'selenium-webdriver/firefox'));
const output = path.join(root, 'tests/results/uc143-phase3');
await mkdir(output, { recursive: true });
const compose = (...args) =>
  execFileSync(
    'docker',
    ['compose', '-p', 'uc143-phase1', '-f', 'tests/browser/uc143/compose.yaml', ...args],
    { cwd: root, stdio: 'pipe' },
  );
const report = {
  commit: execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim(),
  dirty: execFileSync('git', ['status', '--porcelain'], { cwd: root, encoding: 'utf8' }).trim(),
  node: process.version,
  timestamp: new Date().toISOString(),
  results: [],
};
const server = await createServer({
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
const base = 'http://127.0.0.1:5175/#knowledge';
const id = (n) => `14300000-0000-4000-8000-${String(n).padStart(12, '0')}`;
try {
  for (const browser of ['chrome', 'MicrosoftEdge', 'firefox'])
    for (const width of [1280, 360]) {
      const result = { browser, width, status: 'FAIL', cases: [] };
      report.results.push(result);
      let driver;
      try {
        let builder = new Builder().forBrowser(browser);
        if (browser === 'chrome')
          builder = builder.setChromeOptions(
            new chrome.Options().setBrowserVersion('stable').addArguments('--headless=new'),
          );
        if (browser === 'MicrosoftEdge')
          builder = builder.setEdgeOptions(new edge.Options().addArguments('--headless=new'));
        if (browser === 'firefox')
          builder = builder.setFirefoxOptions(
            new firefox.Options()
              .setBrowserVersion('stable')
              .enableBidi()
              .addArguments('-headless'),
          );
        driver = await builder.build();
        result.version = (await driver.getCapabilities()).get('browserVersion');
        await driver.manage().setTimeouts({ implicit: 0, pageLoad: 30000, script: 15000 });
        await driver.manage().window().setRect({ width, height: 920 });
        let size = await driver.executeScript('return {width:innerWidth,height:innerHeight}');
        const rect = await driver.manage().window().getRect();
        await driver
          .manage()
          .window()
          .setRect({
            width: rect.width + width - size.width,
            height: rect.height + 920 - size.height,
          });
        if (browser !== 'firefox') {
          await driver.sendDevToolsCommand('Emulation.setDeviceMetricsOverride', {
            width,
            height: 920,
            deviceScaleFactor: 1,
            mobile: false,
          });
        } else {
          const browsingContext = await require(
            path.join(runtime, 'selenium-webdriver/bidi/browsingContext'),
          )(driver, { browsingContextId: await driver.getWindowHandle() });
          await browsingContext.setViewport(width, 920, 1);
        }
        result.viewport = await driver.executeScript(
          'return {width:innerWidth,height:innerHeight}',
        );
        assert.equal(result.viewport.width, width);
        const wait = (fn) => driver.wait(fn, 15000);
        const element = async (css) => driver.wait(until.elementLocated(By.css(css)), 15000);
        const click = async (css) => (await element(css)).click();
        const text = async (css) => (await element(css)).getText();
        const cards = () =>
          wait(async () => (await driver.findElements(By.css('.knowledge-article'))).length > 0);
        const back = async () => {
          await click('.knowledge-back');
          await cards();
        };
        const search = async (q, topic = '', offline = false) => {
          const params = new URLSearchParams({ q, limit: '20', offset: '0' });
          if (topic) params.set('topic', topic);
          const expected = offline
            ? null
            : await fetch(`http://127.0.0.1:4013/api/v1/knowledge/articles?${params}`)
                .then(async (r) => {
                  assert.equal(r.status, 200);
                  return r.json();
                })
                .catch((error) => {
                  if (error.cause?.code === 'ECONNREFUSED') return null;
                  throw error;
                });
          const input = await element('#article-keyword');
          await input.click();
          await driver
            .actions()
            .keyDown(Key.CONTROL)
            .sendKeys('a')
            .keyUp(Key.CONTROL)
            .sendKeys(Key.BACK_SPACE)
            .perform();
          if (q) await input.sendKeys(q);
          await click(`#article-topic option[value="${topic}"]`);
          await click('.knowledge-search button[type=submit]');
          await wait(
            async () =>
              await driver.executeScript(
                'return document.querySelector(".knowledge-results")?.getAttribute("aria-busy") === "false"',
              ),
          );
          if (expected)
            await wait(async () => {
              const actual = await driver.executeScript(
                'return [...document.querySelectorAll(".knowledge-article")].map(a=>a.getAttribute("href"))',
              );
              return (
                JSON.stringify(actual) ===
                JSON.stringify(expected.data.map((a) => `#knowledge?article=${a.id}`))
              );
            });
        };
        const check = async (name, fn) => {
          await fn();
          assert.ok(
            await driver.executeScript('return document.documentElement.scrollWidth <= innerWidth'),
            `${name}: horizontal overflow`,
          );
          await writeFile(
            path.join(output, `${browser}-${width}-${name}.png`),
            await driver.takeScreenshot(),
            'base64',
          );
          result.cases.push({ name, status: 'PASS' });
        };
        await driver.get(base);
        await cards();
        await check('WEB-01', async () => {
          await search('UC143 Bài giả lập 01');
          assert.equal((await driver.findElements(By.css('.knowledge-article'))).length, 1);
          assert.ok((await text('.knowledge-article')).includes('UC143 Synthetic fixture'));
        });
        await check('WEB-04', async () => {
          await click('.knowledge-article');
          await element('article');
          const api = await (
            await fetch(`http://127.0.0.1:4013/api/v1/knowledge/articles/${id(1)}`)
          ).json();
          assert.equal(await text('h1'), api.data.title);
          assert.ok((await text('article')).includes(api.data.content));
          assert.equal(
            await (await element('.knowledge-source a')).getAttribute('href'),
            api.data.source.url,
          );
          assert.equal(
            await (await element('.knowledge-source time:nth-of-type(1)')).getAttribute('datetime'),
            api.data.updatedAt,
          );
          const dates = await driver.findElements(By.css('.knowledge-source time'));
          assert.equal(await dates[1].getAttribute('datetime'), api.data.source.verifiedAt);
          assert.equal((await driver.findElements(By.css('article button'))).length, 0);
          assert.ok(
            await driver.executeScript('return document.documentElement.scrollWidth <= innerWidth'),
          );
          await writeFile(
            path.join(output, `${browser}-${width}-detail.png`),
            await driver.takeScreenshot(),
            'base64',
          );
          await back();
        });
        await check('WEB-02', async () => {
          await search('', 'UC143 Chủ đề A');
          assert.equal((await driver.findElements(By.css('.knowledge-article'))).length, 20);
          await search('UC143 Bài giả lập 01', 'UC143 Chủ đề A');
          assert.equal((await driver.findElements(By.css('.knowledge-article'))).length, 1);
        });
        await check('WEB-03', async () => {
          await search('UC143', 'UC143 Chủ đề A');
          const first = await driver.findElements(By.css('.knowledge-article'));
          const ids = await Promise.all(first.map((e) => e.getAttribute('href')));
          await click('.knowledge-pagination button:last-child');
          await wait(
            async () => (await driver.findElements(By.css('.knowledge-article'))).length === 1,
          );
          assert.ok(
            !ids.includes(await (await element('.knowledge-article')).getAttribute('href')),
          );
          assert.equal(
            await (await element('.knowledge-pagination button:last-child')).isEnabled(),
            false,
          );
          await click('.knowledge-pagination button:first-of-type');
          await wait(
            async () => (await driver.findElements(By.css('.knowledge-article'))).length === 20,
          );
          assert.equal(
            await (await element('.knowledge-pagination button:first-of-type')).isEnabled(),
            false,
          );
        });
        await check('WEB-05', async () => {
          await search('UC143-no-match');
          assert.ok((await text('.knowledge-results')).includes('Không tìm thấy bài viết'));
          await search('UC143');
          await cards();
        });
        for (const n of [25, 26, 27])
          await check(`WEB-06-${n}`, async () => {
            await driver.get(`${base}?article=${id(n)}`);
            await wait(async () => (await text('h2')).includes('Không tìm thấy bài viết'));
            assert.equal((await driver.findElements(By.css('article'))).length, 0);
            await back();
          });
        const setStatus = (status) =>
          compose(
            'exec',
            '-T',
            'db',
            'psql',
            '-U',
            'uc143',
            '-d',
            'uc143',
            '-v',
            'ON_ERROR_STOP=1',
            '-c',
            `UPDATE knowledge.articles SET review_status='${status}' WHERE id='${id(24)}' AND is_synthetic=true`,
          );
        await check('WEB-07', async () => {
          try {
            await driver.get(`${base}?article=${id(24)}`);
            await element('article');
            setStatus('RETIRED');
            await driver.navigate().refresh();
            await wait(async () => (await text('h2')).includes('Không tìm thấy bài viết'));
            await back();
          } finally {
            setStatus('APPROVED');
          }
        });
        for (const mode of ['list', 'detail'])
          await check(`WEB-08-${mode}`, async () => {
            try {
              compose('stop', 'backend');
              if (mode === 'list') await search('UC143', '', true);
              else await click('.knowledge-article');
              await element('.knowledge-state-error button');
              assert.equal((await driver.findElements(By.css('article'))).length, 0);
            } finally {
              compose('up', '-d', '--wait', 'backend');
            }
            await click('.knowledge-state-error button');
            if (mode === 'list') await cards();
            else {
              await element('article');
              await back();
            }
          });
        result.status = 'PASS';
      } catch (error) {
        result.error = error.stack;
        process.exitCode = 1;
        if (driver)
          await writeFile(
            path.join(output, `${browser}-${width}-failure.png`),
            await driver.takeScreenshot(),
            'base64',
          ).catch(() => {});
      } finally {
        await driver?.quit();
        await writeFile(path.join(output, 'results.json'), JSON.stringify(report, null, 2));
        console.log(JSON.stringify(result));
      }
    }
} finally {
  await server.close();
}
