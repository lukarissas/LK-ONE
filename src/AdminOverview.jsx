import React, { useEffect, useState } from 'react';
import { client } from './staging-client';

const count = new Intl.NumberFormat('es');
const day = new Intl.DateTimeFormat('es', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const time = new Intl.DateTimeFormat('es', { dateStyle: 'short', timeStyle: 'short' });
const operations = { appointments: 'Citas', sales: 'Ventas', pos: 'Pedidos POS' };

function OverviewData({ data, products }) {
  const maxDaily = Math.max(1, ...data.daily.map(item => item.total));
  const metrics = [
    ['Empresas registradas', data.businesses],
    ['Altas en el periodo', data.new_businesses],
    ['Empresas con acceso vigente', data.businesses_with_access],
    ['Empresas con actividad registrada', data.businesses_with_activity]
  ];
  return <>
    <dl className="admin-metrics">{metrics.map(([label, value]) => <div className="admin-card" key={label}>
      <dt>{label}</dt><dd>{count.format(value)}</dd>
    </div>)}</dl>
    <div className="admin-results">
      <section className="admin-card">
        <h3>Actividad registrada</h3>
        <dl className="admin-metrics admin-activity">
          {Object.entries(operations).map(([id, label]) => <div key={id}>
            <dt>{label}</dt><dd>{count.format(data.activities[id])}</dd>
          </div>)}
          <div><dt>Movimientos de fidelización</dt><dd>{count.format(data.loyalty_movements)}</dd></div>
        </dl>
        <p className="admin-muted">Tendencia diaria de citas, ventas y pedidos POS registrados · UTC</p>
        <div className="admin-chart" aria-hidden="true">
          {data.daily.map(item => <div key={item.day} title={day.format(new Date(item.day)) + ' · ' + count.format(item.total)}>
            <span style={{ height: (100 * item.total / maxDaily) + '%' }} />
          </div>)}
        </div>
        <div className="admin-chart-labels" aria-hidden="true">
          <span>{day.format(new Date(data.daily[0].day))}</span>
          <span>{day.format(new Date(data.daily.at(-1).day))}</span>
        </div>
        <details>
          <summary>Ver cifras por día</summary>
          <div className="admin-table"><table>
            <thead><tr><th>Día (UTC)</th><th>Registros</th></tr></thead>
            <tbody>{data.daily.map(item => <tr key={item.day}><th scope="row">{day.format(new Date(item.day))}</th><td>{count.format(item.total)}</td></tr>)}</tbody>
          </table></div>
        </details>
      </section>
      <section className="admin-card">
        <h3>Adopción por producto</h3>
        <div className="admin-table"><table>
          <thead><tr><th>Producto</th><th>Activos</th><th>En prueba</th><th>Pruebas por vencer en 7 días</th><th>Solicitudes actualizadas en el periodo</th></tr></thead>
          <tbody>{Object.entries(products).map(([id, label]) => {
            const product = data.products[id];
            return <tr key={id}><th scope="row">{label}</th>
              <td>{count.format(product.active)}</td><td>{count.format(product.trial)}</td>
              <td>{count.format(product.trials_ending)}</td><td>{count.format(product.requests)}</td></tr>;
          })}</tbody>
        </table></div>
      </section>
      <section className="admin-card">
        <h3>Empresas con actividad reciente</h3>
        <p className="admin-muted">Hasta 20 empresas, ordenadas por el último registro de citas, ventas o pedidos POS.</p>
        {data.recent_businesses.length === 0 ? <p>Sin registros en el periodo.</p> :
          <div className="admin-table"><table>
            <thead><tr><th>Empresa</th><th>Citas</th><th>Ventas</th><th>Pedidos POS</th><th>Último registro</th></tr></thead>
            <tbody>{data.recent_businesses.map(business => <tr key={business.id}>
              <th scope="row">{business.name}</th><td>{count.format(business.appointments)}</td>
              <td>{count.format(business.sales)}</td><td>{count.format(business.pos)}</td>
              <td>{time.format(new Date(business.last_activity))}</td>
            </tr>)}</tbody>
          </table></div>}
      </section>
    </div>
  </>;
}

export default function AdminOverview({ token, products }) {
  const [days, setDays] = useState(30);
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState(null);

  useEffect(() => {
    let current = true;
    async function load() {
      try {
        const { data, error } = await client.rpc('platform_admin_overview', { period_days: days });
        if (current) setResult({ token, days, revision, data, error });
      } catch (error) {
        if (current) setResult({ token, days, revision, error });
      }
    }
    load();
    return () => { current = false; };
  }, [days, revision, token]);

  const loaded = result?.token === token && result.days === days && result.revision === revision;
  if (loaded && result.error?.code === '42501') return <p role="alert">Esta cuenta no tiene acceso a Lukaris Admin.</p>;

  return <section aria-labelledby="overview-title">
    <h2 id="overview-title">Resumen</h2>
    <div className="admin-actions">
      <label>Periodo <select value={days} onChange={event => setDays(Number(event.target.value))}>
        {[7, 30, 90].map(value => <option key={value} value={value}>Últimos {value} días</option>)}
      </select></label>
      <button type="button" className="admin-secondary" onClick={() => setRevision(value => value + 1)}>Actualizar</button>
    </div>
    {!loaded ? <p role="status">Cargando estadísticas…</p> :
      result.error ? <p role="alert">No se pudieron cargar las estadísticas.</p> :
      <OverviewData data={result.data} products={products} />}
  </section>;
}
