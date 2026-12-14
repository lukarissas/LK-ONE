import LoadingSkeleton from './LoadingSkeleton';
import { useEffect, useState } from 'react';

export default function SalesReport({ client, org }) {
  const [branches, setBranches] = useState([]);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    client.from('branches').select('id,name').eq('organization_id', org).order('name').then(({ data, error }) => {
      if (!active) return;
      if (error) setError(error.message);
      else setBranches(data);
    });
    return () => { active = false; };
  }, [client, org]);

  async function report(event) {
    event.preventDefault();
    const { branch, from, to } = Object.fromEntries(new FormData(event.currentTarget));
    setResult(null);
    setError('');
    if (to < from) { setError('La fecha final debe ser igual o posterior a la inicial.'); return; }
    setBusy(true);
    try {
      const { data, error } = await client.rpc('lk_branch_sales_report', {
        p_org: org, p_branch: branch, p_from: from, p_to: to,
      });
      if (error) throw error;
      setResult(data);
    } catch (error) {
      setError(error.message);
    } finally {
      setBusy(false);
    }
  }

  return <section>
    <h2>Reporte de ventas</h2>
    <p>Ventas activas del período y sus cobros acumulados.</p>
    <form onSubmit={report}><fieldset disabled={busy || !branches.length}>
      <label>Sucursal<select name="branch" required>{branches.map(branch =>
        <option key={branch.id} value={branch.id}>{branch.name}</option>)}</select></label>
      <label>Desde<input type="date" name="from" required /></label>
      <label>Hasta<input type="date" name="to" required /></label>
      <button className="btn primary">Consultar</button>
    </fieldset></form>
    {error && <p role="alert">{error}</p>}
    {busy && <LoadingSkeleton label="Consultando ventas" />}
    {result?.length === 0 && <p>Sin ventas en este período.</p>}
    <div className="lk-cards">{result?.map(row => {
      const money = amount => new Intl.NumberFormat(undefined, { style: 'currency', currency: row.currency }).format(amount);
      return <article key={row.currency}>
        <strong>{row.currency} · {row.sales_count} ventas</strong>
        <p>Vendido: {money(row.gross)}</p><p>Cobrado: {money(row.collected)}</p>
        <p>Por cobrar: {money(row.outstanding)}</p><div className="lk-finance-bars" aria-label="Comparación de importes">{[["Vendido",row.gross],["Cobrado",row.collected],["Por cobrar",row.outstanding]].map(([label,value])=><div key={label}><div className="lk-dash-row"><span>{label}</span><strong>{money(value)}</strong></div><div className="lk-finance-track"><i style={{width:(Math.max(0,Number(value))/Math.max(1,Number(row.gross),Number(row.collected),Number(row.outstanding))*100)+"%"}}/></div></div>)}</div>
      </article>;
    })}</div>
  </section>;
}
