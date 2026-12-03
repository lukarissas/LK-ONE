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

Deno.serve(async (request) => {
  const origin = request.headers.get('origin') ?? '';
  const url = Deno.env.get('SUPABASE_URL');
  const headers = {
    'Content-Type': 'application/json',
    'Cache-Control': 'no-store',
    'Access-Control-Allow-Origin': acceptsOrigin(url, origin) ? origin : 'null',
    'Access-Control-Allow-Headers': 'content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    Vary: 'Origin',
  };
  const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers });
  if (!acceptsOrigin(url, origin)) return reply(403, { error: 'Acceso no permitido' });
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
  if (request.method !== 'POST') return reply(405, { error: 'Método no permitido' });

  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
  if (!url || !serviceKey || !anonKey) return reply(503, { error: 'Acceso PIN no disponible' });

  const denied = () => reply(401, { error: 'Identificador o PIN inválido, vencido o bloqueado' });
  try {
    if (!request.body) return denied();
    const reader = request.body.getReader();
    const decoder = new TextDecoder();
    let size = 0;
    let content = '';
    for (;;) {
      const chunk = await reader.read();
      if (chunk.done) break;
      size += chunk.value.byteLength;
      if (size > 1024) {
        await reader.cancel();
        return denied();
      }
      content += decoder.decode(chunk.value, { stream: true });
    }
    const body = JSON.parse(content + decoder.decode());
    const { organization_id, user_id, pin } = body ?? {};
    if (typeof organization_id !== 'string' || !uuid.test(organization_id)
      || typeof user_id !== 'string' || !uuid.test(user_id)
      || typeof pin !== 'string' || !/^[0-9]{6}$/.test(pin)) return denied();

    const admin = createClient(url, serviceKey, { auth });
    const limit = await admin.rpc('lk_pin_request_allowed');
    if (limit.error) return reply(503, { error: 'Acceso PIN no disponible' });
    if (limit.data !== true) return reply(429, { error: 'Intenta más tarde' });

    const checked = await admin.rpc('lk_pin_authenticate', {
      p_org: organization_id, p_user: user_id, p_pin: pin,
    });
    if (checked.error) return reply(503, { error: 'Acceso PIN no disponible' });
    if (!checked.data) return denied();

    const account = await admin.auth.admin.getUserById(user_id);
    const email = account.data.user?.email;
    if (account.error || !email || !account.data.user?.email_confirmed_at) return denied();
    const link = await admin.auth.admin.generateLink({ type: 'magiclink', email });
    const hash = link.data.properties?.hashed_token;
    if (link.error || !hash || link.data.user?.id !== user_id) return denied();

    const client = createClient(url, anonKey, { auth });
    const verified = await client.auth.verifyOtp({ token_hash: hash, type: 'email' });
    const session = verified.data.session;
    if (verified.error || !session || session.user.id !== user_id) return denied();

    // This JWT came directly from Supabase Auth. The RPC also verifies its session and owner.
    const payload = session.access_token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const sessionId = JSON.parse(atob(payload)).session_id;
    if (typeof sessionId !== 'string' || !uuid.test(sessionId)) return denied();

    const registered = await admin.rpc('lk_register_pin_session', {
      p_org: organization_id, p_user: user_id, p_generation: checked.data, p_session: sessionId,
    });
    if (registered.error || registered.data !== true) {
      await client.auth.signOut({ scope: 'local' });
      return denied();
    }
    return reply(200, { access_token: session.access_token, refresh_token: session.refresh_token });
  } catch {
    return reply(400, { error: 'Solicitud inválida' });
  }
});
