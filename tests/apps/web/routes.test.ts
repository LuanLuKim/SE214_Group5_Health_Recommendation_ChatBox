import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { resolveView } from '../../../apps/web/src/routes';

describe('customer and workspace routes', () => {
  it('uses the customer home for the root and unknown hashes', () => {
    assert.equal(resolveView(''), 'home');
    assert.equal(resolveView('#not-a-route'), 'home');
  });

  it('keeps the internal overview available at its explicit route', () => {
    assert.equal(resolveView('#overview'), 'overview');
  });

  it('routes registration and leaves out-of-scope customer pages as shells', () => {
    assert.equal(resolveView('#accounts'), 'register');
    assert.equal(resolveView('#knowledge'), 'knowledge');
    assert.equal(resolveView('#knowledge?article=123'), 'knowledge');
    assert.equal(resolveView('#knowledge?tab=facilities'), 'facilities');
  });
});
