import fs from 'node:fs';
import { createServer, type Server } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import type { Express } from 'express';
import type { ScreenMirrorFrame } from '../shared/api';
import { loadConfig, type ServerConfig } from './env';
import { createStore, type Store } from './state/store';
import { emptyState, type DbState } from './types';
import { createTokenService } from './auth/token';
import { createParentTokenService } from './auth/parentAuth';
import { createPresence, type Presence } from './services/presence';
import { createRateLimiter } from './services/rateLimit';
import { createHub, type Hub } from './ws/hub';
import { createAuthRoutes } from './routes/auth';
import { createHealthRoutes } from './routes/health';
import { createDashboardRoutes } from './routes/dashboard';
import { createDeviceRoutes } from './routes/device';
import { createUsbProxyRoutes } from './routes/usbProxy';
import { errorHandler, notFoundHandler, requireJsonBody } from './lib/http';
import { toServerChildView } from './services/views';

export interface AppHandle {
  app: Express;
  server: Server;
  store: Store<DbState>;
  hub: Hub;
  presence: Presence;
  config: ServerConfig;
  start(port?: number): Promise<{ port: number }>;
  stop(): Promise<void>;
  flush(): Promise<void>;
}

export async function createApp({ config: overrides = {} }: { config?: Partial<ServerConfig> } = {}): Promise<AppHandle> {
  const config = loadConfig(overrides);
  const now = () => Date.now();

  const store = createStore<DbState>({ filePath: config.stateFile, fallback: emptyState });
  await store.load();

  const tokens = createTokenService({ secret: config.tokenSecret, ttlSeconds: config.tokenTtlSeconds, now });
  const parentTokens = createParentTokenService({ secret: config.tokenSecret, now });
  const presence = createPresence({ store, offlineAfterSeconds: config.offlineAfterSeconds, now });
  const limiter = createRateLimiter({ limit: config.pairRateLimitPerMin, windowMs: 60_000, now });

  const app = express();
  app.disable('x-powered-by');
  if (config.production) {
    app.set('trust proxy', 1);
  }
  app.use(requireJsonBody);
  app.use(express.json({ limit: '512kb' }));

  const server = createServer(app);
  const screenFrames = new Map<string, ScreenMirrorFrame>();
  const listChildren = () =>
    Object.values(store.read().children).map((child) =>
      toServerChildView(child, presence.isOnline(child), presence.isDeviceConnected(child.childId))
    );

  const hub = createHub({
    server,
    allowedOrigins: config.allowedOrigins,
    getChildren: listChildren,
    tokens,
    store,
    presence,
  });

  app.use('/api', createHealthRoutes({ store, presence, config, startedAt: now() }));
  app.use('/api/auth', createAuthRoutes({ store, parentTokens, limiter, now }));
  app.use('/api', createDashboardRoutes({ store, presence, hub, config, now, screenFrames }));
  app.use('/api/device', createDeviceRoutes({ store, presence, hub, tokens, limiter, config, now, screenFrames }));
  app.use('/usb-api', createUsbProxyRoutes());

  const moduleDir = path.dirname(fileURLToPath(import.meta.url));
  const candidateDistDirs = [
    path.resolve(process.cwd(), 'dist'),
    path.resolve(moduleDir, '../dist'),
  ];
  const distDir = candidateDistDirs.find((dir) => fs.existsSync(path.join(dir, 'index.html')));
  if (config.production && distDir) {
    const distIndex = path.join(distDir, 'index.html');
    app.use(express.static(distDir));
    app.get('*', (req, res, next) => {
      if (
        req.path.startsWith('/api/') ||
        req.path === '/api' ||
        req.path.startsWith('/usb-api/') ||
        req.path === '/usb-api'
      ) {
        next();
        return;
      }
      res.sendFile(distIndex);
    });
  }

  app.use(notFoundHandler);
  app.use(errorHandler);

  const offlineTimer = setInterval(() => {
    for (const childId of presence.sweep()) {
      hub.broadcast({
        type: 'device.offline',
        childId,
        lastSeenAt: store.read().children[childId]?.lastSeenAt ?? null,
      });
    }
  }, 5_000);
  offlineTimer.unref?.();

  return {
    app,
    server,
    store,
    hub,
    presence,
    config,
    async start(port = config.port) {
      if (server.listening) throw new Error('Server is already listening');
      await new Promise<void>((resolve, reject) => {
        const onError = (error: Error) => reject(error);
        server.once('error', onError);
        server.listen(port, config.host, () => {
          server.off('error', onError);
          resolve();
        });
      });
      const address = server.address();
      const actualPort = typeof address === 'object' && address ? address.port : port;
      return { port: actualPort };
    },
    async stop() {
      clearInterval(offlineTimer);
      await hub.close();
      if (server.listening) {
        await new Promise<void>((resolve, reject) => {
          server.close((error) => (error ? reject(error) : resolve()));
        });
      }
      await store.flush();
    },
    flush: () => store.flush(),
  };
}
