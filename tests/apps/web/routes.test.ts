import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  canAccessCustomerView,
  canUsePersonalWorkspace,
  isCustomerView,
  requiredBackOfficeRole,
  requiresCustomerSession,
  requiresSession,
  checksSession,
  resolveView,
  roleLandingView,
} from '../../../apps/web/src/routes';

describe('customer and workspace routes', () => {
  it('keeps personal data out of staff workspaces even with USER and a direct link', () => {
    for (const roles of [
      ['ADMIN'],
      ['CONTENT_EXPERT'],
      ['ADMIN', 'USER'],
      ['USER', 'CONTENT_EXPERT'],
      ['CONTENT_EXPERT', 'ADMIN'],
      ['USER', 'ADMIN', 'CONTENT_EXPERT'],
    ]) {
      for (const hash of ['#health', '#home', '#chat?session=1', '#lifestyle?tab=reminders']) {
        assert.equal(canUsePersonalWorkspace(resolveView(hash), roles), false, hash);
        assert.equal(canUsePersonalWorkspace(resolveView(hash), ['USER']), true, hash);
      }
      for (const hash of ['#accounts', '#knowledge', '#knowledge?tab=facilities']) {
        assert.equal(canUsePersonalWorkspace(resolveView(hash), roles), true, hash);
      }
    }
    assert.equal(canUsePersonalWorkspace('chat', []), false);
    assert.equal(requiredBackOfficeRole(resolveView('#health?view=statistics')), 'ADMIN');
  });

  it('keeps the main overview as the root and fallback route', () => {
    assert.equal(resolveView(''), 'overview');
    assert.equal(resolveView('#not-a-route'), 'overview');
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

  it('checks registration for an existing session without requiring sign-in', () => {
    assert.equal(checksSession(resolveView('#register')), true);
    assert.equal(requiresSession(resolveView('#register')), false);
    assert.equal(checksSession(resolveView('#home')), true);
    assert.equal(checksSession(resolveView('#login')), false);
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
