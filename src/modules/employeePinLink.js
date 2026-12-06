const uuid = '[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}';
const employeeHash = new RegExp(`^#empleado=(${uuid}):(${uuid})$`, 'i');

export function getEmployeeFromLink(hash) {
  const match = employeeHash.exec(hash);
  return match ? { organization_id: match[1], user_id: match[2] } : null;
}

export function employeePinLink(origin, organization, user) {
  return `${origin}/#empleado=${organization}:${user}`;
}
