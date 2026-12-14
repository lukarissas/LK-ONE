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
    [{ ...one, can_open: false }], [{ ...one, product: 'unlisted' }],
    [{ ...one, organization_id: 'foreign' }]]) {
    const organizationId = licenses.find(license => license.can_open && members.some(member => member.organization_id === license.organization_id))?.organization_id ?? portal.organizationId;
    assert.deepEqual(selectPortalDestination(members, licenses), { ...portal, organizationId });
  }
  assert.deepEqual(selectPortalDestination(members, [one], new Error('unavailable')), portal);
});

test('opens Loyalty for a single license or an authorized product request', async () => {
  const { selectPortalDestination } = await import('../src/portal-destination.mjs');
  const loyalty = { ...one, product: 'loyalty' };
  const destination = { organizationId: 'beta', page: 'product-access', path: '/loyalty/' };
  assert.deepEqual(selectPortalDestination(members, [loyalty]), destination);
  assert.deepEqual(selectPortalDestination(members, [one, loyalty], null, { requestedProduct: 'loyalty' }), destination);
  assert.deepEqual(selectPortalDestination(members, [one], null, { requestedProduct: 'loyalty' }),
    { organizationId: 'beta', page: 'product-access' });
  assert.deepEqual(selectPortalDestination(members, [loyalty], null, { showApplications: true }),
    { organizationId: 'beta', page: 'product-access' });
});

test('opens Order, Commerce and POS only for an eligible membership and license', async () => {
  const { selectPortalDestination } = await import('../src/portal-destination.mjs');
  for (const product of ['order', 'commerce', 'pos']) {
    const license = { ...one, product };
    assert.deepEqual(selectPortalDestination(members, [one, license], null, { requestedProduct: product }),
      { organizationId: 'beta', page: product + '-pilot' });
    assert.equal(selectPortalDestination(members, [one, { ...license, can_open: false }], null,
      { requestedProduct: product }).page, 'product-access');
  }
});

test('honors an explicit LK ONE request without opening a different licensed product', async () => {
  const { selectPortalDestination } = await import('../src/portal-destination.mjs');
  const pos = { ...one, organization_id: 'alpha', product: 'pos' };
  const options = { requestedProduct: 'one' };
  assert.deepEqual(selectPortalDestination(members, [pos, one], null, options),
    { organizationId: 'beta', page: '' });
  assert.deepEqual(selectPortalDestination(members, [pos], null, options), portal);
});
