import { createClient } from 'npm:@supabase/supabase-js@2.120.0';

const staging = 'https://svyszbhdrvtgwvljmyhk.supabase.co';
const production = 'https://uedkvnmxkmyoarknrvxf.supabase.co';
const stagingOrigin = /^https:\/\/(?:[a-f0-9]{8}\.)?lk-one-staging-v2\.pages\.dev$/;
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const auth = { persistSession: false, autoRefreshToken: false };

function acceptsOrigin(url: string | undefined, origin: string) {
  return (url === staging && stagingOrigin.test(origin))
    || (url === production && (origin === 'https://app.lukaris.one' || origin === 'https://one.lukaris.one'));
}

Deno.serve(async request => {
  const origin = request.headers.get('Origin') ?? '';
  const url = Deno.env.get('SUPABASE_URL');
  if (!acceptsOrigin(url, origin)) return new Response(null, { status: 403 });
  const headers = {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Cache-Control': 'no-store',
    Vary: 'Origin',
  };
  const reply = (status: number, body: unknown) => Response.json(body, { status, headers });
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
  if (request.method !== 'POST') return reply(405, { error: 'Método no permitido' });

  const authHeader = request.headers.get('Authorization') ?? '';
  const publicKey = Deno.env.get('SUPABASE_ANON_KEY');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!authHeader.startsWith('Bearer ')) return reply(401, { error: 'Inicia sesión para continuar' });
  if (!url || !publicKey || !serviceKey) return reply(503, { error: 'Servicio no disponible' });

  try {
    const caller = createClient(url, publicKey, { auth, global: { headers: { Authorization: authHeader } } });
    const actor = await caller.auth.getUser(authHeader.slice(7));
    if (actor.error || !actor.data.user) return reply(401, { error: 'Sesión inválida' });

    const { org, employee, role, pin } = await request.json();
    if (typeof org !== 'string' || !uuid.test(org) || typeof employee !== 'string' || !uuid.test(employee)
      || !['professional', 'reception'].includes(role) || typeof pin !== 'string' || !/^[0-9]{6}$/.test(pin)) {
      return reply(400, { error: 'Revisa el empleado, el rol y el PIN' });
    }
    const membership = await caller.from('organization_members')
      .select('role,organizations!inner(id)').eq('organization_id', org)
      .eq('user_id', actor.data.user.id).eq('active', true).maybeSingle();
    if (membership.error || !['owner', 'admin'].includes(membership.data?.role ?? '')) {
      return reply(403, { error: 'No tienes permiso para crear el acceso' });
    }
    const profile = await caller.from('employees').select('id,user_id')
      .eq('organization_id', org).eq('id', employee).maybeSingle();
    if (profile.error || !profile.data || profile.data.user_id) {
      return reply(409, { error: 'El empleado ya tiene acceso o no existe' });
    }
    const admin = createClient(url, serviceKey, { auth });
    const created = await admin.auth.admin.createUser({
      email: `empleado-${crypto.randomUUID()}@example.com`,
      password: crypto.randomUUID() + crypto.randomUUID(),
      email_confirm: true,
      app_metadata: { lk_created_by: actor.data.user.id, lk_org: org, lk_employee: employee },
    });
    const user = created.data.user;
    if (created.error || !user) return reply(409, { error: 'Ya existe una cuenta para este perfil o no se pudo crear' });

    const linked = await caller.rpc('lk_create_staff_access', {
      p_org: org, p_employee: employee, p_user: user.id, p_role: role, p_pin: pin,
    });
    if (linked.error) {
      if (linked.error.code === 'P0001') await admin.auth.admin.deleteUser(user.id);
      return reply(409, { error: 'No se pudo completar el acceso. Recarga los perfiles antes de reintentar.' });
    }
    return reply(200, { user_id: user.id });
  } catch {
    return reply(400, { error: 'No se pudo procesar la solicitud' });
  }
});
