import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';

// `--mode single` genera un único index.html autocontenido (útil para previsualizar
// la app sin servidor). El modo normal genera el build estándar para Vercel/Netlify.
export default defineConfig(({ mode }) => ({
  plugins: [react(), ...(mode === 'single' ? [viteSingleFile()] : [])],
  build: {
    outDir: mode === 'single' ? 'dist-single' : 'dist',
    chunkSizeWarningLimit: 1500,
  },
  // pruebas unitarias de Entreno (Vitest + fake-indexeddb)
  test: { environment: 'node', include: ['src/train/test/**/*.test.ts'], setupFiles: ['./src/train/test/setup.ts'] },
}) as never);
