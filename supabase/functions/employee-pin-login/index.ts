import {createClient} from 'npm:@supabase/supabase-js@2.49.4';
Deno.serve(async(req)=>{
 const origin=req.headers.get('origin');
 const allowed='https://lk-one-staging-v2.pages.dev';
 const headers={'Content-Type':'application/json','Cache-Control':'no-store','Access-Control-Allow-Origin':allowed,'Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info','Access-Control-Allow-Methods':'POST, OPTIONS','Vary':'Origin'};
 const reply=(status:number,body:unknown)=>new Response(JSON.stringify(body),{status,headers});
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
 if(req.method!=='POST'||(origin&&origin!==allowed))return reply(403,{error:'Acceso no permitido'});
 if(Deno.env.get('LK_PIN_LOGIN_ENABLED')!=='true')return reply(503,{error:'Acceso PIN pendiente de habilitación'});
 // Fail closed until global account eligibility and request throttling are implemented.
 return reply(503,{error:'Acceso PIN pendiente de validación de seguridad'});
});