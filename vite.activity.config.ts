// Builds the Discord focus room page (activity/) into dist-activity/, served by
// the Cloudflare Worker in worker/ (SPEC §14, phase 13).
//   npm run room:dev    page on http://localhost:5174 + the Worker on 8787 (made-up logins)
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  root: 'activity',
  base: '/',
  publicDir: '../public',
  plugins: [react(), tailwindcss()],
  define: { __APP_VERSION__: JSON.stringify('activity') },
  build: { outDir: '../dist-activity', emptyOutDir: true },
  server: {
    port: 5174,
    strictPort: true,
    proxy: { '/api': { target: 'http://localhost:8787', ws: true } },
  },
});
