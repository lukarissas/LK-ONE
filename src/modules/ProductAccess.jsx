import { useEffect, useState } from 'react';
import { loyaltyPath } from '../portal-destination.mjs';

const products = {
  one: 'LK ONE',
  pos: 'LK POS',
  order: 'LK ORDER',
  loyalty: 'LK LOYALTY',
  commerce: 'LK COMMERCE',
};

export default function ProductAccess({ client, organizationId, organizationName, onOpenWorkspace }) {
  const [result, setResult] = useState(null);

  useEffect(() => {
    let active = true;
    async function loadAccess() {
      const { data, error } = await client.rpc('list_product_access');
      if (active) setResult({ data, error });
    }
    loadAccess().catch(error => {
      if (active) setResult({ error });
    });
    return () => { active = false; };
  }, [client]);

  const licenses = (result?.data ?? []).filter(row => row.organization_id === organizationId);

  return (
    <section aria-labelledby="product-access-heading">
      <h2 id="product-access-heading">Mis aplicaciones</h2>
      <p>{organizationName}</p>
      {!result && <p role="status">Consultando licencias…</p>}
      {result?.error && <p role="alert">No se pudieron consultar las licencias. Intenta de nuevo más tarde.</p>}
      {result && !result.error && !licenses.length && <p>No hay licencias asignadas a tu rol en esta empresa.</p>}
      {licenses.length > 0 && <ul>
        {licenses.map(license => (
          <li key={license.product}>
            <strong>{products[license.product]}</strong>
            {' · '}
            {license.can_open ? 'Licencia vigente' : 'Acceso no disponible'}
            {license.can_open && license.product === 'one' && (
              <button type="button" onClick={onOpenWorkspace}>Abrir LK ONE</button>
            )}
            {license.can_open && license.product === 'loyalty' && (
              <p><a href={loyaltyPath}>Abrir LK LOYALTY</a></p>
            )}
            {license.can_open && !['one', 'loyalty'].includes(license.product) && <p>Acceso desde el portal pendiente.</p>}
          </li>
        ))}
      </ul>}
    </section>
  );
}
