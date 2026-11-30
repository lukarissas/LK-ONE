import {createClient} from 'npm:@supabase/supabase-js@2.49.4';
Deno.serve(async(req)=>{
const allowed='https://lk-one-staging-v2.pages.dev';
const headers={'Content-Type':'application/json','Cache-Control':'no-store','Access-Control-Allow-Origin':allowed,'Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info','Access-Control-Allow-Methods':'POST, OPTIONS','Vary':'Origin'};
const reply=(status:number,body:unknown)=>new Response(JSON.stringify(body),{status,headers});
if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
if(req.method!=='POST'||(req.headers.get('origin')&&req.headers.get('origin')!==allowed))return reply(403,{error:'Acceso no permitido'});
if(Deno.env.get('LK_PIN_LOGIN_ENABLED')!=='true')return reply(503,{error:'Acceso PIN pendiente de habilitación'});
try{
const admin=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,{auth:{persistSession:false,autoRefreshToken:false}});
const limit=await admin.rpc('lk_pin_request_allowed');if(limit.error||!limit.data)return reply(429,{error:'Intenta más tarde'});
const raw=await req.text();if(raw.length>1024)return reply(400,{error:'Solicitud inválida'});
const {organization_id,user_id,pin}=JSON.parse(raw);
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
if(typeof organization_id!=='string'||typeof user_id!=='string'||typeof pin!=='string'||!uuid.test(organization_id)||!uuid.test(user_id)||!/^[0-9]{6}$/.test(pin))return reply(401,{error:'Credenciales inválidas'});
const check=await admin.rpc('lk_pin_login_check',{p_org:organization_id,p_user:user_id,p_pin:pin});
if(check.error||check.data!==true)return reply(401,{error:'Credenciales inválidas'});
// Session issuance remains disabled until privilege changes and session revocation are safe.
return reply(503,{error:'Acceso PIN pendiente de validación de seguridad'});
}catch{return reply(400,{error:'Solicitud inválida'});}
});