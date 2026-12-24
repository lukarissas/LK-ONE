import LoadingSkeleton from './LoadingSkeleton';
import DistributionChart from './DistributionChart';
import React, {useEffect,useState} from 'react';
import {appointmentTone,DASHBOARD_PERIODS,formatDelta,salesWindows} from './dashboard-periods.mjs';

const metrics=[
  ['Ventas registradas','sales','$'],['Clientes','customers','♙'],['Citas','appointments','▦'],
  ['Servicios','services','✦'],['Empleados','employees','♧'],['Registros de inventario','inventory_levels','▤']
];
const changeLabels=['Nuevos clientes','Ventas registradas','Citas programadas'];

function SalesChart({buckets,days}) {
  const max=Math.max(1,...buckets.map(row=>row.value));
  const total=buckets.reduce((sum,row)=>sum+row.value,0);
  return <article className="lk-dash-panel lk-sales-chart">
    <div className="lk-dash-row lk-chart-heading"><div><h3>Evolución de ventas</h3><p className="sub">{days} días · cantidad de ventas, no importe</p></div><strong className="lk-chart-total">{total.toLocaleString('es')}</strong></div>
    <div className="lk-sales-plot" aria-hidden="true">
      <div className="lk-sales-axis"><span>{max}</span><span>0</span></div>
      <div className="lk-sales-columns">{buckets.map((row,index)=><div className="lk-sales-column" key={index}>
        <i style={{height:(row.value/max*100)+'%'}}/>
      </div>)}</div>
    </div>
    <div className="lk-chart-date-range" aria-hidden="true"><span>{buckets[0]?.label}</span><span>{buckets.at(-1)?.label}</span></div>
    <details className="lk-chart-data"><summary>Ver datos de la gráfica</summary>
      <dl>{buckets.map(row=><div key={row.start}><dt>{row.label}</dt><dd>{row.value}</dd></div>)}</dl>
    </details>
  </article>;
}

export default function Dashboard({client,org,onNavigate}) {
  const [days,setDays]=useState(7),[refresh,R]=useState(0),[data,D]=useState(null),[error,E]=useState('');
  useEffect(()=>{
    let live=true;D(null);E('');
    async function load(){
      const now=new Date(),end=now.toISOString(),start=new Date(+now-days*86400000).toISOString(),previous=new Date(+now-2*days*86400000).toISOString();
      async function count(table,field,from,to){
        let query=client.from(table).select('*',{count:'exact',head:true}).eq('organization_id',org);
        if(field)query=query.gte(field,from).lt(field,to);
        const {count,error}=await query;
        if(error)throw error;
        if(typeof count!=='number')throw new Error('No se pudo obtener un indicador.');
        return count;
      }
      const totals=await Promise.all(metrics.map(([,table])=>count(table)));
      const changes=await Promise.all(['customers','sales','appointments'].map(async table=>{
        const field=table==='appointments'?'starts_at':'created_at';
        return [await count(table,field,start,end),await count(table,field,previous,start)];
      }));
      const buckets=await Promise.all(salesWindows(now,days).map(async row=>({...row,value:await count('sales','created_at',row.start,row.end)})));
      const {data:recent,error}=await client.from('appointments').select('id,starts_at,status').eq('organization_id',org).gte('starts_at',end).order('starts_at').limit(6);
      if(error)throw error;
      const statuses=[['Confirmada','#399b83'],['Pendiente','#d5a34b'],['Atendida','var(--brand)'],['Cancelada','#d46b72'],['Pendiente de reprogramación','#8795a8']];
      const statusCounts=await Promise.all(statuses.map(async ([label,color])=>{
        const {count,error}=await client.from('appointments').select('*',{count:'exact',head:true}).eq('organization_id',org).gte('starts_at',start).lt('starts_at',end).eq('status',label);
        if(error)throw error;return {label,color,value:count??0};
      }));
      const other=changes[2][0]-statusCounts.reduce((sum,row)=>sum+row.value,0);
      if(other>0)statusCounts.push({label:'Otros estados',color:'#78808a',value:other});
      if(live)D({totals,changes,buckets,recent:recent??[],statusCounts});
    }
    load().catch(error=>{if(live)E(error.message||'No se pudieron consultar los indicadores.')});
    return()=>{live=false};
  },[client,org,days,refresh]);

  return <section className="lk-premium-dashboard">
    <header className="heading lk-dashboard-heading"><div><h1 className="h1">Panel de control</h1><p className="sub">Indicadores y actividad de tu empresa</p></div><button className="btn" onClick={()=>R(x=>x+1)}>Actualizar</button></header>
    <div className="lk-period-switch" role="group" aria-label="Período de indicadores">
      {DASHBOARD_PERIODS.map(period=><button type="button" className="btn" key={period} aria-pressed={days===period} onClick={()=>setDays(period)}>{period} días</button>)}
    </div>
    {error&&<p role="alert">No se pudieron cargar los indicadores: {error}</p>}
    <div aria-busy={!data&&!error}>
      {!data&&!error&&<LoadingSkeleton label="Consultando indicadores"/>}
      {data&&<>
        <div className="dashboard-grid">{metrics.map(([label,table,icon],index)=><button className={'metric-card'+(table==='sales'?' lk-primary-metric':'')} key={table} onClick={()=>onNavigate(table)}>
          <span className="metric-icon" aria-hidden="true">{icon}</span><span className="metric-label">{label}</span>
          <strong>{data.totals[index].toLocaleString('es')}</strong><small>Total registrado</small>
          {table==='sales'&&<span className="lk-metric-period">{data.changes[1][0]} en {days} días · {formatDelta(...data.changes[1])} frente al período anterior</span>}
        </button>)}</div>
        <div className="lk-dash-panels">
          <SalesChart buckets={data.buckets} days={days}/>
          <article className="lk-dash-panel"><h3>Comparativa de actividad</h3><p className="sub">Últimos {days} días frente al período anterior</p>
            {changeLabels.map((label,index)=>{const pair=data.changes[index];return <div className="lk-dash-row lk-activity-row" key={label}><span>{label}</span><strong>{pair[0]}</strong><small>{formatDelta(...pair)} vs. anterior</small></div>})}
          </article>
          <article className="lk-dash-panel"><div className="lk-dash-row lk-chart-heading"><h3>Próximas citas</h3><button className="btn" onClick={()=>onNavigate('appointments')}>Abrir agenda</button></div>
            {data.recent.length===0&&<p className="sub">Sin citas próximas registradas.</p>}
            <ul className="lk-appointment-list">{data.recent.map(appointment=><li key={appointment.id}>
              <div><strong>{new Date(appointment.starts_at).toLocaleDateString('es',{weekday:'short',day:'numeric',month:'short'})}</strong>
                <small>{new Date(appointment.starts_at).toLocaleTimeString('es',{hour:'2-digit',minute:'2-digit'})}</small></div>
              <span className="lk-appointment-status" data-tone={appointmentTone(appointment.status)}>{appointment.status||'Sin estado'}</span>
            </li>)}</ul>
          </article>
          <DistributionChart title={'Estados de citas · últimos '+days+' días'} items={data.statusCounts}/>
        </div>
      </>}
    </div>
    <article className="lk-dash-panel lk-quick-actions"><h3>Accesos rápidos</h3><div className="lk-grid">
      {[['Nueva cita','appointments'],['Reportes financieros','reports'],['Clientes','customers'],['Finanzas','cash_registers'],['Inventario','inventory_levels'],['Operaciones','work_orders'],['WhatsApp','messages'],['Configuración','organization_settings']].map(([label,table])=><button className="btn" key={table} onClick={()=>onNavigate(table)}>{label}</button>)}
    </div></article>
  </section>;
}
