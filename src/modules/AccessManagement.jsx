import React,{useEffect,useState} from 'react';
export default function AccessManagement({client,org}){
 const [rows,R]=useState([]),[error,E]=useState(''),[ready,Q]=useState(false);
 useEffect(()=>{let live=true;client.from('organization_members').select('user_id,role,active').eq('organization_id',org).order('role').then(({data,error})=>{if(!live)return;if(error)E(error.message);else R(data||[]);Q(true)});return()=>{live=false}},[client,org]);
 const labels={owner:'Propietario',admin:'Administrador',reception:'Recepción',professional:'Profesional',cashier:'Caja',warehouse:'Inventario',auditor:'Auditor'};
 return <section><h2>Accesos y permisos</h2><p>Inventario de cuentas de la empresa. La modificación de roles y PIN aún no está habilitada.</p>{error?<p role="alert">{error}</p>:!ready?<p>Consultando cuentas…</p>:<div className="lk-cards">{rows.map(r=><article key={r.user_id}><strong>{labels[r.role]||r.role}</strong><p>{r.active?'Activo':'Desactivado'}</p><small>ID: {r.user_id}</small></article>)}</div>}</section>
}