import WhatsAppMessages from './modules/WhatsAppMessages';
import Appearance, { useAppearance } from './modules/Appearance';
import PasswordAccess from './modules/PasswordAccess';
import React,{useState,useEffect} from 'react';
import Customers from './modules/Customers';
import Catalog from './modules/Catalog';
import Dashboard from './modules/Dashboard';
import Workforce from './modules/Workforce';
import AccessManagement from './modules/AccessManagement';
import PersonalAgenda from './modules/PersonalAgenda';
import EmployeePinLogin from './modules/EmployeePinLogin';
import { getEmployeeFromLink } from './modules/employeePinLink';
import Appointments from './modules/Appointments';
import Operations from './modules/Operations';
import SalesReport from './modules/SalesReport';
import '../styles.css';
import './workspace.css';
import {createRoot} from 'react-dom/client';
import {createClient} from '@supabase/supabase-js';
const envUrl=import.meta.env.VITE_SUPABASE_URL?.trim();
const envKey=import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim();
// Public browser configuration for staging only. Never use a secret/service-role key here.
const url=envUrl;
const key=envKey;
const missing=[!url?.trim()&&'VITE_SUPABASE_URL',!key?.trim()&&'VITE_SUPABASE_PUBLISHABLE_KEY'].filter(Boolean);
let client=null, configError='';
if(missing.length) configError='Faltan variables de compilación: '+missing.join(', ');
else if(!key.startsWith('sb_publishable_')) configError='Se requiere una clave pública sb_publishable_.';
else {try {if(new URL(url).origin!=='https://svyszbhdrvtgwvljmyhk.supabase.co'||new URL(url).pathname!=='/') throw new Error(); client=createClient(url.trim(),key.trim(),{auth:{flowType:'pkce'}});}catch{configError='Configuración inválida: este entorno solo admite LK-ONE-STAGING.';}}


const modules=[
 ['pos_orders','LK POS',''],
 ['cash_registers','Caja',''],
 ['appointments','Agenda','starts_at,ends_at,status'],
 ['customers','Clientes','name,email,phone'],
 ['sales','Ventas y pagos',''],
 ['quotes','Cotizaciones',''],
 ['reports','Reportes',''],
 ['services','Servicios','name,duration_minutes,price'],
 ['inventory_levels','Inventario',''],
 ['work_orders','Órdenes',''],
 ['workforce','Profesionales',''],
 ['employees','Empleados','name'],
 ['organization_settings','Configuración','currency,locale,timezone'],
];
const moduleIcons={pos_orders:'◈',cash_registers:'$',work_orders:'▧',quotes:'▣',reports:'▥',appointments:'▦',customers:'♙',sales:'▣',services:'✦',inventory_levels:'▤',workforce:'♧',employees:'♧',organization_settings:'⚙'};
const operationPages=['pos_orders','inventory_levels','sales','cash_registers','work_orders','quotes'];
const labels={name:'Nombre',email:'Correo',phone:'Teléfono',starts_at:'Inicio',ends_at:'Fin',status:'Estado',product_id:'Producto',quantity:'Cantidad',created_at:'Fecha',total:'Total',currency:'Moneda',locale:'Idioma',timezone:'Zona horaria'};
const roles={owner:'Propietario',admin:'Administrador',reception:'Recepción',professional:'Profesional',cashier:'Cajero',warehouse:'Inventario',auditor:'Auditor'};
function App(){
 const [passwordMode,setPasswordMode]=useState('');
 const recoveryLink=new URLSearchParams(window.location.search).get('recuperar')==='1';
 const [menuOpen,setMenuOpen]=useState(false);
 const [employee]=useState(()=>getEmployeeFromLink(window.location.hash));
 const [loginMode,setLoginMode]=useState(()=>employee?'pin':'email');
 const [email,E]=useState(''),[password,P]=useState(''),[message,M]=useState(''),[session,S]=useState(null),[ready,R]=useState(false),[members,B]=useState([]),[org,O]=useState(''),[busy,U]=useState(false),[verified,V]=useState(null),[page,Q]=useState(''),[rows,D]=useState(null),[error,F]=useState('');
 useEffect(()=>{if(!client){R(true);return}let live=true;const {data}=client.auth.onAuthStateChange((event,s)=>{if(live){if(event==='PASSWORD_RECOVERY')setPasswordMode('recovery');S(s);R(true)}});return()=>{live=false;data.subscription.unsubscribe()}},[]);
 useEffect(()=>{let live=true;V(null);B([]);O('');Q('');D(null);if(!session)return; (async()=>{try{const {data:u,error:e}=await client.auth.getUser();if(e||!u.user||u.user.id!==session.user.id)throw new Error('Sesión no validada');const {data,error}=await client.from('organization_members').select('organization_id,role,active,organizations(name)').eq('user_id',u.user.id).eq('active',true);if(error)throw error;if(live){const valid=(data||[]).filter(m=>m.organizations?.name&&['owner','admin','professional','reception'].includes(m.role));B(valid);O(valid[0]?.organization_id||'');V(session.access_token)}}catch(e){if(live)M(e.message)}})();return()=>{live=false}},[session]);
 const [appearance,saveAppearance]=useAppearance(session?.user.id);
 const member=verified===session?.access_token?members.find(m=>m.organization_id===org):null;
 const admin=member&&['owner','admin'].includes(member.role);
 const reception=member?.role==='reception';
 const canOperate=admin||reception;
 const mod=modules.find(m=>m[0]===page);
 useEffect(()=>{D(null);F('');if(!admin||!mod||page==='reports'||operationPages.includes(page)||['customers','services','employees','workforce','appointments'].includes(page))return;let live=true;client.from(mod[0]).select(mod[2]).eq('organization_id',org).limit(50).then(({data,error})=>{if(live){if(error)F(error.message);else D(data||[])}});return()=>{live=false}},[org,page,admin,verified]);
 async function run(fn){if(!client){M(configError);return}U(true);M('');try{const {error}=await fn();if(error)throw error;P('')}catch(e){M(e.message)}finally{U(false)}}
 if(passwordMode || recoveryLink) return <PasswordAccess
   client={client} mode={passwordMode || 'invalid'} email={session?.user.email || email}
   loading={!ready} onClose={()=>{
     setPasswordMode('');
     if(recoveryLink) window.location.replace(window.location.pathname);
   }} />;
 return <div className="lk-shell">
 {!ready?<p>Validando sesión…</p>:!session?<section className="loginbox lk-login"><div className="logo"><span className="logo-mark">L</span> LK ONE</div><h2>Iniciar sesión</h2><div className="login-tabs" role="group" aria-label="Método de ingreso"><button type="button" className={'btn '+(loginMode==='email'?'primary':'')} disabled={busy} aria-pressed={loginMode==='email'} onClick={()=>{setLoginMode('email');M('')}}>Correo</button>{' '}<button type="button" className={'btn '+(loginMode==='pin'?'primary':'')} disabled={busy} aria-pressed={loginMode==='pin'} onClick={()=>{P('');setLoginMode('pin');M('')}}>PIN de empleado</button></div>{loginMode==='pin'?<EmployeePinLogin employee={employee} url={url} client={client} busy={busy} run={run}/>:<form onSubmit={e=>{e.preventDefault();run(()=>client.auth.signInWithPassword({email,password}))}}><label>Correo<input required type="email" autoComplete="email" value={email} onChange={e=>E(e.target.value)}/></label><label>Contraseña<input required type="password" autoComplete="current-password" value={password} onChange={e=>P(e.target.value)}/></label><button className="btn primary" disabled={busy||!client}>Iniciar sesión</button><button type="button" disabled={busy||!client} onClick={()=>setPasswordMode('request')}>Olvidé mi contraseña</button></form>}<p className="lk-muted">Dueño y administración ingresan con correo. Recepción y profesionales ingresan con PIN.</p></section>:<div className="shell"><aside className="side lk-sidebar"><h1 className="lk-brand"><button type="button" className="logo lk-brand-home" aria-label="LK ONE: volver al resumen" onClick={()=>{Q('');setMenuOpen(false);window.scrollTo(0,0)}}><span className="logo-mark" aria-hidden="true">L</span> LK ONE</button></h1><div className="tag">Una plataforma para negocios de todo tipo</div>{member&&<button className="lk-mobile-menu" aria-expanded={menuOpen} aria-controls="lk-navigation" onClick={()=>setMenuOpen(v=>!v)}>{menuOpen?"Cerrar menú":"☰ Módulos"}</button>}{member&&<nav id="lk-navigation" className={menuOpen?"nav is-open":"nav"} aria-label="Módulos"><span className="navlabel">Gestión</span><button aria-current={!page?'page':undefined} onClick={()=>{Q('');setMenuOpen(false)}}>⌂ Resumen</button>{modules.filter(m=>admin||(reception&&['customers','appointments'].includes(m[0]))).map(m=><button key={m[0]} aria-current={page===m[0]?'page':undefined} disabled={!canOperate} onClick={()=>{Q(m[0]);setMenuOpen(false)}}><span aria-hidden="true">{moduleIcons[m[0]]} </span>{m[1]}</button>)}{admin&&<button aria-current={page==='access'?'page':undefined} onClick={()=>{Q('access');setMenuOpen(false)}}>⚿ Accesos y permisos</button>}{member&&<button aria-current={page==='appearance'?'page':undefined} onClick={()=>{Q('appearance');setMenuOpen(false)}}>◐ Apariencia</button>}{admin&&<button aria-current={page==='messages'?'page':undefined} onClick={()=>{Q('messages');setMenuOpen(false)}}>Mensajes WhatsApp</button>}{admin&&['Automatizaciones'].map(n=><button key={n} disabled title="Integración pendiente">{n} · pendiente</button>)}</nav>}<div className="sidefoot">Versión 1.17.1 · Staging</div></aside><main className="main"><header className="top"><div className="crumb">LK ONE / {page==='messages'?'Mensajes WhatsApp':page==='appearance'?'Apariencia':page==='access'?'Accesos y permisos':mod?.[1]||(member?.role==='professional'?'Mi agenda':'Resumen')}</div><div className="topright"><span className="bizname">{member?.organizations.name||'Validando empresa'}</span><details className="lk-profile"><summary>Mi cuenta</summary><div className="lk-profile-body"><small>{session.user.email} · {member?roles[member.role]:''}</small>{member&&<label>Empresa<select value={org} onChange={e=>{Q('');D(null);O(e.target.value)}}>{members.map(m=><option key={m.organization_id} value={m.organization_id}>{m.organizations.name}</option>)}</select></label>}{admin&&<button type="button" disabled={busy} onClick={()=>setPasswordMode('change')}>Cambiar contraseña</button>}<button disabled={busy} onClick={()=>run(()=>client.auth.signOut({scope:'local'}))}>Cerrar sesión</button></div></details></div></header><div className="content">{!member?<p>{verified===session.access_token?'Esta cuenta no tiene acceso a la empresa o su PIN ya no es válido':'Validando permisos…'}</p>:<section className={page||!admin?"card lk-module":undefined}>{admin&&page==='messages'&&<WhatsAppMessages key={org} client={client} org={org}/>} {page==='appearance'&&<Appearance value={appearance} save={saveAppearance}/>} {page!=='appearance'&&member.role==='professional'&&<PersonalAgenda key={org} client={client} org={org}/>}{reception&&!page&&<section><h2>Recepción</h2><p>Gestiona clientes y citas de tus sucursales asignadas.</p><button onClick={()=>Q('appointments')}>Abrir agenda</button><button onClick={()=>Q('customers')}>Abrir CRM</button></section>}{admin&&page==='access'&&<AccessManagement key={org} client={client} org={org} isOwner={member.role==='owner'} openEmployees={()=>Q('employees')}/>}{admin&&!page&&<Dashboard key={org} client={client} org={org} onNavigate={Q}/>}{canOperate&&page==='appointments'&&<Appointments key={org} client={client} org={org}/>}{admin&&page==='workforce'&&<Workforce key={org} client={client} org={org}/>}{canOperate&&page==='customers'&&<Customers key={org} client={client} org={org} writeEnabled={true}/>}{admin&&['services','employees'].includes(page)&&<Catalog key={org+page} client={client} org={org} kind={page}/>}{admin&&operationPages.includes(page)&&<Operations key={org+page} client={client} org={org} kind={page}/>}{admin&&page==='reports'&&<SalesReport key={org} client={client} org={org}/>}{admin&&mod&&page!=='reports'&&!operationPages.includes(page)&&!['customers','services','employees','workforce','appointments'].includes(page)&&<section><h2>{mod[1]}</h2>{error?<p role="alert">{error}</p>:rows===null?<p>Cargando…</p>:!rows.length?<p>No hay registros visibles.</p>:<div className="lk-table"><table><thead><tr>{mod[2].split(',').map(k=><th key={k}>{labels[k]||k}</th>)}</tr></thead><tbody>{rows.map((r,i)=><tr key={i}>{mod[2].split(',').map(k=><td key={k} data-label={labels[k]||k}>{String(r[k]??'—')}</td>)}</tr>)}</tbody></table></div>}</section>}</section>}</div></main></div>}<p className="lk-auth-status" role="status">{message||configError}</p></div>
}
createRoot(document.getElementById('root')).render(<App/>);
