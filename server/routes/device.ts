import { Router, type RequestHandler } from 'express';
import type {
  AppUsageItem,
  DevicePermissionStates,
  DevicePermissionStatus,
  HeartbeatResponse,
  NetworkTelemetry,
  PairResponse,
  ScreenMirrorFrame,
  VisitedDomainItem,
} from '../../shared/api';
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
  screenFrames?: Map<string, ScreenMirrorFrame>;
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

const VALID_CONNECTION_TYPES = new Set<NetworkTelemetry['connectionType']>([
  'wifi',
  'cellular',
  'ethernet',
  'vpn',
  'offline',
  'unknown',
]);

function parseNetworkTelemetry(value: unknown): NetworkTelemetry | null {
  if (value === undefined || value === null) return null;
  const raw = asObject(value);
  const rawType = typeof raw.connectionType === 'string' ? raw.connectionType.trim().toLowerCase() : 'unknown';
  const connectionType: NetworkTelemetry['connectionType'] = VALID_CONNECTION_TYPES.has(
    rawType as NetworkTelemetry['connectionType']
  )
    ? (rawType as NetworkTelemetry['connectionType'])
    : 'unknown';

  return {
    connectionType,
    carrierOrSsid: optionalString(raw, 'carrierOrSsid', { max: 120 }) ?? null,
    effectiveType: optionalString(raw, 'effectiveType', { max: 40 }) ?? null,
    signalStrengthDbm:
      typeof raw.signalStrengthDbm === 'number' && Number.isFinite(raw.signalStrengthDbm)
        ? Math.max(-150, Math.min(0, Math.round(raw.signalStrengthDbm)))
        : null,
    downlinkMbps:
      typeof raw.downlinkMbps === 'number' && Number.isFinite(raw.downlinkMbps)
        ? Math.max(0, Math.min(100_000, Math.round(raw.downlinkMbps * 10) / 10))
        : null,
    rttMs:
      typeof raw.rttMs === 'number' && Number.isFinite(raw.rttMs)
        ? Math.max(0, Math.min(60_000, Math.round(raw.rttMs)))
        : null,
    vpnActive: typeof raw.vpnActive === 'boolean' ? raw.vpnActive : undefined,
    dnsServer: optionalString(raw, 'dnsServer', { max: 80 }) ?? null,
    localIp: optionalString(raw, 'localIp', { max: 80 }) ?? null,
    rxBytesToday:
      typeof raw.rxBytesToday === 'number' && Number.isFinite(raw.rxBytesToday)
        ? Math.max(0, Math.round(raw.rxBytesToday))
        : null,
    txBytesToday:
      typeof raw.txBytesToday === 'number' && Number.isFinite(raw.txBytesToday)
        ? Math.max(0, Math.round(raw.txBytesToday))
        : null,
    transportActive: typeof raw.transportActive === 'boolean' ? raw.transportActive : undefined,
  };
}

function parseVisitedDomains(value: unknown, fallbackIso: string): VisitedDomainItem[] | undefined {
  if (value === undefined) return undefined;
  if (!Array.isArray(value) || value.length > 300) {
    throw badRequest('"visitedDomains" must be an array of at most 300 entries');
  }
  const list: VisitedDomainItem[] = [];
  for (const entry of value) {
    const raw = asObject(entry);
    const domain =
      typeof raw.domain === 'string' ? raw.domain.trim().toLowerCase().slice(0, 200) : '';
    if (!domain) continue;
    const rawVisits = typeof raw.visits === 'number' ? raw.visits : raw.count;
    const visits =
      typeof rawVisits === 'number' && Number.isFinite(rawVisits)
        ? Math.max(1, Math.min(1_000_000, Math.round(rawVisits)))
        : 1;
    const blocked = Boolean(raw.blocked);
    const lastVisitedAt =
      optionalString(raw, 'lastVisitedAt', { max: 60 }) ?? fallbackIso;
    const category = optionalString(raw, 'category', { max: 40 });
    list.push({ domain, visits, blocked, lastVisitedAt, ...(category ? { category } : {}) });
  }
  return list;
}

const VALID_PERMISSION_KEYS: ReadonlyArray<keyof DevicePermissionStates> = [
  'deviceAdmin',
  'usageAccess',
  'overlayLock',
  'accessibility',
  'batteryOptimization',
  'location',
  'camera',
  'microphone',
  'notifications',
  'screenShare',
  'vpnFilter',
];

const VALID_PERMISSION_STATUSES = new Set<DevicePermissionStatus>([
  'granted',
  'denied',
  'on_demand',
  'unsupported',
  'pending',
]);

function parsePermissionStates(value: unknown): DevicePermissionStates | null {
  if (value === undefined || value === null) return null;
  const raw = asObject(value);
  const parsed: DevicePermissionStates = {};
  for (const key of VALID_PERMISSION_KEYS) {
    const val = raw[key];
    if (val === undefined || val === null) continue;
    if (typeof val !== 'string' || !VALID_PERMISSION_STATUSES.has(val as DevicePermissionStatus)) {
      throw badRequest(`"permissionStates.${key}" must be a valid permission status`);
    }
    parsed[key] = val as DevicePermissionStatus;
  }
  return Object.keys(parsed).length > 0 ? parsed : null;
}

export function createDeviceRoutes({
  store,
  presence,
  hub,
  tokens,
  limiter,
  config,
  now,
  screenFrames,
}: DeviceRouteDeps): Router {
  const router = Router();
  const auth: RequestHandler = createBearerAuth({ tokens, store });

  router.post('/pair/validate', (req, res) => {
    const limited = limiter.check(`pair:${req.ip ?? 'unknown'}`);
    if (!limited.allowed) throw rateLimited(limited.retryAfterSeconds);

    const body = asObject(req.body);
    const pairingCode = requireString(body, 'pairingCode', { max: 12 });
    const child = findChildByPairingCode(store, pairingCode);
    if (!child) throw unknownCode();
    assertPairingUsable(child, now());

    res.json({
      status: 'valid',
      childId: child.childId,
      childName: child.name,
      deviceName: child.deviceName ?? 'Android device',
      consumed: false,
    });
  });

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
    const foregroundAppName = optionalString(body, 'foregroundAppName', { max: 120 }) ?? null;
    const policyVersionApplied = optionalNumber(body, 'policyVersionApplied', { min: 0 });
    const location = parseLocation(body.location);
    const permissionStates = parsePermissionStates(body.permissionStates);
    const networkInfo = parseNetworkTelemetry(body.networkInfo);
    const receivedAt = new Date(now()).toISOString();
    const visitedDomains = parseVisitedDomains(body.visitedDomains, receivedAt);

    let perAppUsage: AppUsageItem[] | undefined;
    if (body.perAppUsage !== undefined) {
      if (!Array.isArray(body.perAppUsage) || body.perAppUsage.length > 300) {
        throw badRequest('"perAppUsage" must be an array of at most 300 entries');
      }
      perAppUsage = [];
      for (const entry of body.perAppUsage) {
        const raw = asObject(entry);
        const packageName = typeof raw.packageName === 'string' ? raw.packageName.trim().slice(0, 200) : '';
        const appName = optionalString(raw, 'appName', { max: 100 });
        const lastUsedAt = optionalString(raw, 'lastUsedAt', { max: 60 });
        const minutes =
          typeof raw.minutes === 'number' && Number.isFinite(raw.minutes)
            ? Math.min(100_000, Math.max(0, Math.round(raw.minutes)))
            : 0;
        if (packageName) {
          perAppUsage.push({
            packageName,
            minutes,
            ...(appName ? { appName } : {}),
            ...(lastUsedAt ? { lastUsedAt } : {}),
          });
        }
      }
    }

    const child = store.read().children[req.device!.childId];
    const mergedPermissionStates = permissionStates
      ? { ...(child.telemetry.permissionStates ?? {}), ...permissionStates }
      : (child.telemetry.permissionStates ?? null);
    const mergedPerAppUsage = perAppUsage ?? child.telemetry.perAppUsage ?? [];
    const mergedVisitedDomains = visitedDomains ?? child.telemetry.visitedDomains ?? [];
    const mergedNetworkInfo = networkInfo ?? child.telemetry.networkInfo ?? null;
    const mergedForegroundAppName = foregroundAppName ?? child.telemetry.foregroundAppName ?? null;

    store.mutate(() => {
      child.telemetry = {
        batteryLevel,
        isCharging,
        screenTimeMinutes,
        foregroundPackage,
        foregroundAppName: mergedForegroundAppName,
        perAppUsage: mergedPerAppUsage,
        visitedDomains: mergedVisitedDomains,
        networkInfo: mergedNetworkInfo,
        location: location ?? child.telemetry.location,
        heartbeatCount: child.telemetry.heartbeatCount + 1,
        policyAckedVersion: policyVersionApplied ?? child.telemetry.policyAckedVersion,
        updatedAt: receivedAt,
        permissionStates: mergedPermissionStates,
      };
      child.lastSeenAt = receivedAt;
    });
    presence.markSeen(child.childId);
    const wsConnected = presence.isDeviceConnected(child.childId);

    hub.broadcast({
      type: 'device.heartbeat',
      childId: child.childId,
      receivedAt,
      batteryLevel,
      isCharging,
      screenTimeMinutes,
      foregroundPackage,
      foregroundAppName: mergedForegroundAppName,
      perAppUsage: mergedPerAppUsage,
      visitedDomains: mergedVisitedDomains,
      networkInfo: mergedNetworkInfo,
      wsConnected,
      location: child.telemetry.location,
      permissionStates: mergedPermissionStates,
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

  router.post('/screen-frame', auth, (req, res) => {
    const body = asObject(req.body);
    const active = requireBoolean(body, 'active');
    const child = store.read().children[req.device!.childId];
    const timestamp = new Date(now()).toISOString();

    if (!active) {
      screenFrames?.delete(child.childId);
      hub.broadcast({
        type: 'device.screen_stopped',
        childId: child.childId,
        stoppedAt: timestamp,
      });
      res.json({ ok: true, active: false, stoppedAt: timestamp });
      return;
    }

    const imageDataUrl = requireString(body, 'imageDataUrl', { max: 450_000 });
    if (!/^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(imageDataUrl)) {
      throw badRequest('"imageDataUrl" must be a valid base64-encoded image data URL');
    }
    const width = requireNumber(body, 'width', { min: 64, max: 3840 });
    const height = requireNumber(body, 'height', { min: 64, max: 3840 });
    const rawSource = optionalString(body, 'source', { max: 40 });
    const source: ScreenMirrorFrame['source'] =
      rawSource === 'android_media_projection' ? 'android_media_projection' : 'display';

    const frame: ScreenMirrorFrame = {
      imageDataUrl,
      width: Math.round(width),
      height: Math.round(height),
      capturedAt: timestamp,
      source,
      active: true,
    };
    screenFrames?.set(child.childId, frame);
    presence.markSeen(child.childId);

    hub.broadcast({
      type: 'device.screen_frame',
      childId: child.childId,
      frame,
    });
    res.json({ ok: true, active: true, capturedAt: timestamp });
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
