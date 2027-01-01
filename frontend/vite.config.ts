import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv, type Plugin } from 'vite';

/** Serves and builds the install manifest, so the app name lives in one place (.env). */
function manifest(name: string): Plugin {
  const source = JSON.stringify({
    name, short_name: name, description: 'Your tasks, all in one place.',
    id: '/', start_url: '/', scope: '/', display: 'standalone',
    background_color: '#F6F7FC', theme_color: '#F6F7FC',
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  });
  return {
    name: 'app-manifest',
    configureServer(server) {
      server.middlewares.use('/manifest.webmanifest', (_req, res) => {
        res.setHeader('Content-Type', 'application/manifest+json');
        res.end(source);
      });
    },
    generateBundle() { this.emitFile({ type: 'asset', fileName: 'manifest.webmanifest', source }); },
  };
}

export default defineConfig(({ mode }) => ({
  plugins: [react(), manifest(loadEnv(mode, process.cwd()).VITE_APP_NAME ?? 'To-do')],
  server: { port: 5173, strictPort: true, proxy: { '/api': 'http://localhost:4000' } },
}));
