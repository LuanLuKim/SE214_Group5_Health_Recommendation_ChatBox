import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { backOfficeNavigation } from '../../../apps/web/src/modules/backoffice/backoffice-navigation';

describe('back-office navigation', () => {
  it('shows navigation for every assigned staff role', () => {
    const navigation = backOfficeNavigation(['ADMIN', 'CONTENT_EXPERT']);

    assert.deepEqual(
      navigation.groups.map(({ role }) => role),
      ['ADMIN', 'CONTENT_EXPERT'],
    );
    assert.equal(navigation.overview?.view, 'admin');
    assert.deepEqual(
      navigation.groups.flatMap(({ items }) => items.map(({ view }) => view)),
      [
        'admin-users',
        'admin-statistics',
        'admin-audit',
        'expert-content',
        'expert-rules',
        'expert-review',
      ],
    );
    assert.equal(
      [navigation.overview, ...navigation.groups.flatMap(({ items }) => items)].filter(
        (item) => item?.label === 'Tổng quan',
      ).length,
      1,
    );
  });

  it('omits navigation for roles the account does not have', () => {
    const navigation = backOfficeNavigation(['CONTENT_EXPERT']);
    const [group] = navigation.groups;

    assert.ok(group);
    assert.equal(navigation.overview, null);
    assert.equal(group.role, 'CONTENT_EXPERT');
    assert.deepEqual(
      group.items.map(({ view }) => view),
      ['expert', 'expert-content', 'expert-rules', 'expert-review'],
    );
  });
});
