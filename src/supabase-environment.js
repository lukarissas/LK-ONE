// Vite's default build mode continues to target the staging deployment.
export function validateSupabaseEnvironment(mode, url, key) {
  const expectedOrigin = mode === 'lk-production'
    ? 'https://uedkvnmxkmyoarknrvxf.supabase.co'
    : 'https://svyszbhdrvtgwvljmyhk.supabase.co';
  const missing = [
    !url && 'VITE_SUPABASE_URL',
    !key && 'VITE_SUPABASE_PUBLISHABLE_KEY'
  ].filter(Boolean);
  if (missing.length) return 'Faltan variables de compilación: ' + missing.join(', ');
  if (!key.startsWith('sb_publishable_')) return 'Se requiere una clave pública sb_publishable_.';
  if (url !== expectedOrigin && url !== expectedOrigin + '/') {
    return 'La URL de Supabase no corresponde al entorno seleccionado.';
  }
  return '';
}
