import LoadingSkeleton from './LoadingSkeleton';
import React,{useEffect,useState} from 'react';
import { employeePinLink } from './employeePinLink';
import StaffAccessSetup, { generateEmployeePin } from './StaffAccessSetup';
export default function AccessManagement({client,org,isOwner,openEmployees}){
 const [busy,U]=useState(false),[rev,V]=useState(0),[draft,D]=useState({});
 const [pins,SP]=useState({});
 const [saved,setSaved]=useState(null);
 async function pinAction(row, mode) {
   if (busy) return;
   const revoke = mode === 'revoke';
   const pin = mode === 'random' ? generateEmployeePin() : pins[row.user_id] || '';
   if (!revoke && !/^[0-9]{6}$/.test(pin)) return;
   if (!window.confirm(revoke ? '¿Revocar el PIN?' : '¿Guardar este PIN? El anterior dejará de funcionar.')) return;
   U(true);
   E('');
   setSaved(null);
   try {
     const { error } = await client.rpc(revoke ? 'lk_revoke_employee_pin' : 'lk_set_employee_pin', {
       p_org: org, p_user: row.user_id, ...(revoke ? {} : { p_pin: pin }),
     });
     if (error) throw error;
     SP({});
     setSaved(revoke ? { revoked: true } : { user: row.user_id, pin });
   } catch (error) {
     E(error.message);
   } finally {
     U(false);
   }
 }
 async function createAccess(details) {
   U(true);
   E('');
   setSaved(null);
   try {
     const { data, error } = await client.functions.invoke('staff-access', { body: { org, ...details } });
     if (error) {
       const body = await error.context?.json().catch(() => null);
       throw new Error(body?.error || 'No se pudo crear el acceso');
     }
     setSaved({ user: data.user_id, pin: details.pin });
     V(value => value + 1);
     return true;
   } catch (error) {
     E(error.message);
     return false;
   } finally {
     U(false);
   }
 }
 const [employees,A]=useState([]),[chosen,C]=useState({});
 useEffect(()=>{let live=true;client.from('employees').select('id,name,branch_id,user_id').eq('organization_id',org).order('name').then(({data,error})=>{if(live){if(error)E(error.message);else A(data||[])}});return()=>{live=false}},[client,org,rev]);
 async function assign(r){const e=employees.find(x=>x.id===chosen[r.user_id]);if(!e||busy)return;U(true);E('');try{const {error}=await client.rpc('lk_assign_employee_access',{p_org:org,p_branch:e.branch_id,p_employee:e.id,p_user:r.user_id});if(error)throw error;C({});V(v=>v+1)}catch(e){E(e.message)}finally{U(false)}}
 async function save(r){if(busy||r.role==='owner')return;const d=draft[r.user_id]||r;if(!window.confirm('¿Aplicar cambios de acceso a esta cuenta?'))return;U(true);E('');try{const {error}=await client.rpc('lk_manage_member',{p_org:org,p_user:r.user_id,p_role:d.role,p_active:d.active});if(error)throw error;D({});Q(false);V(v=>v+1)}catch(e){E(e.message)}finally{U(false)}}
 const [rows,R]=useState([]),[error,E]=useState(''),[ready,Q]=useState(false);
 useEffect(()=>{let live=true;client.from('organization_members').select('user_id,role,active').eq('organization_id',org).order('role').then(({data,error})=>{if(!live)return;if(error)E(error.message);else R(data||[]);Q(true)});return()=>{live=false}},[client,org,rev]);
 const labels={owner:'Propietario',admin:'Administrador',reception:'Recepción',professional:'Profesional',cashier:'Caja',warehouse:'Inventario',auditor:'Auditor'};
 return <section><h2>Accesos y permisos</h2><p>Crea accesos con PIN para profesionales y recepción. Comparte el enlace y el PIN de forma privada.</p>{error&&<p role="alert">{error}</p>}<StaffAccessSetup employees={employees} busy={busy} createAccess={createAccess} openEmployees={openEmployees}/>{saved&&<section className="lk-panel" aria-label="Resultado del acceso"><p role="status">{saved.revoked?'PIN revocado':'PIN guardado'}</p>{!saved.revoked&&<><label>PIN para compartir<input readOnly value={saved.pin} onFocus={e=>e.target.select()}/></label><label>Enlace personal de ingreso<input readOnly value={employeePinLink(window.location.origin,org,saved.user)} onFocus={e=>e.target.select()}/></label></>}<button type="button" onClick={()=>setSaved(null)}>Ocultar</button></section>}{!ready?<LoadingSkeleton label="Consultando cuentas" />:<div className="lk-cards">{rows.filter(r=>isOwner||['professional','reception'].includes(r.role)).map(r=><article key={r.user_id}><strong>{employees.find(employee=>employee.user_id===r.user_id)?.name||labels[r.role]||r.role}</strong><p>{labels[r.role]||r.role}</p><p>{r.active?'Activo':'Desactivado'}</p><small>ID: {r.user_id}</small>{r.role!=='owner'&&<>{isOwner&&<><label>Rol<select disabled={busy} value={(draft[r.user_id]||r).role} onChange={e=>D(v=>({...v,[r.user_id]:{...(v[r.user_id]||r),role:e.target.value}}))}>{Object.entries(labels).filter(([k])=>k!=='owner').map(([k,l])=><option key={k} value={k}>{l}</option>)}</select></label><label>Estado<select disabled={busy} value={String((draft[r.user_id]||r).active)} onChange={e=>D(v=>({...v,[r.user_id]:{...(v[r.user_id]||r),active:e.target.value==='true'}}))}><option value="true">Activo</option><option value="false">Desactivado</option></select></label><button disabled={busy||!draft[r.user_id]} onClick={()=>save(r)}>Guardar permisos</button></>}{r.active&&['professional','reception'].includes(r.role)&&<>{isOwner&&<><label>Vincular empleado y sucursal<select disabled={busy} value={chosen[r.user_id]||''} onChange={e=>C(v=>({...v,[r.user_id]:e.target.value}))}><option value="">Seleccionar empleado</option>{employees.filter(e=>!e.user_id||e.user_id===r.user_id).map(e=><option key={e.id} value={e.id}>{e.name} · {e.branch_id}{e.user_id?' (vinculado)':''}</option>)}</select></label><button disabled={busy||!chosen[r.user_id]} onClick={()=>assign(r)}>Vincular cuenta</button></>}<label>Enlace personal de ingreso<input readOnly value={employeePinLink(window.location.origin,org,r.user_id)} onFocus={e=>e.target.select()}/></label><label>Nuevo PIN<input type="password" inputMode="numeric" autoComplete="new-password" maxLength={6} value={pins[r.user_id]||''} onChange={e=>SP(v=>({...v,[r.user_id]:e.target.value.replace(/[^0-9]/g,'')}))}/></label><button disabled={busy||!/^[0-9]{6}$/.test(pins[r.user_id]||'')} onClick={()=>pinAction(r)}>Guardar PIN elegido</button><button disabled={busy} onClick={()=>pinAction(r,'random')}>Generar y guardar PIN aleatorio</button><button disabled={busy} onClick={()=>pinAction(r,'revoke')}>Revocar PIN</button></>}</>}</article>)}</div>}</section>
}