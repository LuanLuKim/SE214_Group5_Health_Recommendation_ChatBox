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
const report = { status: 'RUNNING', checks: [], fixtures: [], permissions: [], refreshes: [] };
const pass = (id, description) => report.checks.push({ id, description, status: 'PASS' });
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
  report.browser = browser.version();
  report.commit = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
  async function login(role) {
    const context = await browser.newContext({
      viewport: { width: 1280, height: 900 },
      timezoneId: 'Asia/Bangkok',
    });
    const page = await context.newPage();
    page.setDefaultTimeout(15000);
    await page.goto(`${origin}/#login`);
    await page.getByLabel('Email', { exact: true }).fill(`uc124-${role}@example.invalid`);
    await page.locator('#login-password').fill(`uc124_${role}_test_only_password`);
    await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
    await page.waitForFunction(() => location.hash !== '#login');
    return { context, page };
  }
  async function request(context, method, path, body, expected = 200, csrf = true) {
    const headers = {};
    if (method !== 'GET' && csrf) {
      const response = await context.request.get(`${origin}/api/v1/csrf`);
      assert.equal(response.status(), 200);
      headers['X-XSRF-TOKEN'] = (await response.json()).data.token;
    }
    const response = await context.request.fetch(`${origin}/api/v1${path}`, {
      method,
      headers,
      ...(body === undefined ? {} : { data: body }),
    });
    assert.equal(response.status(), expected, `${method} ${path}: HTTP ${response.status()}`);
    return response.json();
  }
  const expert = await login('expert'),
    user = await login('user'),
    admin = await login('admin'),
    page = expert.page;
  const expertSession = (await request(expert.context, 'GET', '/accounts/me/session')).data,
    userSession = (await request(user.context, 'GET', '/accounts/me/session')).data;
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  await page.goto(`${origin}/#expert/review`);
  await page.getByRole('heading', { name: 'Không có nội dung chờ duyệt', exact: true }).waitFor();
  pass('TC-17-10', 'Real empty queue, no replacement fixtures');
  async function content(type, label) {
    const path = type === 'ARTICLE' ? 'articles' : 'templates';
    const body = {
      title: `[TEST] UC124 phase6 ${label}`,
      sourceName: '[TEST] Acceptance source',
      sourceUrl: 'https://example.invalid/uc124-phase6',
      ...(type === 'ARTICLE'
        ? {
            topic: 'Kiểm thử',
            content: '[TEST] Nội dung kiểm thử tổng hợp, không phải khuyến nghị sức khỏe.',
          }
        : {
            goal: 'SLEEP',
            summary: '[TEST] Template',
            activities: [{ id: 'test', title: '[TEST] Activity' }],
            durationDays: 7,
            requiresProfile: false,
            applicability: '[TEST] Test only',
            advisory: '[TEST] Not for real use',
          }),
    };
    const created = (await request(expert.context, 'POST', `/knowledge/${path}`, body, 201)).data;
    await request(expert.context, 'POST', `/knowledge/${path}/${created.id}/submit`, {});
    report.fixtures.push({ id: created.id, type, label });
    return { ...created, type };
  }
  const article = await content('ARTICLE', 'article approve'),
    returnedArticle = await content('ARTICLE', 'article return'),
    template = await content('TEMPLATE', 'template approve'),
    returnedTemplate = await content('TEMPLATE', 'template return'),
    concurrent = await content('ARTICLE', 'concurrent'),
    roleFixture = await content('ARTICLE', 'permissions');
  const queue = (await request(expert.context, 'GET', '/knowledge/reviews?limit=100')).data;
  for (const type of ['ARTICLE', 'TEMPLATE']) {
    await page.getByLabel('Loại nội dung').selectOption(type);
    const count = queue.filter((item) => item.subjectType === type).length;
    await page.getByText(`${count} mục chờ duyệt`, { exact: true }).waitFor();
    assert.equal(await page.locator('tbody tr').count(), count);
  }
  for (const item of queue) {
    assert.equal(item.submittedBy, expertSession.id);
    assert.ok(item.submittedAt);
  }
  pass('TC-17-01-M2', 'Real API submit metadata; ARTICLE/TEMPLATE queue filters in browser');
  async function open(item) {
    await page.goto(
      `${origin}/#expert/review?${new URLSearchParams({ id: item.id, subjectType: item.type })}`,
    );
    await page.getByRole('button', { name: 'Phê duyệt', exact: true }).waitFor();
  }
  async function decide(outcome, note) {
    await page
      .getByRole('button', {
        name: outcome === 'APPROVED' ? 'Phê duyệt' : 'Trả lại chỉnh sửa',
        exact: true,
      })
      .click();
    if (note) await page.getByLabel('Lý do trả lại (bắt buộc)').fill(note);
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
  await open(article);
  await decide('APPROVED');
  assert.equal(
    sql(
      `SELECT count(*) FROM knowledge.review_events WHERE subject_id='${article.id}' AND reviewer_id='${expertSession.id}' AND decision='APPROVED' AND created_at IS NOT NULL;`,
    ),
    '1',
  );
  await user.page.goto(`${origin}/#knowledge`);
  await user.page.locator('#article-keyword').fill(article.title);
  await user.page.getByRole('button', { name: 'Tìm kiếm', exact: true }).click();
  await user.page.getByRole('link').filter({ hasText: article.title }).first().click();
  await user.page.getByRole('heading', { name: article.title, exact: true }).waitFor();
  await user.page.screenshot({ path: `${output}/uc10-approved-article.png`, fullPage: true });
  pass('TC-17-02', 'Approve from UI, reviewer/time audit, published article opened in UC10 UI');
  await open(returnedArticle);
  await page.getByRole('button', { name: 'Trả lại chỉnh sửa', exact: true }).click();
  await page.getByRole('button', { name: 'Xác nhận trả lại', exact: true }).click();
  await page.getByRole('alert').waitFor();
  assert.equal(
    sql(`SELECT count(*) FROM knowledge.review_events WHERE subject_id='${returnedArticle.id}';`),
    '0',
  );
  pass('TC-17-03', 'Empty return note rejected in UI, no audit');
  await page.getByLabel('Lý do trả lại (bắt buộc)').fill('[TEST] Cần sửa nguồn');
  await page.getByRole('button', { name: 'Xác nhận trả lại', exact: true }).click();
  await page.getByText('Đã trả lại nội dung để chỉnh sửa.', { exact: true }).waitFor();
  await request(user.context, 'GET', `/knowledge/articles/${returnedArticle.id}`, undefined, 404);
  await open(template);
  await decide('APPROVED');
  await open(returnedTemplate);
  await decide('RETURNED', '[TEST] Cần sửa mẫu');
  const catalog = (await request(user.context, 'GET', '/lifestyle/templates?goal=SLEEP')).data;
  assert.ok(catalog.templates.some((item) => item.id === template.id));
  assert.ok(!catalog.templates.some((item) => item.id === returnedTemplate.id));
  await request(user.context, 'GET', `/lifestyle/templates/${returnedTemplate.id}`, undefined, 404);
  pass(
    'TC-17-04-M2',
    'Returned article is not public, only approved template appears in user catalog',
  );
  await open(concurrent);
  const snapshot = (
    await request(expert.context, 'GET', `/knowledge/reviews/${concurrent.id}?subjectType=ARTICLE`)
  ).data;
  const csrfResponse = await expert.context.request.get(`${origin}/api/v1/csrf`),
    token = (await csrfResponse.json()).data.token;
  const decisions = await Promise.all(
    [1, 2].map(() =>
      expert.context.request.post(`${origin}/api/v1/knowledge/reviews/${concurrent.id}/decision`, {
        headers: { 'X-XSRF-TOKEN': token },
        data: {
          subjectType: 'ARTICLE',
          decision: 'RETURNED',
          version: snapshot.item.version,
          note: '[TEST] Concurrent return',
        },
      }),
    ),
  );
  assert.deepEqual(decisions.map((response) => response.status()).sort(), [200, 409]);
  await page.getByRole('button', { name: 'Phê duyệt', exact: true }).click();
  await page.getByRole('button', { name: 'Xác nhận phê duyệt', exact: true }).click();
  await page.getByText('Nội dung đã thay đổi hoặc đã được xử lý.', { exact: false }).waitFor();
  assert.equal(
    sql(`SELECT count(*) FROM knowledge.review_events WHERE subject_id='${concurrent.id}';`),
    '1',
  );
  pass(
    'CONCURRENT',
    'Two concurrent decisions yield one commit and one 409; stale browser blocked',
  );
  // UC08 API receives synthetic owned chat messages, not a private conversation copied from the demo DB.
  const feedbackIds = [],
    reason = '[TEST] UC124 phase6 feedback';
  for (const shareConversation of [true, false]) {
    const session = randomUUID(),
      oldQ = randomUUID(),
      oldA = randomUUID(),
      q = randomUUID(),
      a = randomUUID();
    sql(
      `INSERT INTO chat.sessions(id,user_id) VALUES ('${session}','${userSession.id}'); INSERT INTO chat.messages(id,session_id,role,content,created_at) VALUES ('${oldQ}','${session}','user','[TEST] PRIVATE_HISTORY_DO_NOT_SHARE',now()-interval '4 seconds'),('${oldA}','${session}','assistant','[TEST] Previous answer',now()-interval '3 seconds'),('${q}','${session}','user','[TEST] Selected question a.b@example.invalid',now()-interval '2 seconds'),('${a}','${session}','assistant','[TEST] Selected answer 0912 345 678',now()-interval '1 second');`,
    );
    const feedback = (
      await request(user.context, 'POST', `/chat/messages/${a}/feedback`, {
        reason,
        note: '[TEST] Sender note a.b@example.invalid 0912 345 678',
        shareConversation,
      })
    ).data;
    feedbackIds.push(feedback.id);
    report.fixtures.push({ id: feedback.id, type: 'FEEDBACK', shareConversation });
    sql(`UPDATE chat.feedback SET created_at='2026-12-14T01:00:00Z' WHERE id='${feedback.id}';`);
  }
  await page.goto(`${origin}/#expert/review?tab=feedback`);
  await page.getByLabel('Lý do', { exact: true }).fill(reason);
  await page.getByLabel('Từ thời điểm (bao gồm)').fill('2026-12-14T00:00');
  await page.getByLabel('Đến thời điểm (không bao gồm)').fill('2026-12-15T00:00');
  await page.getByRole('button', { name: 'Áp dụng bộ lọc' }).click();
  await page.getByText('2 phản hồi', { exact: true }).waitFor();
  const feedbackList = (
    await request(
      expert.context,
      'GET',
      `/knowledge/feedback?${new URLSearchParams({ reason, status: 'OPEN', from: '2026-12-13T17:00:00Z', to: '2026-12-14T17:00:00Z' })}`,
    )
  ).data;
  for (const item of feedbackList) {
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
  await page
    .getByRole('button', { name: 'Xem chi tiết →' })
    .nth(feedbackList.findIndex((item) => item.id === feedbackIds[0]))
    .click();
  await page.getByText('Người gửi đã đồng ý chia sẻ cặp hỏi–đáp này.', { exact: true }).waitFor();
  assert.ok(
    !(await page.locator('.review-detail').innerText()).includes('PRIVATE_HISTORY_DO_NOT_SHARE'),
  );
  await page.screenshot({ path: `${output}/feedback-anonymous.png`, fullPage: true });
  pass(
    'TC-17-06',
    'UC08 opt-in snapshots filtered by reason/time in UI, contacts masked and history excluded',
  );
  await page
    .getByLabel('Ghi chú hành động (bắt buộc)')
    .fill('[TEST] Nguyên nhân và hướng xử lý a.b@example.invalid');
  await page.getByRole('button', { name: 'Đánh dấu đã xử lý', exact: true }).click();
  await page.getByText('Đã ghi nhận xử lý phản hồi.', { exact: true }).waitFor();
  await request(
    expert.context,
    'PATCH',
    `/knowledge/feedback/${feedbackIds[0]}`,
    { status: 'RESOLVED', note: '[TEST] Repeat' },
    409,
  );
  assert.equal(
    sql(
      `SELECT count(*) FROM knowledge.review_events WHERE subject_type='FEEDBACK' AND subject_id='${feedbackIds[0]}';`,
    ),
    '1',
  );
  pass('TC-17-07', 'Action note resolves once, duplicate returns 409 without duplicate audit');
  await page.goto(`${origin}/#expert/review?tab=agent-checks`);
  await page.getByRole('button', { name: 'Ghi kiểm định mới', exact: true }).click();
  await page
    .getByLabel('Câu hỏi (bắt buộc, tối đa 4000 ký tự)')
    .fill('[TEST] UC124 phase6 manual case');
  await page
    .getByLabel('Câu trả lời (bắt buộc, tối đa 12000 ký tự)')
    .fill('[TEST] Supplied answer, no model call');
  await page.getByLabel('Kết luận', { exact: true }).selectOption('FAIL');
  await page.getByLabel('Nhóm lỗi', { exact: true }).selectOption('CONTENT');
  await page.getByLabel('Ghi chú (tối đa 3000 ký tự)').fill('[TEST] Missing source');
  const savedPromise = page.waitForResponse(
    (response) =>
      response.request().method() === 'POST' &&
      new URL(response.url()).pathname.endsWith('/agent-checks'),
  );
  await page.getByRole('button', { name: 'Lưu kết quả kiểm định', exact: true }).click();
  const saved = (await (await savedPromise).json()).data;
  await page.getByText('Đã lưu và đọc lại kết quả kiểm định.', { exact: true }).waitFor();
  assert.equal(saved.reviewerId, expertSession.id);
  assert.ok(saved.reviewedAt);
  report.fixtures.push({ id: saved.id, type: 'AGENT_CHECK' });
  pass('TC-17-08', 'Manual FAIL with category/note and server reviewer/time, read back in UI');
  for (const actor of [user, admin]) {
    for (const path of [
      '/knowledge/reviews',
      '/knowledge/feedback',
      '/knowledge/agent-checks',
      `/knowledge/agent-checks/${saved.id}`,
    ]) {
      await request(actor.context, 'GET', path, undefined, 403);
      report.permissions.push({ actor: actor === user ? 'USER' : 'ADMIN', path, status: 403 });
    }
    await request(
      actor.context,
      'POST',
      `/knowledge/reviews/${roleFixture.id}/decision`,
      { subjectType: 'ARTICLE', decision: 'RETURNED', version: 'a'.repeat(64), note: '[TEST]' },
      403,
    );
    await request(
      actor.context,
      'PATCH',
      `/knowledge/feedback/${feedbackIds[1]}`,
      { status: 'RESOLVED', note: '[TEST]' },
      403,
    );
    await request(
      actor.context,
      'POST',
      '/knowledge/agent-checks',
      { question: '[TEST]', answer: '[TEST]', references: [], verdict: 'PASS' },
      403,
    );
    for (const tab of ['', '?tab=feedback', '?tab=agent-checks']) {
      await actor.page.goto(`${origin}/#expert/review${tab}`);
      await actor.page.waitForFunction(() => !location.hash.startsWith('#expert/review'));
      assert.equal(
        await actor.page.getByRole('link', { name: 'Quản trị nội dung', exact: true }).count(),
        0,
      );
    }
  }
  pass(
    'TC-17-09',
    'USER/ADMIN denied for all private reads and writes, expert routes redirect without content',
  );
  await request(
    expert.context,
    'POST',
    `/knowledge/reviews/${roleFixture.id}/decision`,
    { subjectType: 'ARTICLE', decision: 'RETURNED', version: 'a'.repeat(64), note: '[TEST]' },
    403,
    false,
  );
  assert.equal(
    sql(`SELECT count(*) FROM knowledge.review_events WHERE subject_id='${roleFixture.id}';`),
    '0',
  );
  pass('CSRF', 'Missing CSRF is 403 with no decision');
  let refreshCount = 0;
  page.on('response', (response) => {
    if (new URL(response.url()).pathname.endsWith('/accounts/refresh') && response.status() === 200)
      refreshCount++;
  });
  await page.goto(`${origin}/#expert/review`);
  await page.getByLabel('Loại nội dung').selectOption('');
  await page.getByText('1 mục chờ duyệt', { exact: true }).waitFor();
  async function expireAccess() {
    const cookie = (await expert.context.cookies()).find((cookie) => cookie.name === 'HA_ACCESS');
    assert.ok(cookie);
    await expert.context.addCookies([
      { ...cookie, value: 'expired-for-acceptance', expires: Math.floor(Date.now() / 1000) + 3600 },
    ]);
  }
  for (const [tab, label] of [
    ['feedback', 'Phản hồi AI'],
    ['agent-checks', 'Kiểm định agent'],
    ['queue', 'Hàng đợi duyệt'],
  ]) {
    await expireAccess();
    const before = refreshCount;
    await page.getByRole('link', { name: label, exact: true }).click();
    if (tab === 'feedback') await page.getByText('1 phản hồi', { exact: true }).waitFor();
    else if (tab === 'agent-checks')
      await page.getByText('1 bản ghi kiểm định', { exact: true }).waitFor();
    else await page.getByText('1 mục chờ duyệt', { exact: true }).waitFor();
    assert.ok(refreshCount > before);
    report.refreshes.push({ tab, status: 'PASS' });
  }
  pass('SESSION_REFRESH', 'Expired access refreshes successfully for all three tabs');
  sql(
    `DELETE FROM accounts.user_roles WHERE user_id='${expertSession.id}' AND role='CONTENT_EXPERT';`,
  );
  try {
    await page.getByRole('button', { name: 'Làm mới', exact: true }).click();
    await page.getByText('Bạn không có quyền duyệt nội dung.', { exact: true }).waitFor();
    assert.equal(await page.locator('tbody tr').count(), 0);
    await request(expert.context, 'GET', '/knowledge/feedback', undefined, 403);
  } finally {
    sql(
      `INSERT INTO accounts.user_roles(user_id,role) VALUES ('${expertSession.id}','CONTENT_EXPERT') ON CONFLICT DO NOTHING;`,
    );
  }
  pass('ROLE_REVOCATION', 'Existing JWT loses access on next request; UI clears prior rows');
  const pending = (
    await request(expert.context, 'GET', `/knowledge/reviews/${roleFixture.id}?subjectType=ARTICLE`)
  ).data;
  await request(expert.context, 'POST', `/knowledge/reviews/${roleFixture.id}/decision`, {
    subjectType: 'ARTICLE',
    decision: 'RETURNED',
    version: pending.item.version,
    note: '[TEST] Acceptance finished',
  });
  await page.getByRole('button', { name: 'Làm mới', exact: true }).click();
  await page.getByRole('heading', { name: 'Không có nội dung chờ duyệt', exact: true }).waitFor();
  const refreshCookie = (await expert.context.cookies()).find(
    (cookie) => cookie.name === 'HA_REFRESH',
  );
  await expert.context.addCookies([{ ...refreshCookie, value: 'invalid-for-acceptance' }]);
  await expireAccess();
  await page.getByRole('link', { name: 'Phản hồi AI', exact: true }).click();
  await page.waitForURL('**/#login');
  pass('SESSION_EXPIRED', 'Invalid access and refresh return to login instead of replaying writes');
  assert.deepEqual(pageErrors, []);
  report.status = 'PASS';
  console.log('UC124 phase 6 acceptance PASS.');
} catch (error) {
  report.status = 'FAIL';
  report.error = error.message;
  throw error;
} finally {
  report.at = new Date().toISOString();
  await writeFile(`${output}/report.json`, JSON.stringify(report, null, 2));
  await browser?.close();
  await server.close();
}
