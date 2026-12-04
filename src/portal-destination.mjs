export const loyaltyPath = '/loyalty/';

export function selectPortalDestination(memberships, licenses, accessError, { requestedProduct, showApplications } = {}) {
  const firstOrganization = memberships[0]?.organization_id ?? '';
  const organizations = new Set(memberships.map(member => member.organization_id));
  const eligible = (licenses ?? []).filter(license =>
    license.can_open === true && organizations.has(license.organization_id)
  );

  if (!accessError && !showApplications) {
    const selected = requestedProduct === 'loyalty'
      ? eligible.find(license => license.product === 'loyalty')
      : eligible.length === 1 ? eligible[0] : null;
    if (selected?.product === 'one') return { organizationId: selected.organization_id, page: '' };
    if (selected?.product === 'loyalty') {
      return { organizationId: selected.organization_id, page: 'product-access', path: loyaltyPath };
    }
  }

  return { organizationId: (accessError ? null : eligible[0]?.organization_id) ?? firstOrganization, page: 'product-access' };
}
