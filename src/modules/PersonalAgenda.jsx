import LoadingSkeleton from './LoadingSkeleton';
import React,{useEffect,useState} from 'react';
export default function PersonalAgenda({client,org}){
 const [rows,R]=useState([]),[error,E]=useState(''),[ready,Q]=useState(false);
 useEffect(()=>{let live=true;client.from('appointments').select('id,starts_at,ends_at,status').eq('organization_id',org).order('starts_at',{ascending:false}).limit(100).then(({data,error})=>{if(!live)return;if(error)E(error.message);else R(data||[]);Q(true)});return()=>{live=false}},[client,org]);
 const labels={pending:'Pendiente',confirmed:'Confirmada',completed:'Atendida',cancelled:'Cancelada'};
 return <section><h2>Mi agenda</h2><p>Últimas 100 citas asignadas a tu cuenta. Horas en zona del dispositivo.</p>{error?<p role="alert">{error}</p>:!ready?<LoadingSkeleton label="Cargando tu agenda" />:!rows.length?<p>No tienes citas asignadas.</p>:<div className="lk-cards">{rows.map(r=><article key={r.id}><strong>{new Date(r.starts_at).toLocaleString('es-CO')}</strong><p>Fin: {new Date(r.ends_at).toLocaleString('es-CO')}</p><p>{labels[r.status]||r.status}</p></article>)}</div>}</section>
}