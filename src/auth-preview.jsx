import React,{useState,useEffect} from 'react';
import {createRoot} from 'react-dom/client';
import {createClient} from '@supabase/supabase-js';
const url=import.meta.env.VITE_SUPABASE_URL;
const key=import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
const client=url&&key?createClient(url,key,{auth:{flowType:'pkce'}}):null;
function App(){
const [email,E]=useState(''),[password,P]=useState(''),[message,M]=useState(''),[session,S]=useState(null),[members,B]=useState([]),[busy,U]=useState(false);
useEffect(()=>{if(!client)return;let alive=true;client.auth.getSession().then(({data})=>{if(alive)S(data.session)});const {data}=client.auth.onAuthStateChange((_event,s)=>S(s));return()=>{alive=false;data.subscription.unsubscribe()}},[]);
useEffect(()=>{B([]);if(!session)return;let alive=true;client.from('organization_members').select('organization_id,role,active').eq('user_id',session.user.id).eq('active',true).then(({data,error})=>{if(alive){B(data||[]);if(error)M(error.message)}});return()=>{alive=false}},[session]);
async function run(fn){if(!client){M('Configura las variables públicas de Supabase.');return}U(true);M('');try{const {error}=await fn();if(error)throw error; }catch(e){M(e.message)}finally{U(false)}}
const redirectTo=location.origin+location.pathname;
return <main style={{maxWidth:420,margin:'8vh auto',padding:24}}><h1>LK ONE</h1><p>Vista de integración · no producción</p>{session?<><p>{session.user.email}</p><p>{members.length?'Membresías activas: '+members.length:'Sin empresa autorizada'}</p><button onClick={()=>run(()=>client.auth.signOut())}>Cerrar sesión</button></>:<><button disabled={busy} onClick={()=>run(()=>client.auth.signInWithOAuth({provider:'google',options:{redirectTo}}))}>Continuar con Google</button><form onSubmit={e=>{e.preventDefault();run(()=>client.auth.signInWithPassword({email,password}))}}><p><label>Correo<input required type="email" autoComplete="email" value={email} onChange={e=>E(e.target.value)}/></label></p><p><label>Contraseña<input required type="password" autoComplete="current-password" value={password} onChange={e=>P(e.target.value)}/></label></p><button disabled={busy}>Iniciar sesión</button></form></>}<p role="status">{message}</p><p>PIN y acceso a módulos pendientes de integración segura.</p></main>}
createRoot(document.getElementById('root')).render(<App/>);