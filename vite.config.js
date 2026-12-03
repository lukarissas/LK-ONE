import { defineConfig, loadEnv } from 'vite';
import { resolve } from 'node:path';
import { buildLoyalty } from './scripts/build-loyalty.mjs';

import { validateSupabaseEnvironment } from './src/supabase-environment.js';

export default defineConfig(({ command, mode }) => {
  if (command === 'build') {
    const env = loadEnv(mode, process.cwd(), 'VITE_');
    const error = validateSupabaseEnvironment(
      mode,
      env.VITE_SUPABASE_URL?.trim(),
      env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim()
    );
    if (error) throw new Error('LK ONE: ' + error);
  }
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  return {
    plugins: [buildLoyalty({ mode, url: env.VITE_SUPABASE_URL?.trim(), publishableKey: env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim() })],
    esbuild: { jsx: 'automatic', jsxImportSource: 'react' },
    build: { rollupOptions: { input: {
      main: resolve(__dirname, 'index.html'),
      authPreview: resolve(__dirname, 'auth-preview.html')
    } } }
  };
});
