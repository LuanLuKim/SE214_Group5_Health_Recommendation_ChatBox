import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import CustomerShellPage from '../../../apps/web/src/modules/customer/CustomerShellPage';
import KnowledgePage from '../../../apps/web/src/modules/knowledge/Page';
import ChatPage from '../../../apps/web/src/modules/chat/Page';
import { CustomerHeader } from '../../../apps/web/src/components/CustomerHeader';
import { AccountSessionContext } from '../../../apps/web/src/lib/session-context';
import { backOfficeNavigation } from '../../../apps/web/src/modules/backoffice/backoffice-navigation';

describe('frontend layout consistency and guest entry', () => {
  it('renders customer home with header, footer, and guest login badges when unauthenticated', () => {
    const guestHtml = renderToStaticMarkup(
      createElement(CustomerShellPage, { displayName: '', isAuthenticated: false }),
    );
    assert.ok(guestHtml.includes('knowledge-header'));
    assert.ok(guestHtml.includes('customer-footer'));
    assert.ok(guestHtml.includes('Đăng nhập để trò chuyện'));
    assert.ok(guestHtml.includes('Đọc bài viết'));
    assert.ok(!guestHtml.includes('#chat?view=history'));
    assert.ok(guestHtml.includes('href="#login?next=chat"'));
    assert.ok(guestHtml.includes('Kiến thức sức khỏe'));
    assert.ok(guestHtml.includes('href="#health"'));
    assert.ok(guestHtml.includes('href="#chat"'));
    assert.equal(guestHtml.match(/href="#chat"/g)?.length, 1);
    assert.ok(guestHtml.includes('aria-controls="customer-navigation"'));
    assert.ok(!guestHtml.includes('customer-tabs'));
    assert.ok(guestHtml.includes('href="#lifestyle"'));

    const session = {
      id: 'user-test',
      email: 'user@example.test',
      displayName: 'Minh Anh',
      roles: ['USER'],
      currentTermsVersion: 'v1',
      currentTermsAccepted: true,
    };
    const userHtml = renderToStaticMarkup(
      createElement(
        AccountSessionContext.Provider,
        { value: { provided: true, session, loading: false } },
        createElement(CustomerShellPage, { displayName: session.displayName, isAuthenticated: true }),
      ),
    );
    assert.ok(userHtml.includes('Xin chào, Minh Anh'));
    assert.ok(userHtml.includes('href="#chat?view=history"'));
    assert.ok(!userHtml.includes('Cần đăng nhập'));
  });

  it('renders all 6 customer navigation links consistently for guests in CustomerHeader', () => {
    const html = renderToStaticMarkup(createElement(CustomerHeader, { active: 'home' }));
    for (const href of [
      '#home',
      '#knowledge',
      '#knowledge?tab=facilities',
      '#health',
      '#chat',
      '#lifestyle',
    ]) {
      assert.ok(html.includes(`href="${href}"`), href);
    }
    assert.ok(!html.includes('#overview'));
  });

  it('renders unified CustomerHeader and customer-footer on Knowledge and Chat pages', () => {
    const knowledgeHtml = renderToStaticMarkup(createElement(KnowledgePage));
    assert.ok(knowledgeHtml.includes('knowledge-header'));
    assert.ok(knowledgeHtml.includes('customer-footer'));
    assert.ok(!knowledgeHtml.includes('#overview'));

    const chatHtml = renderToStaticMarkup(createElement(ChatPage));
    assert.ok(chatHtml.includes('knowledge-header'));
    assert.ok(!chatHtml.includes('chat-header'));
    assert.ok(chatHtml.includes('customer-footer'));
  });

  it('gives every back-office navigation item an icon and unifies BackOfficeShellPage', () => {
    const expertNav = backOfficeNavigation(['CONTENT_EXPERT']);
    for (const group of expertNav.groups) {
      for (const item of group.items) {
        assert.ok(item.icon.trim().length > 0, `Missing icon for ${item.view}`);
      }
    }

    const shellSource = readFileSync(
      new URL('../../../apps/web/src/modules/backoffice/BackOfficeShellPage.tsx', import.meta.url),
      'utf8',
    );
    assert.ok(shellSource.includes('AuthoringWorkspace'));
    assert.ok(shellSource.includes('backoffice-footer'));
    assert.ok(!shellSource.includes('review-page'));

    const appSource = readFileSync(
      new URL('../../../apps/web/src/App.tsx', import.meta.url),
      'utf8',
    );
    assert.ok(!appSource.includes('app-shell'));
    assert.ok(!appSource.includes('#overview'));

    const loginSource = readFileSync(
      new URL('../../../apps/web/src/modules/accounts/LoginPage.tsx', import.meta.url),
      'utf8',
    );
    assert.ok(loginSource.includes('promptMessage'));
    assert.ok(loginSource.includes('href="#home"'));
    assert.ok(loginSource.includes('href="#knowledge"'));
  });
});
