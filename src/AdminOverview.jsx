import React, { useEffect, useState } from 'react';
import { client } from './staging-client';
import { summarizeOverview } from './admin-metrics.mjs';

const count = new Intl.NumberFormat('es');
const day = new Intl.DateTimeFormat('es', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const palette = ['#3068bb', '#cf7725', '#198467', '#8d57bf', '#bc466c'];
const percentage = new Intl.NumberFormat('es', { style: 'percent', maximumFractionDigits: 1 });

function AccessPie({ data, products }) {
  const segments = Object.entries(products).map(([id, label], index) => ({
    id, label, color: palette[index], value: data.products[id].active + data.products[id].trial
  }));
  const total = segments.reduce((sum, item) => sum + item.value, 0);
  if (total === 0) return <p>Sin accesos vigentes.</p>;

  let start = 0;
  const stops = segments.filter(item => item.value > 0).map(item => {
    const end = start + (item.value / total) * 100;
    const stop = item.color + ' ' + start + '% ' + end + '%';
    start = end;
    return stop;
  });

  return <div className="admin-pie-layout">
    <div className="admin-pie" aria-hidden="true" style={{ background: 'conic-gradient(' + stops.join(', ') + ')' }} />
    <ul className="admin-pie-legend">
      {segments.map(item => <li key={item.id}>
        <span aria-hidden="true" style={{ backgroundColor: item.color }} />
        <strong>{item.label}</strong> · {count.format(item.value)} · {percentage.format(item.value / total)}
      </li>)}
    </ul>
  </div>;
}

function OverviewData({ data, products, summary, days }) {
  const maxDaily = Math.max(1, ...data.daily.map(item => item.total));
  const metrics = [
    ['Empresas registradas', data.businesses, 'Total de empresas'],
    ['Altas en el periodo', data.new_businesses, 'Últimos ' + days + ' días'],
    ['Empresas con acceso vigente', data.businesses_with_access, 'Empresas únicas'],
    ['Accesos activos', summary.active, 'Por producto · no equivale a ingresos'],
    ['Accesos en prueba', summary.trial, 'Por producto'],
    ['Pruebas por vencer', summary.trials_ending, 'Próximos 7 días'],
    ['Solicitudes actualizadas', summary.requests, 'Últimos ' + days + ' días']
  ];
  return <>
    <dl className="admin-metrics">{metrics.map(([label, value, note]) => <div className="admin-card" key={label}>
      <dt>{label}</dt><dd>{count.format(value)}<small>{note}</small></dd>
    </div>)}</dl>
    {summary.trials_ending > 0 && <aside className="admin-card admin-attention" aria-label="Seguimiento de pruebas">
      <strong>{count.format(summary.trials_ending)} {summary.trials_ending === 1 ? 'prueba vence' : 'pruebas vencen'} en los próximos 7 días.</strong>
      <p>Consulta la distribución por producto para planificar el seguimiento. Los datos no identifican empresas ni personas.</p>
    </aside>}
    <div className="admin-results">
      <section className="admin-card">
        <h3>Altas diarias de empresas</h3>
        <p className="admin-muted">Registros por día · UTC</p>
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
      <section className="admin-card admin-adoption">
        <h3>Adopción por producto</h3>
        <p className="admin-muted">Las solicitudes corresponden al periodo seleccionado.</p>
        <ul className="admin-products">
          {Object.entries(products).map(([id, label], index) => {
            const product = data.products[id];
            return <li key={id} className="admin-product">
              <h4><span aria-hidden="true" style={{ backgroundColor: palette[index] }} />{label}</h4>
              <dl>
                <div><dt>Activos</dt><dd>{count.format(product.active)}</dd></div>
                <div><dt>En prueba</dt><dd>{count.format(product.trial)}</dd></div>
                <div><dt>Pruebas por vencer en 7 días</dt><dd>{count.format(product.trials_ending)}</dd></div>
                <div><dt>Solicitudes actualizadas</dt><dd>{count.format(product.requests)}</dd></div>
              </dl>
            </li>;
          })}
        </ul>
      </section>
      <section className="admin-card">
        <h3>Distribución de accesos vigentes</h3>
        <p className="admin-muted">{count.format(summary.totalAccesses)} accesos activos y en prueba. Una empresa con dos productos aporta dos accesos.</p>
        <AccessPie data={data} products={products} />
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
        if (current) setResult({ token, days, revision, data, error, receivedAt: Date.now() });
      } catch (error) {
        if (current) setResult({ token, days, revision, error });
      }
    }
    load();
    return () => { current = false; };
  }, [days, revision, token]);

  const loaded = result?.token === token && result.days === days && result.revision === revision;
  if (loaded && result.error?.code === '42501') return <p role="alert">Esta cuenta no tiene acceso a Lukaris Admin.</p>;
  const summary = loaded && !result.error ? summarizeOverview(result.data, Object.keys(products), days) : null;

  return <section aria-labelledby="overview-title">
    <div className="admin-overview-header">
      <h2 id="overview-title">Resumen</h2>
      <div className="admin-actions">
      <label>Periodo <select value={days} onChange={event => setDays(Number(event.target.value))}>
        {[7, 30, 90].map(value => <option key={value} value={value}>Últimos {value} días</option>)}
      </select></label>
      <button type="button" className="admin-secondary" disabled={!loaded} onClick={() => setRevision(value => value + 1)}>{loaded ? 'Actualizar' : 'Actualizando…'}</button>
      </div>
    </div>
    {!loaded ? <div className="admin-card admin-loading" role="status">Cargando estadísticas…</div> :
      !summary ? <div className="admin-card admin-feedback" role="alert">
        <strong>No se pudieron cargar estadísticas válidas.</strong>
        <p>Intenta actualizar de nuevo. No se mostrarán cifras estimadas ni incompletas.</p>
      </div> : <>
        <p className="admin-muted admin-updated" role="status">Actualizado a las {new Intl.DateTimeFormat('es', {hour:'2-digit',minute:'2-digit'}).format(result.receivedAt)} (hora local) · Altas y solicitudes en UTC</p>
        <OverviewData data={result.data} products={products} summary={summary} days={days} />
      </>}
  </section>;
}
