const { test } = require('node:test');
const assert = require('node:assert/strict');

const members = [{ organization_id: 'alpha' }, { organization_id: 'beta' }];
const one = { organization_id: 'beta', product: 'one', can_open: true };
const portal = { organizationId: 'alpha', page: 'product-access' };

test('opens the authorized company for a single LK ONE license', async () => {
  const { selectPortalDestination } = await import('../src/portal-destination.mjs');
  assert.deepEqual(selectPortalDestination(members, [one]), { organizationId: 'beta', page: '' });
});

test('uses the portal for zero, multiple, unavailable or unsupported licenses', async () => {
  const { selectPortalDestination } = await import('../src/portal-destination.mjs');
  for (const licenses of [[], [one, { ...one, product: 'pos' }],
    [{ ...one, can_open: false }], [{ ...one, product: 'order' }],
    [{ ...one, organization_id: 'foreign' }]]) {
    assert.deepEqual(selectPortalDestination(members, licenses), portal);
  }
  assert.deepEqual(selectPortalDestination(members, [one], new Error('unavailable')), portal);
});
