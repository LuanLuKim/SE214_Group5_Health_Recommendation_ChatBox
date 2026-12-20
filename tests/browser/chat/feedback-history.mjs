// Run after npm run build with PLAYWRIGHT_CORE_PATH pointing at playwright-core.
// node tests/browser/chat/feedback-history.mjs
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { preview } from 'vite';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_CORE_PATH || 'playwright-core');
const server = await preview({
  configFile: false,
  root: fileURLToPath(new URL('../../../apps/web/', import.meta.url)),
  preview: { host: '127.0.0.1', port: 0 },
});
let browser;
try {
  browser = await chromium.launch({
    channel: process.env.BROWSER_CHANNEL || 'msedge',
    headless: true,
  });
  const page = await browser.newPage();
  page.setDefaultTimeout(8000);
  const sent = [],
    feedback = [],
    errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const session = {
    id: 'session-1',
    userId: 'test-user',
    messageCount: 4,
    createdAt: '2026-12-15T01:00:00Z',
    lastMessageAt: null,
  };
  const base = server.resolvedUrls.local[0];
  await page.route('**/*', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin !== new URL(base).origin) return route.abort();
    if (!url.pathname.startsWith('/api/')) return route.continue();
    if (url.pathname === '/api/v1/chat/messages') {
      sent.push(request.postDataJSON());
      const events = [
        {
          type: 'safety',
          data: { sessionId: session.id, status: 'EVALUATED', userMessageId: 'q' + sent.length },
        },
        { type: 'token', data: 'Test response ' + sent.length },
        { type: 'done', data: { status: 'COMPLETED', assistantMessageId: 'a' + sent.length } },
      ];
      return route.fulfill({
        contentType: 'text/event-stream',
        body: events.map((event) => 'data: ' + JSON.stringify(event) + '\n\n').join(''),
      });
    }
    if (url.pathname.endsWith('/feedback')) {
      feedback.push({ path: url.pathname, body: request.postDataJSON() });
      return route.fulfill({ json: { data: { id: 'ok' } } });
    }
    const responses = {
      '/api/v1/accounts/me/session': {
        id: session.userId,
        roles: ['USER'],
        displayName: 'Tester',
        currentTermsAccepted: true,
      },
      '/api/v1/csrf': { token: 'test' },
      '/api/v1/chat/sessions': [session],
      '/api/v1/chat/sessions/session-1': null,
    };
    if (!(url.pathname in responses)) return route.abort();
    return route.fulfill({ json: { data: responses[url.pathname] } });
  });
  await page.goto(base + '#chat', { waitUntil: 'networkidle' });
  const composer = page.locator('#chat-message-input');
  for (let n = 1; n <= 2; n++) {
    await composer.fill('Test ' + n);
    await page.locator('.chat-send-button').click();
    await page.getByText('Test response ' + n, { exact: true }).waitFor();
  }
  assert.equal(sent.length, 2);
  assert.equal(sent[1].sessionId, session.id);
  const helpful = page.getByRole('button', { name: 'Hữu ích', exact: true }).last();
  await helpful.click();
  const success = page.locator('.chat-feedback-success');
  await success.waitFor();
  await page.getByRole('button', { name: 'Chưa hữu ích', exact: true }).first().click();
  const note = page.locator('.chat-feedback-block textarea');
  await note.fill('Test draft');
  const history = page.locator('.chat-history-link');
  const back = page.locator('a[href="#chat"]').first();
  await history.click();
  await page.locator('.chat-history-item').waitFor();
  assert.equal(await composer.isVisible(), false);
  await back.click();
  await composer.waitFor();
  assert.equal(await success.isVisible(), true);
  assert.equal(await helpful.isDisabled(), true);
  assert.equal(await note.inputValue(), 'Test draft');
  assert.equal(feedback.length, 1);
  assert.equal(feedback[0].path, '/api/v1/chat/messages/a2/feedback');
  assert.equal(feedback[0].body.shareConversation, false);

  await history.click();
  await page.getByRole('button', { name: 'Xóa', exact: true }).click();
  await page.locator('.chat-danger-button').click();
  await page.locator('.chat-history-item').waitFor({ state: 'detached' });
  await back.click();
  await composer.waitFor();
  assert.equal(await page.locator('.chat-feedback-block').count(), 0);
  assert.deepEqual(errors, []);
  console.log(
    'PASS: feedback and draft retained across history, cleared on active session deletion.',
  );
} finally {
  await browser?.close();
  await server.close();
}
