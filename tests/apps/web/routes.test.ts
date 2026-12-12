import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { resolveView } from '../../../apps/web/src/routes';

describe('customer and workspace routes', () => {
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
    assert.equal(resolveView('#home'), 'home');
    assert.equal(resolveView('#safety'), 'safety');
    assert.equal(resolveView('#knowledge'), 'knowledge');
    assert.equal(resolveView('#knowledge?article=123'), 'knowledge');
    assert.equal(resolveView('#knowledge?tab=facilities'), 'facilities');
    assert.equal(resolveView('#health'), 'health');
    assert.equal(resolveView('#chat'), 'chat');
    assert.equal(resolveView('#lifestyle'), 'lifestyle');
  });
});
