export function selectPortalDestination(memberships, licenses, accessError) {
  const firstOrganization = memberships[0]?.organization_id ?? '';
  const organizations = new Set(memberships.map(member => member.organization_id));
  const eligible = (licenses ?? []).filter(license =>
    license.can_open === true && organizations.has(license.organization_id)
  );

  if (!accessError && eligible.length === 1 && eligible[0].product === 'one') {
    return { organizationId: eligible[0].organization_id, page: '' };
  }

  return { organizationId: firstOrganization, page: 'product-access' };
}
