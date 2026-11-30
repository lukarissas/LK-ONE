import React, {useEffect,useMemo,useState} from 'react';
import {createRoot} from 'react-dom/client';
import './appointments.css';

const KEY='lukaris-beta-v02';
const today=()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`};
const plus=(t,n)=>{let [h,m]=t.split(':').map(Number),v=h*60+m+n;return `${String(Math.floor(v/60)%24).padStart(2,'0')}:${String(v%60).padStart(2,'0')}`};
const mins=t=>{let [h,m]=t.split(':').map(Number);return h*60+m};
const duration=s=>Math.max(5,Number(s?.duration)||30);
const read=()=>{try{return window.LukarisCore.migrate(JSON.parse(localStorage.getItem(KEY)||'{}'))}catch{return window.LukarisCore.defaultDb()}};
function save(db){localStorage.setItem(KEY,JSON.stringify(db));window.dispatchEvent(new CustomEvent('lkone:appointments-updated'))}
function overlaps(a,b){return mins(a.start)<mins(b.end)&&mins(b.start)<mins(a.end)}
function App(){
 const [db,setDb]=useState(read),[date,setDate]=useState(today),[view,setView]=useState('day'),[show,setShow]=useState(false),[tab,setTab]=useState('agenda'),[notice,setNotice]=useState('');
 const [form,setForm]=useState({clientId:'',serviceId:'',date:today(),time:'09:00',workerId:'auto',notes:''});
 const [svc,setSvc]=useState({name:'',duration:60,bufferBefore:0,bufferAfter:10,price:0,category:'Spa'});
 const [client,setClient]=useState({name:'',phone:''});
 const [workerFilter,setWorkerFilter]=useState('all');
 useEffect(()=>{const fn=()=>setDb(read());window.addEventListener('storage',fn);window.addEventListener('lkone:appointments-updated',fn);return()=>{window.removeEventListener('storage',fn);window.removeEventListener('lkone:appointments-updated',fn)}},[]);
 const services=db.services||[],clients=db.clients||[],workers=(db.users||[]).filter(u=>u.active!==false&&['employee','manager','admin'].includes(u.role));
 const svcBy=id=>services.find(x=>x.id===Number(id));
 const clientBy=id=>clients.find(x=>x.id===Number(id));
 const staffBy=id=>(db.users||[]).find(x=>x.id===Number(id));
 const appts=useMemo(()=>[...(db.appointments||[])].filter(a=>a.date===date&&a.status!=='Cancelada').sort((a,b)=>a.time.localeCompare(b.time)),[db,date]);
 function setDbSave(next){setDb(next);save(next)}
 function availability(worker, dateValue, time, service, ignore=null){
  const user=staffBy(worker); if(!user)return false;
  const d=new Date(dateValue+'T12:00:00').getDay(),sch=user.schedule||{};
  if((db.workforce?.businessDaysOff||[]).some(x=>dateValue>=x.start&&dateValue<=x.end))return false;
  if((user.vacations||[]).some(x=>dateValue>=x.start&&dateValue<=x.end))return false;
  if(Array.isArray(sch.days)&&!sch.days.includes(d))return false;
  const start=mins(time)-Number(service.bufferBefore||0),end=mins(time)+duration(service)+Number(service.bufferAfter||0);
  if(sch.start&&start<mins(sch.start)||sch.end&&end>mins(sch.end))return false;
  for(const [a,b] of [[sch.breakStart,sch.breakEnd],[sch.break2Start,sch.break2End]])if(a&&b&&start<mins(b)&&end>mins(a))return false;
  return !(db.appointments||[]).some(x=>{
   if(x.id===ignore||x.date!==dateValue||['Cancelada','Pendiente de reprogramación'].includes(x.status)||Number(x.workerId)!==Number(worker))return false;
   const old=svcBy(x.serviceId)||{duration:30};
   return overlaps({start:plus(x.time,-Number(old.bufferBefore||0)),end:plus(x.time,duration(old)+Number(old.bufferAfter||0))},{start:plus(time,-Number(service.bufferBefore||0)),end:plus(time,duration(service)+Number(service.bufferAfter||0))});
  });
 }
 function autoAssign(dateValue,time,service){
  const eligible=workers.filter(w=>availability(w.id,dateValue,time,service));
  if(!eligible.length)return null;
  const counts=Object.fromEntries(eligible.map(w=>[w.id,(db.appointments||[]).filter(a=>a.workerId===w.id&&a.date===dateValue&&!['Cancelada','Pendiente de reprogramación'].includes(a.status)).length]));
  return eligible.sort((a,b)=>counts[a.id]-counts[b.id])[0].id;
 }
 function createAppointment(e){
  e.preventDefault();const service=svcBy(form.serviceId);
  if(!service||!clientBy(form.clientId)){setNotice('Selecciona un cliente y un servicio válidos.');return}
  const worker=form.workerId==='auto'?autoAssign(form.date,form.time,service):Number(form.workerId);
  if(!worker){setNotice('No hay profesionales disponibles para ese horario.');return}
  if(!availability(worker,form.date,form.time,service)){setNotice('El profesional no está disponible o existe un cruce de horarios.');return}
  const next=window.LukarisCore.clone(db);const id=window.LukarisCore.nextId(next);
  next.appointments.push({id,clientId:Number(form.clientId),serviceId:service.id,date:form.date,time:form.time,workerId:worker,status:'Confirmada',price:Number(service.price)||0,notes:form.notes||'',bufferBefore:Number(service.bufferBefore)||0,bufferAfter:Number(service.bufferAfter)||0,createdAt:new Date().toISOString()});
  setDbSave(next);setShow(false);setForm({...form,clientId:'',serviceId:'',notes:''});setNotice(`Cita creada y asignada a ${staffBy(worker)?.name||'profesional'}.`);
 }
 function addClient(e){e.preventDefault();const next=window.LukarisCore.clone(db);next.clients.push({id:window.LukarisCore.nextId(next),name:client.name.trim(),phone:client.phone.trim(),createdAt:new Date().toISOString()});setDbSave(next);setClient({name:'',phone:''});setNotice('Cliente agregado.')}
 function addService(e){e.preventDefault();const next=window.LukarisCore.clone(db);next.services.push({id:window.LukarisCore.nextId(next),...svc,duration:Number(svc.duration),bufferBefore:Number(svc.bufferBefore),bufferAfter:Number(svc.bufferAfter),price:Number(svc.price)});setDbSave(next);setSvc({name:'',duration:60,bufferBefore:0,bufferAfter:10,price:0,category:'Spa'});setNotice('Servicio agregado.')}
 function status(id,status){const next=window.LukarisCore.clone(db);const a=next.appointments.find(x=>x.id===id);if(a)a.status=status;setDbSave(next)}
 function cancel(id){if(!confirm('¿Cancelar esta cita?'))return;status(id,'Cancelada')}
 const upcoming=(db.appointments||[]).filter(a=>a.date>=today()&&!['Cancelada','Atendida'].includes(a.status)).length;
 const totalToday=appts.length;
 return <div className="lk-wrap">
  <header className="lk-head"><div><div className="eyebrow">LUKARIS · LK ONE 1.16.0</div><h1>Agenda & citas</h1><p>Gestión inteligente para spas, centros estéticos y servicios</p></div><div className="head-actions"><a href="./index.html">← Volver a LK ONE</a><button className="primary" onClick={()=>setShow(true)}>＋ Nueva cita</button></div></header>
  <section className="stats"><article><span>Citas del día</span><strong>{totalToday}</strong></article><article><span>Próximas citas</span><strong>{upcoming}</strong></article><article><span>Profesionales activos</span><strong>{workers.length}</strong></article><article><span>Servicios configurados</span><strong>{services.length}</strong></article></section>
  <nav className="tabs"><button className={tab==='agenda'?'active':''} onClick={()=>setTab('agenda')}>Agenda</button><button className={tab==='services'?'active':''} onClick={()=>setTab('services')}>Servicios y tiempos</button><button className={tab==='clients'?'active':''} onClick={()=>setTab('clients')}>Clientes</button><button className={tab==='staff'?'active':''} onClick={()=>setTab('staff')}>Equipo</button></nav>
  {notice&&<div className="notice" role="status">{notice}<button onClick={()=>setNotice('')}>×</button></div>}
  {tab==='agenda'&&<section className="panel"><div className="toolbar"><div><h2>Calendario</h2><p>Los tiempos de servicio y preparación bloquean la disponibilidad.</p></div><div className="filters"><input type="date" value={date} onChange={e=>setDate(e.target.value)}/><select value={workerFilter} onChange={e=>setWorkerFilter(e.target.value)}><option value="all">Todo el equipo</option>{workers.map(w=><option key={w.id} value={w.id}>{w.name}</option>)}</select><div className="switch"><button className={view==='day'?'selected':''} onClick={()=>setView('day')}>Día</button><button className={view==='week'?'selected':''} onClick={()=>setView('week')}>Semana</button></div></div></div>
   {view==='day'?<div className="agenda-list">{Array.from({length:13},(_,i)=>`${String(i+8).padStart(2,'0')}:00`).map(t=><div className="hour" key={t}><time>{t}</time><div className="hour-content">{appts.filter(a=>a.time>=t&&a.time<plus(t,60)&&(workerFilter==='all'||a.workerId===Number(workerFilter))).map(a=><div className="appointment" key={a.id}><div className="appt-time">{a.time} – {plus(a.time,duration(svcBy(a.serviceId)||{duration:30}))}</div><div className="appt-main"><b>{clientBy(a.clientId)?.name||'Cliente'}</b><span>{svcBy(a.serviceId)?.name||'Servicio'} · {staffBy(a.workerId)?.name||'Sin asignar'}</span>{a.notes&&<small>{a.notes}</small>}</div><span className="status">{a.status}</span><div className="appt-actions"><button onClick={()=>status(a.id,'Atendida')}>Atendida</button><button onClick={()=>cancel(a.id)}>Cancelar</button></div></div>)}</div></div>)}</div>:<div className="week-grid">{Array.from({length:7},(_,i)=>{let d=new Date(date+'T12:00:00');d.setDate(d.getDate()-d.getDay()+i);let key=`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;return <div key={key}><b>{d.toLocaleDateString('es',{weekday:'short',day:'numeric'})}</b>{(db.appointments||[]).filter(a=>a.date===key&&a.status!=='Cancelada').map(a=><div className="week-event">{a.time} · {clientBy(a.clientId)?.name||'Cliente'}<small>{svcBy(a.serviceId)?.name}</small></div>)}</div>})}</div>}
   {!workers.length&&<p className="empty">Todavía no hay profesionales configurados. Agrégalos en Configuración → Equipo en LK ONE.</p>}
  </section>}
  {tab==='services'&&<section className="panel"><h2>Catálogo de servicios</h2><p>Configura la duración real y el tiempo de preparación antes y después de cada tratamiento.</p><form className="form-grid" onSubmit={addService}><label>Nombre<input required value={svc.name} onChange={e=>setSvc({...svc,name:e.target.value})} placeholder="Masaje relajante"/></label><label>Duración (minutos)<input type="number" min="5" max="1440" value={svc.duration} onChange={e=>setSvc({...svc,duration:e.target.value})}/></label><label>Preparación antes (min)<input type="number" min="0" max="240" value={svc.bufferBefore} onChange={e=>setSvc({...svc,bufferBefore:e.target.value})}/></label><label>Limpieza/preparación después (min)<input type="number" min="0" max="240" value={svc.bufferAfter} onChange={e=>setSvc({...svc,bufferAfter:e.target.value})}/></label><label>Precio<input type="number" min="0" value={svc.price} onChange={e=>setSvc({...svc,price:e.target.value})}/></label><label>Categoría<input value={svc.category} onChange={e=>setSvc({...svc,category:e.target.value})}/></label><button className="primary">Guardar servicio</button></form><div className="service-list">{services.map(s=><article key={s.id}><b>{s.name}</b><span>{duration(s)} min de tratamiento</span><small>{s.bufferBefore||0} min antes · {s.bufferAfter||0} min después</small></article>)}</div></section>}
  {tab==='clients'&&<section className="panel"><h2>Clientes</h2><form className="form-grid two" onSubmit={addClient}><label>Nombre<input required value={client.name} onChange={e=>setClient({...client,name:e.target.value})}/></label><label>Teléfono<input value={client.phone} onChange={e=>setClient({...client,phone:e.target.value})}/></label><button className="primary">Agregar cliente</button></form><div className="service-list">{clients.map(c=><article key={c.id}><b>{c.name}</b><span>{c.phone||'Sin teléfono'}</span><small>{(db.appointments||[]).filter(a=>a.clientId===c.id).length} citas registradas</small></article>)}</div></section>}
  {tab==='staff'&&<section className="panel"><h2>Equipo y disponibilidad</h2><p>Los profesionales se administran desde Configuración → Equipo. Esta pantalla muestra su disponibilidad configurada.</p><div className="service-list">{workers.map(w=><article key={w.id}><b>{w.name} {w.lastName||''}</b><span>{w.station||w.role}</span><small>{w.schedule?.start||'09:00'} – {w.schedule?.end||'18:00'} · {w.schedule?.days?.length||6} días/semana</small></article>)}</div></section>}
  {show&&<div className="modal-back" onMouseDown={e=>e.target===e.currentTarget&&setShow(false)}><form className="modal" onSubmit={createAppointment}><button type="button" className="close" onClick={()=>setShow(false)}>×</button><h2>Nueva cita</h2><label>Cliente<select required value={form.clientId} onChange={e=>setForm({...form,clientId:e.target.value})}><option value="">Seleccionar cliente</option>{clients.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label><label>Servicio<select required value={form.serviceId} onChange={e=>setForm({...form,serviceId:e.target.value})}><option value="">Seleccionar servicio</option>{services.map(s=><option key={s.id} value={s.id}>{s.name} · {duration(s)} min</option>)}</select></label><div className="form-grid two"><label>Fecha<input required type="date" min={today()} value={form.date} onChange={e=>setForm({...form,date:e.target.value})}/></label><label>Hora<input required type="time" value={form.time} onChange={e=>setForm({...form,time:e.target.value})}/></label></div><label>Profesional<select value={form.workerId} onChange={e=>setForm({...form,workerId:e.target.value})}><option value="auto">Asignación automática equilibrada</option>{workers.map(w=><option key={w.id} value={w.id}>{w.name}</option>)}</select></label><label>Notas<textarea value={form.notes} onChange={e=>setForm({...form,notes:e.target.value})}/></label><button className="primary">Crear y reservar horario</button></form></div>}
  <footer>LK ONE 1.16.0 · Agenda React · Datos locales de este navegador · WhatsApp automático no conectado</footer>
 </div>
}
createRoot(document.getElementById('root')).render(<App/>);
