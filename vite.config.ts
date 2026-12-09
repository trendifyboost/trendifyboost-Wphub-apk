import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig} from 'vite';

export default defineConfig(() => {
  return {
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : { ignored: ['**/server/data/**'] },
      proxy: {
        '/api': { target: `http://127.0.0.1:${process.env.API_PORT || 3001}`, changeOrigin: false },
        '/ws': {
          target: `ws://127.0.0.1:${process.env.API_PORT || 3001}`,
          ws: true,
          configure: (proxy) => {
            const isTransientSocketError = (err: NodeJS.ErrnoException | undefined) =>
              err?.code === 'EPIPE' || err?.code === 'ECONNRESET' || err?.code === 'ECONNREFUSED';

            proxy.on('error', (err, _req, res) => {
              if (isTransientSocketError(err as NodeJS.ErrnoException)) {
                if (res && 'destroyed' in res && !res.destroyed) {
                  res.destroy();
                }
                return;
              }
              console.error('[vite ws proxy error]', err.message);
            });

            proxy.on('proxyReqWs', (_proxyReq, _req, socket) => {
              socket.on('error', (err) => {
                if (!isTransientSocketError(err as NodeJS.ErrnoException)) {
                  console.error('[vite ws client socket error]', err.message);
                }
              });
            });

            proxy.on('open', (proxySocket) => {
              proxySocket.on('error', (err) => {
                if (!isTransientSocketError(err as NodeJS.ErrnoException)) {
                  console.error('[vite ws target socket error]', err.message);
                }
              });
            });
          },
        },
        '/usb-api': { target: `http://127.0.0.1:${process.env.API_PORT || 3001}`, changeOrigin: false },
      },
    },
  };
});
