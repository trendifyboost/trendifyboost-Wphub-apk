import { Router } from 'express';
import { asyncHandler } from '../lib/http';

const OFFLINE_DEVICE_STATUS = {
  bridgeOnline: false,
  state: 'none' as const,
  batteryLevel: null,
  charging: false,
  screenOn: false,
  foregroundPackage: null,
  foregroundActivity: null,
  packageCount: null,
};

function bridgeBaseUrl(): string {
  const port = Number(process.env.BRIDGE_PORT || 8787);
  return `http://127.0.0.1:${Number.isFinite(port) && port > 0 ? Math.floor(port) : 8787}`;
}

export function createUsbProxyRoutes(): Router {
  const router = Router();

  router.get(
    '/device',
    asyncHandler(async (_req, res) => {
      res.set('Cache-Control', 'no-store');
      try {
        const upstream = await fetch(`${bridgeBaseUrl()}/usb-api/device`, {
          signal: AbortSignal.timeout(3500),
          headers: { accept: 'application/json' },
        });
        if (!upstream.ok) {
          res.status(200).json({ ...OFFLINE_DEVICE_STATUS, updatedAt: new Date().toISOString() });
          return;
        }
        const payload = await upstream.json();
        res.status(200).json(payload);
      } catch {
        res.status(200).json({ ...OFFLINE_DEVICE_STATUS, updatedAt: new Date().toISOString() });
      }
    })
  );

  router.get(
    '/screenshot',
    asyncHandler(async (_req, res) => {
      res.set('Cache-Control', 'no-store');
      try {
        const upstream = await fetch(`${bridgeBaseUrl()}/usb-api/screenshot`, {
          signal: AbortSignal.timeout(15000),
        });
        if (!upstream.ok) {
          res.status(upstream.status).json({ error: 'screenshot unavailable' });
          return;
        }
        const buffer = Buffer.from(await upstream.arrayBuffer());
        res.set('Content-Type', upstream.headers.get('content-type') || 'image/png');
        res.status(200).send(buffer);
      } catch {
        res.status(503).json({ error: 'usb_bridge_offline' });
      }
    })
  );

  router.post(
    '/action',
    asyncHandler(async (req, res) => {
      try {
        const upstream = await fetch(`${bridgeBaseUrl()}/usb-api/action`, {
          method: 'POST',
          signal: AbortSignal.timeout(8000),
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(req.body ?? {}),
        });
        const data = await upstream.json().catch(() => ({ ok: false, error: 'invalid bridge response' }));
        res.status(upstream.status).json(data);
      } catch {
        res.status(503).json({ ok: false, error: 'USB bridge is not running. Start it locally with npm run usb.' });
      }
    })
  );

  return router;
}
