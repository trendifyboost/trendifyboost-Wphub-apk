import { Router } from 'express';
import type {
  PairingInfo,
  PushPolicyResponse,
  RegisterChildResponse,
  ScreenMirrorFrame,
  ServerChildView,
} from '../../shared/api';
import type { Store } from '../state/store';
import type { DbState, StoredChild } from '../types';
import { emptyTelemetry } from '../types';
import type { Presence } from '../services/presence';
import type { Hub } from '../ws/hub';
import type { ServerConfig } from '../env';
import { alreadyPaired, badRequest, unknownChild, unknownCode } from '../lib/errors';
import { asObject, optionalNumber, optionalString, requireBoolean, requireNumber, requireString } from '../lib/validate';
import { parseAppLimits, parseSchedule, parseWebFilters } from '../lib/policyPayload';
import { createDefaultPolicy } from '../services/policy';
import { issuePairingCode } from '../services/pairing';
import { cancelCommand, enqueueCommand, listCommands, parseRemoteCommandInput } from '../services/commands';
import { toChildStatus, toServerChildView } from '../services/views';

export interface DashboardRouteDeps {
  store: Store<DbState>;
  presence: Presence;
  hub: Hub;
  config: ServerConfig;
  now: () => number;
  screenFrames?: Map<string, ScreenMirrorFrame>;
}

export function createDashboardRoutes({ store, presence, hub, config, now, screenFrames }: DashboardRouteDeps): Router {
  const router = Router();

  const requireChild = (childId: string): StoredChild => {
    const child = store.read().children[childId];
    if (!child) throw unknownChild();
    return child;
  };

  const listChildren = (): ServerChildView[] =>
    Object.values(store.read().children).map((child) => toServerChildView(child, presence.isOnline(child)));

  const pairingInfo = (child: StoredChild): PairingInfo => {
    if (!child.pairing) throw unknownCode();
    return {
      childId: child.childId,
      pairingCode: child.pairing.code,
      expiresAt: child.pairing.expiresAt,
      ttlSeconds: config.pairingTtlMinutes * 60,
    };
  };

  router.get('/children', (req, res) => {
    const ownerId = typeof req.query.ownerId === 'string' && req.query.ownerId.trim() ? req.query.ownerId.trim() : null;
    const all = listChildren();
    const filtered = ownerId ? all.filter((c) => !c.ownerId || c.ownerId === ownerId) : all;
    res.json({ children: filtered });
  });

  router.post('/children', (req, res) => {
    const body = asObject(req.body);
    const childId = requireString(body, 'childId', { max: 64 });
    if (!/^[A-Za-z0-9_-]+$/.test(childId)) {
      throw badRequest('childId may only contain letters, digits, "-" and "_"');
    }
    const name = requireString(body, 'name', { max: 60 });
    const ownerId = optionalString(body, 'ownerId', { max: 128 }) ?? null;
    const deviceName = optionalString(body, 'deviceName', { max: 80 });
    const deviceModel = optionalString(body, 'deviceModel', { max: 80 });
    const osVersion = optionalString(body, 'osVersion', { max: 80 });
    const timezone = optionalString(body, 'timezone', { max: 64 }) ?? 'UTC';
    const dailyLimitMinutes = optionalNumber(body, 'dailyLimitMinutes', { min: 0, max: 1440 }) ?? 180;

    let child = store.read().children[childId];
    let created = false;

    if (!child) {
      created = true;
      const createdAt = new Date(now()).toISOString();
      child = {
        childId,
        ownerId,
        name,
        createdAt,
        deviceName: deviceName ?? null,
        deviceModel: deviceModel ?? null,
        osVersion: osVersion ?? null,
        timezone,
        dailyLimitMinutes,
        pairing: null,
        tokenId: null,
        deviceUid: null,
        pairedAt: null,
        lastSeenAt: null,
        policy: createDefaultPolicy({ childId, dailyAllowanceMinutes: dailyLimitMinutes, timezone, now }),
        telemetry: emptyTelemetry(),
      };
      store.mutate((state) => {
        state.children[childId] = child as StoredChild;
      });
    } else {
      if (child.tokenId) throw alreadyPaired();
      store.mutate(() => {
        child!.name = name;
        if (ownerId && !child!.ownerId) child!.ownerId = ownerId;
        if (deviceName) child!.deviceName = deviceName;
        if (deviceModel) child!.deviceModel = deviceModel;
        if (osVersion) child!.osVersion = osVersion;
      });
    }

    if (!child.pairing || Date.parse(child.pairing.expiresAt) <= now()) {
      issuePairingCode({ store, child, ttlMinutes: config.pairingTtlMinutes, now });
    }

    hub.broadcast({ type: 'snapshot', serverTime: new Date(now()).toISOString(), children: listChildren() });

    const response: RegisterChildResponse = { ...pairingInfo(child), paired: false };
    res.status(created ? 201 : 200).json(response);
  });

  router.get('/children/:childId/pairing-code', (req, res) => {
    const child = requireChild(req.params.childId);
    res.json(pairingInfo(child));
  });

  router.post('/children/:childId/pairing-code', (req, res) => {
    const child = requireChild(req.params.childId);
    if (child.tokenId) throw alreadyPaired();
    issuePairingCode({ store, child, ttlMinutes: config.pairingTtlMinutes, now });
    res.json(pairingInfo(child));
  });

  router.post('/children/:childId/unpair', (req, res) => {
    const child = requireChild(req.params.childId);
    store.mutate(() => {
      child.tokenId = null;
      child.deviceUid = null;
      child.pairedAt = null;
      child.lastSeenAt = null;
    });
    issuePairingCode({ store, child, ttlMinutes: config.pairingTtlMinutes, now });
    hub.broadcast({ type: 'device.unpaired', childId: child.childId });
    hub.broadcast({ type: 'snapshot', serverTime: new Date(now()).toISOString(), children: listChildren() });
    res.json({ ok: true, ...pairingInfo(child) });
  });

  router.put('/children/:childId/policy', (req, res) => {
    const child = requireChild(req.params.childId);
    const body = asObject(req.body);

    const dailyAllowanceMinutes = requireNumber(body, 'dailyLimitMinutes', { min: 0, max: 1440 });
    const internetPaused = requireBoolean(body, 'isInternetPaused');
    const bedtimeActive = requireBoolean(body, 'isBedtimeActive');
    const timezone = optionalString(body, 'timezone', { max: 64 }) ?? child.timezone;
    const schedule = parseSchedule(body.schedule);
    const appLimits = parseAppLimits(body.appLimits);
    const webFilters = parseWebFilters(body.webFilters);
    const updatedAt = new Date(now()).toISOString();
    const policyVersion = child.policy.version + 1;

    store.mutate(() => {
      child.policy = {
        version: policyVersion,
        updatedAt,
        timezone,
        dailyAllowanceMinutes,
        internetPaused,
        bedtimeActive,
        schedule,
        appLimits,
        webFilters,
      };
      child.dailyLimitMinutes = dailyAllowanceMinutes;
      child.timezone = timezone;
    });

    hub.broadcast({ type: 'policy.updated', childId: child.childId, policyVersion, updatedAt });

    const response: PushPolicyResponse = { childId: child.childId, policyVersion, updatedAt };
    res.json(response);
  });

  router.get('/children/:childId/status', (req, res) => {
    const child = requireChild(req.params.childId);
    res.json(toChildStatus(child, presence.isOnline(child), presence.isDeviceConnected(child.childId)));
  });

  router.get('/children/:childId/screen-frame', (req, res) => {
    const child = requireChild(req.params.childId);
    res.json({ childId: child.childId, frame: screenFrames?.get(child.childId) ?? null });
  });

  router.get('/children/:childId/commands', (req, res) => {
    const child = requireChild(req.params.childId);
    res.json({ childId: child.childId, commands: listCommands(child) });
  });

  router.post('/children/:childId/commands', (req, res) => {
    const child = requireChild(req.params.childId);
    const { action, payload } = parseRemoteCommandInput(req.body);
    const command = enqueueCommand({ store, child, action, payload, now });
    hub.broadcast({ type: 'command.queued', childId: child.childId, command });
    res.status(201).json({ command });
  });

  router.post('/children/:childId/commands/:commandId/cancel', (req, res) => {
    const child = requireChild(req.params.childId);
    const command = cancelCommand({
      store,
      child,
      commandId: req.params.commandId,
      now,
    });
    hub.broadcast({ type: 'command.updated', childId: child.childId, command });
    res.json({ command });
  });

  router.post('/dashboard/reset', (req, res) => {
    const body = asObject(req.body);
    if (body.confirm !== true) {
      res.status(400).json({ error: { code: 'invalid_payload', message: 'Set {"confirm": true} to reset' } });
      return;
    }
    const removedChildren = Object.keys(store.read().children).length;
    store.mutate((state) => {
      state.children = {};
    });
    hub.broadcast({ type: 'snapshot', serverTime: new Date(now()).toISOString(), children: [] });
    res.json({ ok: true, removedChildren });
  });

  return router;
}
