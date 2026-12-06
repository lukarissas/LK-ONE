import LoadingSkeleton from './LoadingSkeleton';
import { useEffect, useState } from 'react';
import { loyaltyPath } from '../portal-destination.mjs';

const products = {
  one: 'LK ONE',
  pos: 'LK POS',
  order: 'LK ORDER',
  loyalty: 'LK LOYALTY',
  commerce: 'LK COMMERCE',
};

export default function ProductAccess({ client, organizationId, organizationName, brandLogo, brandStyle, onOpenWorkspace }) {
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
    <section className="lk-product-access" aria-labelledby="product-access-heading">
      <div className="lk-brand-label" style={brandStyle}>{brandLogo && <img src={brandLogo} alt="" width="40" height="40" referrerPolicy="no-referrer" />}<h2 id="product-access-heading">Mis aplicaciones</h2></div>
      <p className="lk-muted">{organizationName}</p>
      {!result && <LoadingSkeleton label="Consultando licencias" />}
      {result?.error && <p role="alert">No se pudieron consultar las licencias. Intenta de nuevo más tarde.</p>}
      {result && !result.error && !licenses.length && <p>No hay licencias asignadas a tu rol en esta empresa.</p>}
      {licenses.length > 0 && <ul className="lk-product-list">
        {licenses.map(license => (
          <li className="lk-product-item" key={license.product}>
            <strong className="lk-brand-label"><img src="/lk-logo.png" alt="" width="32" height="32" />{products[license.product]}</strong>
            <span className="lk-product-status">{license.can_open ? 'Licencia vigente' : 'Acceso no disponible'}</span>
            {license.can_open && license.product === 'one' && (
              <button className="btn primary lk-product-action" type="button" onClick={onOpenWorkspace}>Abrir LK ONE</button>
            )}
            {license.can_open && license.product === 'loyalty' && (
              <a className="btn primary lk-product-action" href={loyaltyPath}>Abrir LK LOYALTY</a>
            )}
            {license.can_open && !['one', 'loyalty'].includes(license.product) && <p>Acceso desde el portal pendiente.</p>}
          </li>
        ))}
      </ul>}
    </section>
  );
}
