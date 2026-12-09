import { Router, type RequestHandler } from 'express';
import type { HeartbeatResponse, PairResponse } from '../../shared/api';
import type { Store } from '../state/store';
import type { DbState, StoredLocation } from '../types';
import type { Presence } from '../services/presence';
import type { Hub } from '../ws/hub';
import type { ServerConfig } from '../env';
import type { TokenService } from '../auth/token';
import type { RateLimiter } from '../services/rateLimit';
import { createBearerAuth } from '../auth/bearer';
import { badRequest, rateLimited, unknownCode } from '../lib/errors';
import {
  asObject,
  optionalBoolean,
  optionalNumber,
  optionalString,
  requireBoolean,
  requireNumber,
  requireString,
} from '../lib/validate';
import { assertPairingUsable, findChildByPairingCode } from '../services/pairing';
import { acknowledgeCommand, countPendingCommands, pullPendingCommands } from '../services/commands';
import { toPolicyDto } from '../services/policy';

export interface DeviceRouteDeps {
  store: Store<DbState>;
  presence: Presence;
  hub: Hub;
  tokens: TokenService;
  limiter: RateLimiter;
  config: ServerConfig;
  now: () => number;
}

function parseLocation(value: unknown): StoredLocation | null {
  if (value === undefined || value === null) return null;
  const raw = asObject(value);
  const lat = requireNumber(raw, 'lat', { min: -90, max: 90 });
  const lng = requireNumber(raw, 'lng', { min: -180, max: 180 });
  const accuracyMeters = requireNumber(raw, 'accuracyMeters', { min: 0, max: 100_000 });
  const address = optionalString(raw, 'address', { max: 200 }) ?? null;
  return { lat, lng, accuracyMeters, address, at: new Date().toISOString() };
}

export function createDeviceRoutes({
  store,
  presence,
  hub,
  tokens,
  limiter,
  config,
  now,
}: DeviceRouteDeps): Router {
  const router = Router();
  const auth: RequestHandler = createBearerAuth({ tokens, store });

  router.post('/pair', (req, res) => {
    const limited = limiter.check(`pair:${req.ip ?? 'unknown'}`);
    if (!limited.allowed) throw rateLimited(limited.retryAfterSeconds);

    const body = asObject(req.body);
    const pairingCode = requireString(body, 'pairingCode', { max: 12 });
    const deviceUid = requireString(body, 'deviceUid', { max: 128 });
    const deviceModel = optionalString(body, 'deviceModel', { max: 80 });
    const osVersion = optionalString(body, 'osVersion', { max: 80 });
    const dryRun = optionalBoolean(body, 'dryRun') ?? false;

    const child = findChildByPairingCode(store, pairingCode);
    if (!child) throw unknownCode();
    assertPairingUsable(child, now());

    const policy = toPolicyDto(child);
    const deviceName = child.deviceName ?? deviceModel ?? 'Android device';

    if (dryRun) {
      const preview: PairResponse = {
        status: 'valid',
        childId: child.childId,
        childName: child.name,
        deviceName,
        consumed: false,
        syncIntervalSeconds: config.syncIntervalSeconds,
        policy,
      };
      res.json(preview);
      return;
    }

    const { token, payload } = tokens.sign({ childId: child.childId, deviceUid });
    const pairedAt = new Date(now()).toISOString();

    store.mutate(() => {
      child.pairing = null;
      child.tokenId = payload.jti;
      child.deviceUid = deviceUid;
      child.pairedAt = pairedAt;
      if (deviceModel) child.deviceModel = deviceModel;
      if (osVersion) child.osVersion = osVersion;
      if (deviceModel && !child.deviceName) child.deviceName = deviceModel;
    });

    hub.broadcast({
      type: 'device.paired',
      childId: child.childId,
      deviceName: child.deviceName ?? deviceName,
      deviceModel: child.deviceModel,
      osVersion: child.osVersion,
      pairedAt,
    });

    const paired: PairResponse = {
      status: 'paired',
      childId: child.childId,
      childName: child.name,
      deviceName: child.deviceName ?? deviceName,
      consumed: true,
      syncIntervalSeconds: config.syncIntervalSeconds,
      deviceToken: token,
      tokenExpiresAt: new Date(payload.exp * 1000).toISOString(),
      policy,
    };
    res.json(paired);
  });

  router.get('/policy', auth, (req, res) => {
    const child = store.read().children[req.device!.childId];
    res.json({
      policyVersion: child.policy.version,
      updatedAt: child.policy.updatedAt,
      policy: toPolicyDto(child),
    });
  });

  router.post('/heartbeat', auth, (req, res) => {
    const body = asObject(req.body);
    const batteryLevel = requireNumber(body, 'batteryLevel', { min: 0, max: 100 });
    const isCharging = requireBoolean(body, 'isCharging');
    const screenTimeMinutes = requireNumber(body, 'screenTimeMinutes', { min: 0, max: 100_000 });
    const foregroundPackage = optionalString(body, 'foregroundPackage', { max: 200 }) ?? null;
    const policyVersionApplied = optionalNumber(body, 'policyVersionApplied', { min: 0 });
    const location = parseLocation(body.location);

    const perAppUsage: { packageName: string; minutes: number }[] = [];
    if (body.perAppUsage !== undefined) {
      if (!Array.isArray(body.perAppUsage) || body.perAppUsage.length > 300) {
        throw badRequest('"perAppUsage" must be an array of at most 300 entries');
      }
      for (const entry of body.perAppUsage) {
        const raw = asObject(entry);
        const packageName = typeof raw.packageName === 'string' ? raw.packageName.trim().slice(0, 200) : '';
        const minutes =
          typeof raw.minutes === 'number' && Number.isFinite(raw.minutes)
            ? Math.min(100_000, Math.max(0, Math.round(raw.minutes)))
            : 0;
        if (packageName) perAppUsage.push({ packageName, minutes });
      }
    }

    const child = store.read().children[req.device!.childId];
    const receivedAt = new Date(now()).toISOString();

    store.mutate(() => {
      child.telemetry = {
        batteryLevel,
        isCharging,
        screenTimeMinutes,
        foregroundPackage,
        perAppUsage,
        location,
        heartbeatCount: child.telemetry.heartbeatCount + 1,
        policyAckedVersion: policyVersionApplied ?? child.telemetry.policyAckedVersion,
        updatedAt: receivedAt,
      };
      child.lastSeenAt = receivedAt;
    });
    presence.markSeen(child.childId);

    hub.broadcast({
      type: 'device.heartbeat',
      childId: child.childId,
      receivedAt,
      batteryLevel,
      isCharging,
      screenTimeMinutes,
      foregroundPackage,
      location,
    });

    const response: HeartbeatResponse = {
      ok: true,
      serverTime: new Date(now()).toISOString(),
      policyVersion: child.policy.version,
      policyStale: (policyVersionApplied ?? -1) < child.policy.version,
      pendingCommandCount: countPendingCommands(child),
    };
    res.json(response);
  });

  router.get('/commands', auth, (req, res) => {
    const child = store.read().children[req.device!.childId];
    const { pending, newlyDelivered } = pullPendingCommands({ store, child, now });
    for (const cmd of newlyDelivered) {
      hub.broadcast({ type: 'command.updated', childId: child.childId, command: cmd });
    }
    res.json({
      serverTime: new Date(now()).toISOString(),
      commands: pending,
    });
  });

  router.post('/commands/:commandId/ack', auth, (req, res) => {
    const body = asObject(req.body);
    const status = requireString(body, 'status', { max: 20 });
    if (status !== 'executed' && status !== 'failed') {
      throw badRequest('"status" must be "executed" or "failed"');
    }
    const resultMessage = optionalString(body, 'resultMessage', { max: 200 }) ?? null;
    const child = store.read().children[req.device!.childId];
    const command = acknowledgeCommand({
      store,
      child,
      commandId: req.params.commandId,
      status,
      resultMessage,
      now,
    });
    hub.broadcast({ type: 'command.updated', childId: child.childId, command });
    res.json({ ok: true, command });
  });

  router.post('/sos', auth, (req, res) => {
    const body = asObject(req.body);
    const message = optionalString(body, 'message', { max: 200 }) ?? 'Emergency SOS triggered by child device';
    const location = parseLocation(body.location);
    const child = store.read().children[req.device!.childId];
    const triggeredAt = new Date(now()).toISOString();

    if (location) {
      store.mutate(() => {
        child.telemetry.location = location;
        child.lastSeenAt = triggeredAt;
      });
      presence.markSeen(child.childId);
    }

    hub.broadcast({
      type: 'device.sos',
      childId: child.childId,
      triggeredAt,
      message,
      location: location ?? child.telemetry.location,
    });
    res.json({ ok: true, triggeredAt });
  });

  router.post('/unpair', auth, (req, res) => {
    const child = store.read().children[req.device!.childId];
    store.mutate(() => {
      child.tokenId = null;
      child.deviceUid = null;
      child.pairedAt = null;
    });
    hub.broadcast({ type: 'device.unpaired', childId: child.childId });
    res.json({ ok: true });
  });

  return router;
}
