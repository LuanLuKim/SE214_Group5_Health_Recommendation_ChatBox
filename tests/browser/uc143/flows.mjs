import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import path from 'node:path';

export async function runFlows(page, { root, web, output }) {
  const results = [];
  const compose = (...args) =>
    execFileSync(
      'docker',
      ['compose', '-p', 'uc143-phase1', '-f', 'tests/browser/uc143/compose.yaml', ...args],
      { cwd: root, stdio: 'pipe' },
    );
  const back = async () => {
    await page.getByRole('link', { name: '← Về danh sách kiến thức', exact: true }).click();
    await page.locator('.knowledge-article').first().waitFor();
  };
  const search = async (q, topic = '') => {
    await page.locator('#article-keyword').fill(q);
    await page.locator('#article-topic').selectOption(topic);
    const response = page.waitForResponse((r) => r.url().includes('/knowledge/articles?'));
    await page.getByRole('button', { name: 'Tìm kiếm', exact: true }).click();
    const received = await response;
    return received.ok() ? received.json() : null;
  };
  const check = async (name, fn) => {
    await fn();
    await page.screenshot({ path: path.join(output, `${name}.png`), fullPage: true });
    results.push({ name, status: 'PASS' });
  };
  await check('WEB-04-back', back);
  await check('WEB-01-metadata', async () => {
    const payload = await search('UC143 Bài giả lập 01');
    const article = payload.data[0];
    const card = page.locator('.knowledge-article').first();
    await card.waitFor();
    assert.ok((await card.textContent()).includes(article.source.name));
    await card.click();
    await page.getByRole('article').waitFor();
    const source = page.locator('.knowledge-source');
    assert.equal(await source.locator('a').getAttribute('href'), article.source.url);
    assert.equal(await source.locator('time').nth(0).getAttribute('datetime'), article.updatedAt);
    assert.equal(
      await source.locator('time').nth(1).getAttribute('datetime'),
      article.source.verifiedAt,
    );
    assert.equal(await page.getByRole('button', { name: /Sửa/ }).count(), 0);
    await back();
  });
  await check('WEB-02-topic', async () => {
    const payload = await search('UC143', 'UC143 Chủ đề A');
    assert.equal(payload.meta.total, 21);
    await page.locator('.knowledge-article').first().waitFor();
    assert.equal(await page.locator('.knowledge-article').count(), 20);
  });
  await check('WEB-03-pagination', async () => {
    const next = page.getByRole('button', { name: 'Trang sau →', exact: true });
    const response = page.waitForResponse((r) => r.url().includes('offset=20'));
    await next.click();
    assert.equal((await (await response).json()).data.length, 1);
    await page.locator('.knowledge-article').first().waitFor();
    assert.equal(await page.locator('.knowledge-article').count(), 1);
    assert.equal(await next.isDisabled(), true);
    await page.getByRole('button', { name: '← Trang trước', exact: true }).click();
    await page.waitForFunction(() => document.querySelectorAll('.knowledge-article').length === 20);
    assert.equal(
      await page.getByRole('button', { name: '← Trang trước', exact: true }).isDisabled(),
      true,
    );
  });
  await check('WEB-05-empty', async () => {
    await search('UC143-no-match');
    await page.getByRole('heading', { name: 'Không tìm thấy bài viết', exact: true }).waitFor();
    await search('UC143 Bài giả lập 01');
    await page.locator('.knowledge-article').first().waitFor();
  });
  for (const n of [25, 26, 27])
    await check(`WEB-06-${n}`, async () => {
      await page.goto(
        `${web}/#knowledge?article=14300000-0000-4000-8000-${String(n).padStart(12, '0')}`,
      );
      await page.getByRole('heading', { name: 'Không tìm thấy bài viết', exact: true }).waitFor();
      assert.equal(await page.getByRole('article').count(), 0);
      await back();
    });
  const id = '14300000-0000-4000-8000-000000000024';
  const sql = (status) =>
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
      `UPDATE knowledge.articles SET review_status='${status}' WHERE id='${id}' AND is_synthetic=true`,
    );
  await check('WEB-07-retired', async () => {
    try {
      await page.goto(`${web}/#knowledge?article=${id}`);
      await page.getByRole('article').waitFor();
      sql('RETIRED');
      await page.reload();
      await page.getByRole('heading', { name: 'Không tìm thấy bài viết', exact: true }).waitFor();
      await back();
    } finally {
      sql('APPROVED');
    }
  });
  await check('WEB-08-retry', async () => {
    try {
      compose('stop', 'backend');
      await search('UC143');
      await page.getByRole('button', { name: 'Thử lại', exact: true }).waitFor();
    } finally {
      compose('up', '-d', '--wait', 'backend');
    }
    await page.getByRole('button', { name: 'Thử lại', exact: true }).click();
    await page.locator('.knowledge-article').first().waitFor();
  });
  await check('WEB-08-detail-retry', async () => {
    try {
      compose('stop', 'backend');
      await page.locator('.knowledge-article').first().click();
      await page.getByRole('button', { name: 'Thử lại', exact: true }).waitFor();
      assert.equal(await page.getByRole('article').count(), 0);
    } finally {
      compose('up', '-d', '--wait', 'backend');
    }
    await page.getByRole('button', { name: 'Thử lại', exact: true }).click();
    await page.getByRole('article').waitFor();
    await back();
  });
  return results;
}
