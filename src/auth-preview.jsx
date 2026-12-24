import SubscriptionRequests from './modules/SubscriptionRequests';
import CustomerRegistration from './modules/CustomerRegistration';
import ThemeSelector from './theme/EcosystemTheme.jsx';
import LoadingSkeleton from './modules/LoadingSkeleton';
import PremiumLogin from './modules/PremiumLogin';
import { selectPortalDestination } from './portal-destination.mjs';
import OrderPilot, { PublicOrder } from './modules/OrderPilot.jsx';
import ProductAccess from './modules/ProductAccess.jsx';
import CompanyProfile from './modules/CompanyProfile';
import WhatsAppMessages from './modules/WhatsAppMessages';
import Automations from './modules/Automations';
import Appearance, { useAppearance } from './modules/Appearance';
import PasswordAccess from './modules/PasswordAccess';
import React,{useState,useEffect,useRef} from 'react';
import Customers from './modules/Customers';
import Catalog from './modules/Catalog';
import Dashboard from './modules/Dashboard';
import Analytics from './modules/Analytics';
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
 ['pos_orders','LK POS','◈'],
 ['appointments','Agenda','▦'],
 ['customers','Clientes','♙'],
 ['commercial','Comercial','▣'],
 ['cash_registers','Finanzas','$'],
 ['services','Servicios','✦'],
 ['inventory_levels','Inventario','▤'],
 ['work_orders','Operaciones','▧'],
 ['automations','Automatizaciones','✧'],
 ['reports','Reportes','▥'],
 ['analytics','Análisis','◉'],
 ['workforce','Profesionales','♧'],
 ['employees','Empleados','♧'],
 ['messages','Mensajes WhatsApp','✉'],
 ['organization_settings','Configuración','⚙'],
];
const operationPages=['pos_orders','inventory_levels','cash_registers','work_orders'];
const labels={currency:'Moneda',locale:'Idioma',timezone:'Zona horaria'};
const roles={owner:'Propietario',admin:'Administrador',reception:'Recepción',professional:'Profesional',cashier:'Cajero',warehouse:'Inventario',auditor:'Auditor'};
const customerRegistrationEnabled = ['staging.lukaris.one', 'lk-one-staging-v2.pages.dev'].includes(window.location.hostname);

function App(){
 const [registering, setRegistering] = useState('');
 const [passwordMode,setPasswordMode]=useState('');
 const query = new URLSearchParams(window.location.search);
 const recoveryLink = query.get('recuperar') === '1';
 const routeProduct = /^\/(order|commerce|pos)\/?$/.exec(window.location.pathname)?.[1];
 const portalEntry = query.get('portal') === '1' || Boolean(routeProduct);
 const requestedProduct = routeProduct || query.get('producto');
 const showApplications = query.get('vista') === 'aplicaciones';
 const [commercialTab,setCommercialTab]=useState('quotes');
 const [menuOpen,setMenuOpen]=useState(false);
 const menuButton=useRef(null),navigationRef=useRef(null);
 function closeMobileMenu(restoreFocus=false){
   setMenuOpen(false);
   if(restoreFocus)menuButton.current?.focus();
 }
 useEffect(()=>{
   if(!menuOpen)return;
   const mobile=window.matchMedia('(max-width: 760px)');
   if(!mobile.matches){setMenuOpen(false);return;}
   const nav=navigationRef.current;
   (nav?.querySelector('[aria-current="page"]')||nav?.querySelector('button'))?.focus();
   function escape(event){if(event.key==='Escape'){event.preventDefault();closeMobileMenu(true);}}
   function resize(event){if(!event.matches)setMenuOpen(false);}
   window.addEventListener('keydown',escape);
   mobile.addEventListener('change',resize);
   return()=>{window.removeEventListener('keydown',escape);mobile.removeEventListener('change',resize);};
 },[menuOpen]);
 const [commercialNames,setCommercialNames]=useState({});
 const [businessBrands,setBusinessBrands]=useState({});
 const [employee]=useState(()=>getEmployeeFromLink(window.location.hash));
 const [loginMode,setLoginMode]=useState(()=>employee?'pin':'email');
 const [email,E]=useState(''),[password,P]=useState(''),[message,M]=useState(''),[session,S]=useState(null),[ready,R]=useState(false),[members,B]=useState([]),[org,O]=useState(''),[busy,U]=useState(false),[verified,V]=useState(null),[page,Q]=useState(''),[rows,D]=useState(null),[error,F]=useState('');
 useEffect(()=>{if(!client){R(true);return}let live=true;const {data}=client.auth.onAuthStateChange((event,s)=>{if(live){if(event==='PASSWORD_RECOVERY')setPasswordMode('recovery');S(s);R(true)}});return()=>{live=false;data.subscription.unsubscribe()}},[]);
 useEffect(()=>{let live=true;V(null);B([]);O('');Q('');D(null);setCommercialNames({});setBusinessBrands({});if(!session)return; (async()=>{try{const {data:u,error:e}=await client.auth.getUser();if(e||!u.user||u.user.id!==session.user.id)throw new Error('Sesión no validada');const {data,error}=await client.from('organization_members').select('organization_id,role,active,organizations(name)').eq('user_id',u.user.id).eq('active',true);if(error)throw error;const valid = (data ?? []).filter(m => m.organizations?.name && ['owner','admin','professional','reception'].includes(m.role));
   const editableOrganizations = valid.filter(m => ['owner','admin'].includes(m.role)).map(m => m.organization_id);
   if (editableOrganizations.length) {
     const { data: profiles } = await client.from('organization_settings')
       .select('organization_id,commercial_name:business_profile->>commercial_name,logo:business_profile->>brand_logo,color:business_profile->>brand_color,cashTitle:business_profile->>cash_title,posTitle:business_profile->>pos_title')
       .in('organization_id', editableOrganizations);
     if (live) setBusinessBrands(Object.fromEntries((profiles ?? []).map(profile => [profile.organization_id, profile])));
     if (live) setCommercialNames(Object.fromEntries((profiles ?? []).map(profile =>
       [profile.organization_id, profile.commercial_name?.trim() || '']
     )));
   }
   let destination = valid[0]?.organization_id ?? '';
   let initialPage = '';
   if (portalEntry && valid.length) {
     const { data: licenses, error: accessError } = await client.rpc('list_product_access');
     const selected = selectPortalDestination(valid, licenses, accessError, { requestedProduct, showApplications: showApplications || recoveryLink });
     if (live && selected.path) { window.location.replace(selected.path); return; }
     destination = selected.organizationId;
     initialPage = selected.page;
   }
   if (live) {
     B(valid);
     O(destination);
     Q(initialPage);
     V(session.access_token);
   }}catch(e){if(live)M(e.message)}})();return()=>{live=false}},[session,portalEntry,requestedProduct,showApplications,recoveryLink]);
 const [appearance,saveAppearance]=useAppearance(session?.user.id,client,org);
 const member=verified===session?.access_token?members.find(m=>m.organization_id===org):null;
 const displayName = membership => commercialNames[membership.organization_id] || membership.organizations.name;
 const admin=member&&['owner','admin'].includes(member.role);
 const reception=member?.role==='reception';
 const canOperate=admin||reception;
 const mod=modules.find(m=>m[0]===page);
 const availableModules = member
   ? modules.filter(([id]) => admin || id === 'organization_settings' || (reception && ['customers', 'appointments'].includes(id)))
   : [];

 function navigateWorkspace(target) {
   Q(target);
   closeMobileMenu(menuOpen);
   window.scrollTo({ top: 0, behavior: 'instant' });
 }
 useEffect(()=>{D(null);F('');if(!admin||page!=='organization_settings')return;let live=true;client.from(mod[0]).select('currency,locale,timezone').eq('organization_id',org).limit(50).then(({data,error})=>{if(live){if(error)F(error.message);else D(data||[])}});return()=>{live=false}},[org,page,admin,verified]);
 async function run(fn){if(!client){M(configError);return}U(true);M('');try{const {error}=await fn();if(error)throw error;P('')}catch(e){M(e.message)}finally{U(false)}}
 if(passwordMode || recoveryLink) return <PasswordAccess
   client={client} mode={passwordMode || 'invalid'} email={session?.user.email || email}
   loading={!ready} onClose={()=>{
     setPasswordMode('');
     if(recoveryLink) window.location.replace(window.location.pathname);
   }} />;
 const brand = businessBrands[org] ?? {};
 const brandLogo = /^https:\/\/[^\s]+$/i.test(brand.logo || '') ? brand.logo : '';
 const brandStyle = /^#[0-9a-f]{6}$/i.test(brand.color || '') ? {borderBottom: '3px solid ' + brand.color} : undefined;
 if (customerRegistrationEnabled && ready && !session && registering) return (
   <div className="lk-shell"><PremiumLogin><CustomerRegistration client={client} subscription={registering === 'subscription'} onClose={() => setRegistering('')} /></PremiumLogin></div>
 );
 if (customerRegistrationEnabled && session?.user.email_confirmed_at && session.user.user_metadata?.lk_customer_signup === true
   && verified === session.access_token && members.length === 0) return (
   <div className="lk-shell"><PremiumLogin><CustomerRegistration client={client} session={session}
     onClose={async () => {
       const { error } = await client.auth.signOut({ scope: 'local' });
       if (!error) setRegistering('');
     }}
     onCreated={() => window.location.replace('/?portal=1&vista=aplicaciones')} /></PremiumLogin></div>
 );
 if (portalEntry && admin && page === 'pos-pilot') return <main className="lk-order-pilot">
   <header style={brandStyle}><h1 className="lk-brand-label"><img src={brandLogo || "/lk-logo.png"} alt="" width="42" height="42" referrerPolicy="no-referrer" />{brand.posTitle || "LK POS"}</h1>
     <a href="/?portal=1&vista=aplicaciones">Mis aplicaciones</a><ThemeSelector /></header>
   <Operations key={org} client={client} org={org} kind="pos_orders" brand={brand} />
 </main>;
 if (portalEntry && member && ['order-pilot', 'commerce-pilot'].includes(page)) {
   return <OrderPilot key={org + page} client={client} organizationId={org} isOwner={member.role === "owner"} product={page === 'order-pilot' ? 'order' : 'commerce'} />;
 }
 if (portalEntry && member && page === 'product-access') return (
   <main className="lk-shell lk-app-portal">
     <header className="lk-app-portal-header" style={brandStyle}>
       <strong className="lk-brand-label"><img src="/lk-logo.png" alt="" width="42" height="42" /> Lukaris</strong>
       <div className="lk-app-portal-controls"><ThemeSelector />
         {members.length > 1 && <label>Empresa<select value={org} onChange={event => O(event.target.value)}>
           {members.map(m => <option key={m.organization_id} value={m.organization_id}>{displayName(m)}</option>)}
         </select></label>}
         <a href="https://lukaris.one/">Volver a Lukaris</a>
         <button className="btn" type="button" disabled={busy} onClick={() => run(() => client.auth.signOut({scope:'local'}))}>Cerrar sesión</button>
       </div>
     </header>
     <ProductAccess key={org+session.user.id} client={client} organizationId={org}
       organizationName={displayName(member)} brandLogo={brandLogo} brandStyle={brandStyle} onOpenWorkspace={() => navigateWorkspace('')}/>
     {customerRegistrationEnabled && member.role === 'owner' && <SubscriptionRequests key={org} client={client} organizationId={org} />}
     {message && <p role="alert">{message}</p>}
   </main>
 );
 return <div className="lk-shell">
 {!ready?<LoadingSkeleton label="Validando sesión" />:!session?<PremiumLogin>
  <section className="loginbox lk-login" aria-labelledby="lk-login-heading">
    <div className="logo"><img src="/lk-logo.png" alt="" width="52" height="52" /> LK ONE</div>
    <h1 id="lk-login-heading">Iniciar sesión</h1>
    {customerRegistrationEnabled && loginMode === 'email' && <button className="btn" type="button" disabled={busy || !client}
      onClick={() => setRegistering('trial')}>Crear cuenta para una prueba</button>}
    {customerRegistrationEnabled && loginMode === 'email' && <button className="btn" type="button" disabled={busy || !client}
      onClick={() => setRegistering('subscription')}>Elegir plan y crear cuenta</button>}
    <div className="login-tabs" role="group" aria-label="Método de ingreso">
      <button type="button" className={'btn '+(loginMode==='email'?'primary':'')} disabled={busy} aria-pressed={loginMode==='email'} onClick={()=>{setLoginMode('email');M('')}}>Correo</button>
      <button type="button" className={'btn '+(loginMode==='pin'?'primary':'')} disabled={busy} aria-pressed={loginMode==='pin'} onClick={()=>{P('');setLoginMode('pin');M('')}}>PIN de empleado</button>
    </div>
    {loginMode==='pin' ? <EmployeePinLogin employee={employee} url={url} client={client} busy={busy} run={run}/> :
      <form onSubmit={e=>{e.preventDefault();run(()=>client.auth.signInWithPassword({email,password}))}}>
        <label>Correo<input required type="email" autoComplete="email" autoCapitalize="none" value={email} onChange={e=>E(e.target.value)}/></label>
        <label>Contraseña<input required type="password" autoComplete="current-password" value={password} onChange={e=>P(e.target.value)}/></label>
        <button className="btn primary" disabled={busy||!client}>Iniciar sesión</button>
        <button type="button" disabled={busy||!client} onClick={()=>setPasswordMode('request')}>Olvidé mi contraseña</button>
      </form>}
    <p className="lk-muted">Administración ingresa con correo. Recepción y profesionales ingresan con PIN.</p>
    <p className="lk-muted"><a href="https://lukaris.one/">Volver a Lukaris</a></p>
    <p className="lk-auth-status" role="status">{message||configError}</p>
  </section>
</PremiumLogin>:<div className="shell lk-workspace">
  <aside className="side lk-sidebar">
    <div className="lk-workspace-brand">
      <button type="button" className="logo lk-brand-home" aria-label="LK ONE: volver al resumen" onClick={() => navigateWorkspace('')}>
        <img src="/lk-logo.png" alt="" width="40" height="40" /> LK ONE
      </button>
      {member && <button type="button" ref={menuButton} className="lk-mobile-menu" aria-expanded={menuOpen} aria-controls="lk-navigation" onClick={() => menuOpen?closeMobileMenu(true):setMenuOpen(true)}>
        <span aria-hidden="true">{menuOpen ? '×' : '☰'}</span> {menuOpen ? 'Cerrar' : 'Módulos'}
      </button>}
    </div>
    {member && menuOpen && <button type="button" tabIndex={-1} className="lk-mobile-nav-backdrop" aria-label="Cerrar menú de módulos" onClick={()=>closeMobileMenu(true)}/>}
    {member && <nav ref={navigationRef} id="lk-navigation" className={menuOpen ? 'nav is-open' : 'nav'} aria-label="Módulos">
      <button aria-current={!page ? 'page' : undefined} onClick={() => navigateWorkspace('')}>⌂ Resumen</button>
      {availableModules.map(([id,label,icon]) => <button key={id} aria-current={page === id ? 'page' : undefined} onClick={() => navigateWorkspace(id)}><span aria-hidden="true">{icon} </span>{label}</button>)}
      <button type="button" aria-current={page === 'product-access' ? 'page' : undefined} onClick={() => navigateWorkspace('product-access')}>Mis aplicaciones</button>
    </nav>}
    <div className="sidefoot">Versión 1.17.1</div>
  </aside>
  <main className="main">
    <header className="top">
      <div className="lk-workspace-context" style={brandStyle}>
        {brandLogo && <img src={brandLogo} alt="" width="32" height="32" referrerPolicy="no-referrer" />}
        <div className="crumb">{mod?.[1] || (member?.role === 'professional' ? 'Mi agenda' : 'Resumen')}</div>
        <span className="bizname">{member ? displayName(member) : 'Validando empresa'}</span>
      </div>
      <div className="topright"><ThemeSelector /><details className="lk-profile"><summary>Mi cuenta</summary><div className="lk-profile-body"><a href="https://lukaris.one/">Volver a Lukaris</a><small>{session.user.email} · {member?roles[member.role]:''}</small>{member&&<label>Empresa<select value={org} onChange={e=>{Q('');D(null);O(e.target.value)}}>{members.map(m=><option key={m.organization_id} value={m.organization_id}>{displayName(m)}</option>)}</select></label>}{admin&&<button type="button" disabled={busy} onClick={()=>setPasswordMode('change')}>Cambiar contraseña</button>}<button disabled={busy} onClick={()=>run(()=>client.auth.signOut({scope:'local'}))}>Cerrar sesión</button></div></details></div></header><div className="content">{!member?(verified===session.access_token?<p>Esta cuenta no tiene acceso a la empresa o su PIN ya no es válido</p>:<LoadingSkeleton label="Validando permisos" />):<section className={page||!admin?"card lk-module":undefined}>{page==='product-access'&&<ProductAccess key={org+session.user.id} client={client} organizationId={org} organizationName={displayName(member)} brandLogo={brandLogo} brandStyle={brandStyle} onOpenWorkspace={()=>navigateWorkspace('')}/>} {admin&&page==='messages'&&<WhatsAppMessages key={org} client={client} org={org}/>} {page!=='organization_settings'&&page!=='product-access'&&member.role==='professional'&&<PersonalAgenda key={org} client={client} org={org}/>}{reception&&!page&&<section><h2>Recepción</h2><p>Gestiona clientes y citas de tus sucursales asignadas.</p><button onClick={()=>navigateWorkspace('appointments')}>Abrir agenda</button><button onClick={()=>navigateWorkspace('customers')}>Abrir CRM</button></section>}{admin&&!page&&<Dashboard key={org} client={client} org={org} onNavigate={target=>{if(target==='sales'){setCommercialTab('sales');navigateWorkspace('commercial')}else navigateWorkspace(target)}}/>}{canOperate&&page==='appointments'&&<Appointments key={org} client={client} org={org}/>}{admin&&page==='workforce'&&<Workforce key={org} client={client} org={org}/>}{canOperate&&page==='customers'&&<Customers key={org} client={client} org={org} writeEnabled={true}/>}{admin&&['services','employees'].includes(page)&&<Catalog key={org+page} client={client} org={org} kind={page}/>}{admin&&operationPages.includes(page)&&<Operations key={org+page} client={client} org={org} kind={page} brand={brand}/>}{admin&&page==='analytics'&&<Analytics key={org} client={client} org={org}/>}{admin&&page==='reports'&&<SalesReport key={org} client={client} org={org}/>}{admin&&page==='commercial'&&<section><h2>Comercial</h2><div className="inline-actions" role="group" aria-label="Opciones comerciales">
 {['quotes','sales'].map(id=><button key={id} className="btn" aria-pressed={commercialTab===id} onClick={()=>setCommercialTab(id)}>{id==='quotes'?'Cotizaciones':'Ventas y pagos'}</button>)}
 </div><Operations key={org+commercialTab} client={client} org={org} kind={commercialTab}/></section>}
 {admin&&page==='automations'&&<Automations key={org+session.user.id} client={client} org={org} userId={session.user.id}/>}
 {page==='organization_settings'&&<section><h2>Configuración</h2>
 {admin&&<><section className="lk-panel"><CompanyProfile key={org} client={client} org={org} name={member.organizations.name} onBrandSaved={value => setBusinessBrands(current => ({...current,[org]:value}))} onNameSaved={name => setCommercialNames(current => ({...current,[org]:name}))}/></section><details className="lk-panel lk-settings-group"><summary><strong>Usuarios y permisos</strong><small>Administración de accesos</small></summary><AccessManagement key={org} client={client} org={org} isOwner={member.role==='owner'} openEmployees={()=>Q('employees')}/></details></>}
 <details className="lk-panel lk-settings-group"><summary><strong>Personalización</strong><small>Colores, tipografía y apariencia</small></summary><Appearance value={appearance} save={saveAppearance}/></details>
 </section>}</section>}</div></main></div>}{session&&<p className="lk-auth-status" role="status">{message||configError}</p>}</div>
}
const publicLocation = new URLSearchParams(window.location.search).get('pedido');
createRoot(document.getElementById('root')).render(publicLocation
  ? <PublicOrder client={client} location={publicLocation} />
  : <App />);
