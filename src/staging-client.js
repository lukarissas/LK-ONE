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

export { client, configError };
