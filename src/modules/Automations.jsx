import {useState,useEffect} from 'react';
import WhatsAppMessages from './WhatsAppMessages';

const definitions=[
 ['appointmentReminder','Recordatorios de citas','24 y 4 horas antes'],
 ['followup','Seguimiento comercial','Después de una atención'],
 ['birthday','Cumpleaños','En la fecha del cumpleaños'],
 ['lowStock','Alertas de inventario','Al alcanzar el stock mínimo'],
 ['leadWelcome','Bienvenida','Al registrar un cliente']
];
export default function Automations({client,org,userId}){
 const [rules,setRules]=useState({});
 const [status,setStatus]=useState('');
 const [ready,setReady]=useState(false);
 const [busy,setBusy]=useState(false);
 useEffect(()=>{let live=true;client.from('lk_automation_settings').select('rules').eq('organization_id',org).maybeSingle().then(({data,error})=>{if(!live)return;if(error){setStatus(error.message);return;}setRules(data?.rules||{});setReady(true);});return()=>{live=false};},[client,org]);
 async function save(){setBusy(true);try{const {error}=await client.from('lk_automation_settings').upsert({organization_id:org,rules},{onConflict:'organization_id'});if(error)throw error;setStatus('Configuración guardada en Supabase. No se han activado ejecuciones automáticas.');}catch(e){setStatus(e.message);}finally{setBusy(false);}}
 return <section><h2>Automatizaciones</h2><p>Configura borradores de reglas y mensajes. La ejecución programada en servidor todavía no está conectada; guardar una regla no activa envíos automáticos.</p>
 <div className="lk-cards">{definitions.map(([id,title,trigger])=><article key={id}><h3>{title}</h3><p>{trigger}</p><label><input type="checkbox" checked={!!rules[id]?.requested} onChange={e=>setRules(old=>({...old,[id]:{...old[id],requested:e.target.checked}}))}/> Preparar regla</label><label>Mensaje o nota<textarea rows={3} maxLength={2000} value={rules[id]?.message||''} onChange={e=>setRules(old=>({...old,[id]:{...old[id],message:e.target.value}}))}/></label></article>)}</div>
 <button className="btn primary" disabled={!ready||busy} onClick={save}>Guardar configuración</button><p role="status">{status}</p>
 <div className="lk-panel"><h3>Envío manual sin API</h3><WhatsAppMessages client={client} org={org}/></div></section>;
}
