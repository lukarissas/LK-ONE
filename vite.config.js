import { defineConfig, loadEnv } from 'vite';
import { resolve } from 'node:path';
import { buildLoyalty } from './scripts/build-loyalty.mjs';

const stagingOrigin = 'https://svyszbhdrvtgwvljmyhk.supabase.co';

export default defineConfig(({ command, mode }) => {
  // The staging branch must never generate a misleading successful build without
  // the correct project configuration. Only publishable browser keys are allowed.
  if (command === 'build') {
    const env = loadEnv(mode, process.cwd(), 'VITE_');
    const required = ['VITE_SUPABASE_URL', 'VITE_SUPABASE_PUBLISHABLE_KEY'];
    const missing = required.filter((name) => !env[name]?.trim());
    if (missing.length) {
      throw new Error('LK ONE STAGING: faltan variables de compilación: ' + missing.join(', ') + '. Configúralas para el entorno correcto de Cloudflare Pages.');
    }
    let parsed;
    try { parsed = new URL(env.VITE_SUPABASE_URL.trim()); }
    catch { throw new Error('LK ONE STAGING: VITE_SUPABASE_URL no es una URL válida.'); }
    if (parsed.origin !== stagingOrigin || parsed.pathname !== '/' || parsed.search || parsed.hash) {
      throw new Error('LK ONE STAGING: URL Supabase incorrecta. No se permite conectar con el proyecto reservado para producción.');
    }
    if (!env.VITE_SUPABASE_PUBLISHABLE_KEY.trim().startsWith('sb_publishable_')) {
      throw new Error('LK ONE STAGING: usa una clave pública sb_publishable_ del proyecto de pruebas, nunca service_role ni sb_secret_.');
    }
  }
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  return {
    plugins: [buildLoyalty({ mode, url: env.VITE_SUPABASE_URL?.trim(), publishableKey: env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim() })],
    esbuild: { jsx: 'automatic', jsxImportSource: 'react' },
    build: { rollupOptions: { input: {
      main: resolve(__dirname, 'index.html'),
      authPreview: resolve(__dirname, 'auth-preview.html'),
      admin: resolve(__dirname, 'admin/index.html')
    } } }
  };
});
