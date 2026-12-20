import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  afterLogin,
  canAccessCustomerView,
  isCustomerView,
  requiredBackOfficeRole,
  requiresCustomerSession,
  requiresSession,
  resolveView,
  roleLandingView,
} from '../../../apps/web/src/routes';

describe('customer and workspace routes', () => {
  it('opens the public welcome page by default, including invalid links', () => {
    for (const hash of ['', '#', '#welcome', '#not-a-route']) {
      const view = resolveView(hash);
      assert.equal(view, 'welcome');
      assert.equal(isCustomerView(view), true);
      assert.equal(requiresSession(view), false);
    }
  });

  it('resumes only known personal actions after login and respects staff roles', () => {
    assert.equal(afterLogin(['USER'], '#login?next=chat'), 'chat');
    assert.equal(afterLogin(['USER'], '#login?next=health'), 'health');
    assert.equal(afterLogin(['USER'], '#login?next=admin'), 'home');
    assert.equal(afterLogin(['USER'], '#login?next=https://example.org'), 'home');
    assert.equal(afterLogin(['USER', 'ADMIN'], '#login?next=chat'), 'admin');
    assert.equal(afterLogin(['USER', 'CONTENT_EXPERT'], '#login?next=health'), 'expert');
  });

  it('keeps the internal overview available at its explicit route', () => {
    assert.equal(resolveView('#overview'), 'overview');
  });

  it('keeps the accounts module route and adds a dedicated registration route', () => {
    assert.equal(resolveView('#accounts'), 'accounts');
    assert.equal(resolveView('#register'), 'register');
    assert.equal(resolveView('#login'), 'login');
    assert.equal(resolveView('#forgot-password'), 'forgot-password');
    assert.equal(resolveView('#home'), 'home');
    assert.equal(resolveView('#safety'), 'safety');
    assert.equal(resolveView('#knowledge'), 'knowledge');
    assert.equal(resolveView('#knowledge?article=123'), 'knowledge');
    assert.equal(resolveView('#knowledge?tab=facilities'), 'facilities');
    assert.equal(resolveView('#health'), 'health');
    assert.equal(resolveView('#chat'), 'chat');
    assert.equal(resolveView('#lifestyle'), 'lifestyle');
  });

  it('only requires sign-in after session expiry on protected routes', () => {
    for (const hash of [
      '#knowledge',
      '#knowledge?article=123',
      '#knowledge?tab=facilities',
      '#register',
      '#login',
      '#forgot-password',
    ]) {
      assert.equal(requiresSession(resolveView(hash)), false, hash);
    }
    for (const hash of ['#chat', '#health', '#accounts', '#expert/reviews', '#admin/users']) {
      assert.equal(requiresSession(resolveView(hash)), true, hash);
    }
  });

  it('resolves protected role workspaces and customer transitions', () => {
    assert.equal(resolveView('#admin/users'), 'admin-users');
    assert.equal(resolveView('#expert/content'), 'expert-content');
    assert.equal(resolveView('#expert/reviews'), 'expert-review');
    assert.equal(requiredBackOfficeRole(resolveView('#expert/reviews')), 'CONTENT_EXPERT');
    assert.equal(requiredBackOfficeRole('admin-audit'), 'ADMIN');
    assert.equal(requiredBackOfficeRole('expert-rules'), 'CONTENT_EXPERT');
    assert.equal(requiredBackOfficeRole('home'), null);
    assert.equal(isCustomerView('home'), true);
    assert.equal(isCustomerView('admin-users'), false);
    assert.equal(canAccessCustomerView('home', false), false);
    assert.equal(canAccessCustomerView('knowledge', false), true);
    assert.equal(canAccessCustomerView('facilities', false), true);
    assert.equal(requiresCustomerSession('knowledge'), false);
    assert.equal(requiresCustomerSession('facilities'), false);
    assert.equal(requiresCustomerSession('chat'), true);
    assert.equal(requiresCustomerSession('health'), true);
    assert.equal(requiresCustomerSession('lifestyle'), true);
    assert.equal(isCustomerView('accounts'), true);
    assert.equal(requiresCustomerSession('accounts'), true);
    assert.equal(canAccessCustomerView('accounts', false), false);
    assert.equal(canAccessCustomerView('home', true), true);
    assert.equal(canAccessCustomerView('overview', false), true);
    assert.equal(roleLandingView(['USER']), 'home');
    assert.equal(roleLandingView(['USER', 'CONTENT_EXPERT']), 'expert');
    assert.equal(roleLandingView(['USER', 'CONTENT_EXPERT', 'ADMIN']), 'admin');
  });
});
