import { defineConfig } from 'vite';
import { resolve } from 'node:path';
export default defineConfig({esbuild:{jsx:'automatic',jsxImportSource:'react'},build:{rollupOptions:{input:{main:resolve(__dirname,'index.html'),authPreview:resolve(__dirname,'auth-preview.html')}}}});
