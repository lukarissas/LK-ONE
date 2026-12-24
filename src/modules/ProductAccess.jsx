import LoadingSkeleton from './LoadingSkeleton';
import { useEffect, useState } from 'react';
import { loyaltyPath } from '../portal-destination.mjs';

const products = {
  one: ['LK ONE', 'Gestión del negocio'],
  pos: ['LK POS', 'Punto de venta y caja'],
  order: ['LK ORDER', 'Pedidos, mesas y cocina'],
  loyalty: ['LK LOYALTY', 'Puntos y recompensas'],
  commerce: ['LK COMMERCE', 'Catálogo y tienda en línea'],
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

  const licenses = Object.keys(products).flatMap(product => (result?.data ?? [])
    .filter(row => row.organization_id === organizationId && row.product === product));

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
            <img className="lk-product-mark" src="/lk-logo.png" alt="" width="42" height="42" />
            <div><strong>{products[license.product][0]}</strong>
              <p className="lk-product-description">{products[license.product][1]}</p>
              {license.can_open && <span className="lk-product-status">
                {license.state === 'trial' ? 'Prueba activa' : 'Licencia activa'}
              </span>}
            </div>
            {license.can_open ? license.product === 'one' ? (
              <button className="btn primary lk-product-action" type="button" onClick={onOpenWorkspace} aria-label="Abrir LK ONE">Abrir</button>
            ) : (
              <a className="btn primary lk-product-action" href={license.product === 'loyalty' ? loyaltyPath : '/' + license.product + '/'}
                aria-label={'Abrir ' + products[license.product][0]}>Abrir</a>
            ) : <span className="lk-product-status">Acceso no disponible</span>}
          </li>
        ))}
      </ul>}
    </section>
  );
}
