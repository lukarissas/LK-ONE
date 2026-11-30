import {useState} from 'react';
import WhatsAppMessages from './WhatsAppMessages';

const definitions=[
 ['appointmentReminder','Recordatorios de citas','24 y 4 horas antes'],
 ['followup','Seguimiento comercial','Después de una atención'],
 ['birthday','Cumpleaños','En la fecha del cumpleaños'],
 ['lowStock','Alertas de inventario','Al alcanzar el stock mínimo'],
 ['leadWelcome','Bienvenida','Al registrar un cliente']
];
export default function Automations({client,org,userId}){
 const key='lk-one-automation-drafts:'+org+':'+userId;
 const [rules,setRules]=useState(()=>{try{return JSON.parse(localStorage.getItem(key))||{}}catch{return {}}});
 const [status,setStatus]=useState('');
 function save(){try{localStorage.setItem(key,JSON.stringify(rules));setStatus('Configuración guardada en este navegador. No se han activado ejecuciones automáticas.')}catch{setStatus('No se pudo guardar la configuración.');}}
 return <section><h2>Automatizaciones</h2><p>Configura borradores de reglas y mensajes. La ejecución programada en servidor todavía no está conectada; guardar una regla no activa envíos automáticos.</p>
 <div className="lk-cards">{definitions.map(([id,title,trigger])=><article key={id}><h3>{title}</h3><p>{trigger}</p><label><input type="checkbox" checked={!!rules[id]?.requested} onChange={e=>setRules(old=>({...old,[id]:{...old[id],requested:e.target.checked}}))}/> Preparar regla</label><label>Mensaje o nota<textarea rows={3} maxLength={2000} value={rules[id]?.message||''} onChange={e=>setRules(old=>({...old,[id]:{...old[id],message:e.target.value}}))}/></label></article>)}</div>
 <button className="btn primary" onClick={save}>Guardar configuración</button><p role="status">{status}</p>
 <div className="lk-panel"><h3>Envío manual sin API</h3><WhatsAppMessages client={client} org={org}/></div></section>;
}
