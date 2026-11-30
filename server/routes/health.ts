import { Router } from 'express';
import type { HealthResponse } from '../../shared/api';
import type { Store } from '../state/store';
import type { DbState } from '../types';
import type { Presence } from '../services/presence';
import type { ServerConfig } from '../env';

export function createHealthRoutes({
  store,
  presence,
  config,
  startedAt,
}: {
  store: Store<DbState>;
  presence: Presence;
  config: ServerConfig;
  startedAt: number;
}): Router {
  const router = Router();

  router.get('/health', (_req, res) => {
    const children = Object.values(store.read().children);
    const body: HealthResponse = {
      ok: true,
      uptimeSeconds: Math.floor((Date.now() - startedAt) / 1000),
      devicesOnline: children.filter((child) => child.tokenId && presence.isOnline(child)).length,
      version: config.version,
    };
    res.json(body);
  });

  return router;
}
