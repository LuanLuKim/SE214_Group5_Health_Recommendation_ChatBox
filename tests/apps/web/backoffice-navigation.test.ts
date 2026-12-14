import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { backOfficeNavigationGroups } from '../../../apps/web/src/modules/backoffice/backoffice-navigation';

describe('back-office navigation', () => {
  it('shows navigation for every assigned staff role', () => {
    const groups = backOfficeNavigationGroups(['ADMIN', 'CONTENT_EXPERT']);

    assert.deepEqual(
      groups.map(({ role }) => role),
      ['ADMIN', 'CONTENT_EXPERT'],
    );
    assert.deepEqual(
      groups.flatMap(({ items }) => items.map(({ view }) => view)),
      [
        'admin',
        'admin-users',
        'admin-statistics',
        'admin-audit',
        'expert',
        'expert-content',
        'expert-rules',
      ],
    );
  });

  it('omits navigation for roles the account does not have', () => {
    const [group] = backOfficeNavigationGroups(['CONTENT_EXPERT']);

    assert.ok(group);
    assert.equal(group.role, 'CONTENT_EXPERT');
    assert.deepEqual(
      group.items.map(({ view }) => view),
      ['expert', 'expert-content', 'expert-rules'],
    );
  });
});
