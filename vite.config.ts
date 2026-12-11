import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {createLogger, defineConfig} from 'vite';

const isTransientSocketError = (err: unknown): boolean => {
  if (!err || typeof err !== 'object') return false;
  const code = (err as NodeJS.ErrnoException).code;
  return (
    code === 'EPIPE' ||
    code === 'ECONNRESET' ||
    code === 'ECONNREFUSED' ||
    code === 'ERR_STREAM_DESTROYED'
  );
};

const baseLogger = createLogger();
const customLogger: typeof baseLogger = {
  ...baseLogger,
  error(msg, options) {
    if (
      (msg.includes('ws proxy error') ||
        msg.includes('ws proxy socket error') ||
        msg.includes('http proxy error')) &&
      (isTransientSocketError(options?.error) ||
        msg.includes('EPIPE') ||
        msg.includes('ECONNRESET') ||
        msg.includes('ECONNREFUSED'))
    ) {
      return;
    }
    baseLogger.error(msg, options);
  },
};

export default defineConfig(() => {
  return {
    customLogger,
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
            proxy.on('error', (err, _req, res) => {
              if (isTransientSocketError(err)) {
                if (res && 'destroyed' in res && !res.destroyed) {
                  res.destroy();
                }
                return;
              }
              console.error('[vite ws proxy error]', err.message);
            });

            proxy.on('proxyReqWs', (_proxyReq, _req, socket) => {
              socket.on('error', (err) => {
                if (!isTransientSocketError(err)) {
                  console.error('[vite ws client socket error]', err.message);
                }
              });
            });

            proxy.on('open', (proxySocket) => {
              proxySocket.on('error', (err) => {
                if (!isTransientSocketError(err)) {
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
