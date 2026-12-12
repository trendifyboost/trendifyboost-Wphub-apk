import test from 'node:test';
import assert from 'node:assert/strict';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { WebSocket } from 'ws';
import { createApp } from '../app';
import type { WsEvent } from '../../shared/api';

interface ApiResult {
  status: number;
  body: any;
}

function eventFeed(ws: WebSocket) {
  const queue: WsEvent[] = [];
  const waiters: Array<(event: WsEvent) => void> = [];
  ws.on('message', (raw) => {
    const event = JSON.parse(raw.toString()) as WsEvent;
    const waiter = waiters.shift();
    if (waiter) waiter(event);
    else queue.push(event);
  });
  return {
    next(timeoutMs = 3000): Promise<WsEvent> {
      const queued = queue.shift();
      if (queued) return Promise.resolve(queued);
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('Timed out waiting for WS event')), timeoutMs);
        waiters.push((event) => {
          clearTimeout(timer);
          resolve(event);
        });
      });
    },
  };
}

test('REST + WebSocket pairing flow', async (t) => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'familyguard-api-'));
  const handle = await createApp({
    config: {
      stateFile: path.join(dir, 'state.json'),
      tokenSecret: 'integration-secret',
      pairRateLimitPerMin: 100,
      pairingTtlMinutes: 60,
      offlineAfterSeconds: 120,
      allowedOrigins: [],
    },
  });
  const { port } = await handle.start(0);
  const base = `http://127.0.0.1:${port}`;

  t.after(async () => {
    await handle.stop();
    await fs.rm(dir, { recursive: true, force: true });
  });

  const call = async (pathname: string, init?: RequestInit): Promise<ApiResult> => {
    const response = await fetch(base + pathname, init);
    return { status: response.status, body: await response.json() };
  };
  const jsonInit = (body: unknown, method = 'POST'): RequestInit => ({
    method,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });

  await t.test('health is public', async () => {
    const result = await call('/api/health');
    assert.equal(result.status, 200);
    assert.equal(result.body.ok, true);
    assert.equal(typeof result.body.uptimeSeconds, 'number');
  });

  let pairingCode = '';
  let deviceToken = '';

  await t.test('registering a child issues a six-digit expiring code', async () => {
    const result = await call('/api/children', jsonInit({ childId: 'child-1', name: 'Amina' }));
    assert.equal(result.status, 201);
    assert.match(result.body.pairingCode, /^\d{6}$/);
    assert.equal(result.body.paired, false);
    pairingCode = result.body.pairingCode;

    const fetched = await call('/api/children/child-1/pairing-code');
    assert.equal(fetched.status, 200);
    assert.equal(fetched.body.pairingCode, pairingCode);
  });

  await t.test('dry-run validation does not consume the code', async () => {
    const preview = await call('/api/device/pair', jsonInit({ pairingCode, deviceUid: 'emu-1', dryRun: true }));
    assert.equal(preview.status, 200);
    assert.equal(preview.body.status, 'valid');
    assert.equal(preview.body.consumed, false);
    assert.equal(preview.body.deviceToken, undefined);

    const stillValid = await call('/api/children/child-1/pairing-code');
    assert.equal(stillValid.body.pairingCode, pairingCode);
  });

  await t.test('real pairing consumes the code and returns a device token', async () => {
    const paired = await call(
      '/api/device/pair',
      jsonInit({ pairingCode, deviceUid: 'emu-1', deviceModel: 'Pixel 7', osVersion: 'Android 14' })
    );
    assert.equal(paired.status, 200);
    assert.equal(paired.body.status, 'paired');
    assert.equal(paired.body.consumed, true);
    assert.equal(paired.body.deviceModel, undefined);
    assert.equal(typeof paired.body.deviceToken, 'string');
    deviceToken = paired.body.deviceToken;

    const consumed = await call('/api/children/child-1/pairing-code');
    assert.equal(consumed.status, 404);
    assert.equal(consumed.body.error.code, 'unknown_code');
  });

  await t.test('device policy requires a bearer token', async () => {
    const unauthorized = await call('/api/device/policy');
    assert.equal(unauthorized.status, 401);
    assert.equal(unauthorized.body.error.code, 'invalid_token');

    const authorized = await call('/api/device/policy', {
      headers: { authorization: `Bearer ${deviceToken}` },
    });
    assert.equal(authorized.status, 200);
    assert.equal(authorized.body.policyVersion, 1);
    assert.equal(authorized.body.policy.childId, 'child-1');
  });

  await t.test('dashboard policy push bumps the policy version', async () => {
    const pushed = await call(
      '/api/children/child-1/policy',
      jsonInit(
        {
          dailyLimitMinutes: 120,
          isInternetPaused: true,
          isBedtimeActive: false,
          timezone: 'Asia/Dhaka',
          schedule: {
            weekdayLimitMinutes: 120,
            weekendLimitMinutes: 180,
            bedtimeEnabled: true,
            bedtimeStart: '21:30',
            bedtimeEnd: '07:00',
            bedtimeDays: [0, 1, 2, 3, 4, 5, 6],
            schoolHoursEnabled: false,
            schoolHoursStart: '08:30',
            schoolHoursEnd: '15:00',
            schoolDays: [1, 2, 3, 4, 5],
          },
          appLimits: [
            { packageName: 'com.roblox.client', name: 'Roblox', status: 'limited', dailyLimitMinutes: 30 },
          ],
          webFilters: {
            safeSearch: true,
            youtubeRestricted: true,
            blockAdult: true,
            blockGambling: true,
            blockViolence: false,
            blockSocial: false,
            blockGaming: false,
            blockUnknown: false,
            customBlockedUrls: ['casino.test'],
            customAllowedUrls: [],
          },
        },
        'PUT'
      )
    );
    assert.equal(pushed.status, 200);
    assert.equal(pushed.body.policyVersion, 2);

    const fetched = await call('/api/device/policy', {
      headers: { authorization: `Bearer ${deviceToken}` },
    });
    assert.equal(fetched.body.policyVersion, 2);
    assert.equal(fetched.body.policy.internetPaused, true);
    assert.equal(fetched.body.policy.appLimits[0].packageName, 'com.roblox.client');
    assert.equal(fetched.body.policy.webFilters.safeSearch, true);
  });

  await t.test('heartbeats update status and stream over websocket', async () => {
    const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`);
    const feed = eventFeed(ws);
    await new Promise<void>((resolve, reject) => {
      ws.once('open', () => resolve());
      ws.once('error', reject);
    });

    const snapshot = await feed.next();
    assert.equal(snapshot.type, 'snapshot');

    const heartbeat = await call(
      '/api/device/heartbeat',
      jsonInit({
        batteryLevel: 72,
        isCharging: true,
        screenTimeMinutes: 45,
        perAppUsage: [{ packageName: 'com.roblox.client', minutes: 20 }],
        foregroundPackage: 'com.roblox.client',
        policyVersionApplied: 2,
        location: { lat: 23.8103, lng: 90.4125, accuracyMeters: 12, address: 'Banani, Dhaka' },
      }, 'POST')
    );
    // Heartbeat needs the bearer token; re-issue with auth header below.
    assert.equal(heartbeat.status, 401);

    const authorizedHeartbeat = await call('/api/device/heartbeat', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${deviceToken}` },
      body: JSON.stringify({
        batteryLevel: 72,
        isCharging: true,
        screenTimeMinutes: 45,
        perAppUsage: [{ packageName: 'com.roblox.client', minutes: 20 }],
        foregroundPackage: 'com.roblox.client',
        policyVersionApplied: 2,
        location: { lat: 23.8103, lng: 90.4125, accuracyMeters: 12, address: 'Banani, Dhaka' },
        permissionStates: {
          deviceAdmin: 'granted',
          usageAccess: 'granted',
          overlayLock: 'granted',
          accessibility: 'granted',
          batteryOptimization: 'granted',
          location: 'granted',
          camera: 'granted',
          microphone: 'granted',
          notifications: 'granted',
          screenShare: 'on_demand',
          vpnFilter: 'granted',
        },
      }),
    });
    assert.equal(authorizedHeartbeat.status, 200);
    assert.equal(authorizedHeartbeat.body.policyStale, false);

    const event = await feed.next();
    assert.equal(event.type, 'device.heartbeat');
    if (event.type === 'device.heartbeat') {
      assert.equal(event.childId, 'child-1');
      assert.equal(event.batteryLevel, 72);
      assert.equal(event.foregroundPackage, 'com.roblox.client');
      assert.equal(event.permissionStates?.deviceAdmin, 'granted');
      assert.equal(event.permissionStates?.accessibility, 'granted');
      assert.equal(event.permissionStates?.screenShare, 'on_demand');
    }

    ws.close();

    const status = await call('/api/children/child-1/status');
    assert.equal(status.body.isOnline, true);
    assert.equal(status.body.batteryLevel, 72);
    assert.equal(status.body.heartbeatCount, 1);
    assert.equal(status.body.policyVersion, 2);
    assert.equal(status.body.permissionStates?.deviceAdmin, 'granted');
    assert.equal(status.body.permissionStates?.accessibility, 'granted');
  });

  await t.test('remote commands queue, deliver to device, acknowledge, and broadcast over websocket', async () => {
    const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`);
    const feed = eventFeed(ws);
    await new Promise<void>((resolve, reject) => {
      ws.once('open', () => resolve());
      ws.once('error', reject);
    });
    const snap = await feed.next();
    assert.equal(snap.type, 'snapshot');

    const queued = await call(
      '/api/children/child-1/commands',
      jsonInit({ action: 'send_message', payload: { message: 'Dinner is ready' } })
    );
    assert.equal(queued.status, 201);
    assert.equal(queued.body.command.status, 'queued');
    assert.equal(queued.body.command.action, 'send_message');
    const cmdId = queued.body.command.id as string;

    const queuedEvt = await feed.next();
    assert.equal(queuedEvt.type, 'command.queued');

    const unauthorizedPull = await call('/api/device/commands');
    assert.equal(unauthorizedPull.status, 401);

    const pulled = await call('/api/device/commands', {
      headers: { authorization: `Bearer ${deviceToken}` },
    });
    assert.equal(pulled.status, 200);
    assert.equal(pulled.body.commands.length, 1);
    assert.equal(pulled.body.commands[0].id, cmdId);
    assert.equal(pulled.body.commands[0].status, 'delivered');

    const deliveredEvt = await feed.next();
    assert.equal(deliveredEvt.type, 'command.updated');

    const acked = await call(`/api/device/commands/${cmdId}/ack`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${deviceToken}` },
      body: JSON.stringify({ status: 'executed', resultMessage: 'Displayed notice on screen' }),
    });
    assert.equal(acked.status, 200);
    assert.equal(acked.body.command.status, 'executed');

    const ackEvt = await feed.next();
    assert.equal(ackEvt.type, 'command.updated');

    const second = await call('/api/children/child-1/commands', jsonInit({ action: 'ring_alarm', payload: { durationSeconds: 20 } }));
    assert.equal(second.status, 201);
    await feed.next();

    const cancelled = await call(`/api/children/child-1/commands/${second.body.command.id}/cancel`, {
      method: 'POST',
    });
    assert.equal(cancelled.status, 200);
    assert.equal(cancelled.body.command.status, 'cancelled');

    const invalid = await call('/api/children/child-1/commands', jsonInit({ action: 'exec_shell' }));
    assert.equal(invalid.status, 400);

    ws.close();
  });

  await t.test('screen mirroring commands and live frames stream over websocket', async () => {
    const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`);
    const feed = eventFeed(ws);
    await new Promise<void>((resolve, reject) => {
      ws.once('open', () => resolve());
      ws.once('error', reject);
    });
    const snap = await feed.next();
    assert.equal(snap.type, 'snapshot');

    const reqMirror = await call('/api/children/child-1/commands', jsonInit({ action: 'request_screen_mirror' }));
    assert.equal(reqMirror.status, 201);
    assert.equal(reqMirror.body.command.action, 'request_screen_mirror');
    const qEvt = await feed.next();
    assert.equal(qEvt.type, 'command.queued');

    const pulled = await call('/api/device/commands', {
      headers: { authorization: `Bearer ${deviceToken}` },
    });
    assert.equal(pulled.status, 200);
    assert.equal(pulled.body.commands[0].action, 'request_screen_mirror');
    const delivEvt = await feed.next();
    assert.equal(delivEvt.type, 'command.updated');

    const invalidFrame = await call('/api/device/screen-frame', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${deviceToken}` },
      body: JSON.stringify({
        imageDataUrl: 'https://evil.example/img.jpg',
        width: 540,
        height: 960,
        active: true,
      }),
    });
    assert.equal(invalidFrame.status, 400);

    const sampleDataUrl = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAA==';
    const postFrame = await call('/api/device/screen-frame', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${deviceToken}` },
      body: JSON.stringify({
        imageDataUrl: sampleDataUrl,
        width: 540,
        height: 960,
        active: true,
        source: 'android_media_projection',
      }),
    });
    assert.equal(postFrame.status, 200);
    assert.equal(postFrame.body.ok, true);

    const frameEvt = await feed.next();
    assert.equal(frameEvt.type, 'device.screen_frame');
    if (frameEvt.type === 'device.screen_frame') {
      assert.equal(frameEvt.childId, 'child-1');
      assert.equal(frameEvt.frame.width, 540);
      assert.equal(frameEvt.frame.height, 960);
      assert.equal(frameEvt.frame.source, 'android_media_projection');
      assert.equal(frameEvt.frame.imageDataUrl, sampleDataUrl);
    }

    const fetchedFrame = await call('/api/children/child-1/screen-frame');
    assert.equal(fetchedFrame.status, 200);
    assert.equal(fetchedFrame.body.frame.imageDataUrl, sampleDataUrl);

    const stopFrame = await call('/api/device/screen-frame', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${deviceToken}` },
      body: JSON.stringify({
        imageDataUrl: '',
        width: 64,
        height: 64,
        active: false,
      }),
    });
    assert.equal(stopFrame.status, 200);

    const stoppedEvt = await feed.next();
    assert.equal(stoppedEvt.type, 'device.screen_stopped');

    const clearedFrame = await call('/api/children/child-1/screen-frame');
    assert.equal(clearedFrame.status, 200);
    assert.equal(clearedFrame.body.frame, null);

    ws.close();
  });

  await t.test('unpair revokes the device token', async () => {
    const unpaired = await call('/api/device/unpair', {
      method: 'POST',
      headers: { authorization: `Bearer ${deviceToken}` },
    });
    assert.equal(unpaired.status, 200);

    const revoked = await call('/api/device/policy', {
      headers: { authorization: `Bearer ${deviceToken}` },
    });
    assert.equal(revoked.status, 403);
    assert.equal(revoked.body.error.code, 'token_revoked');

    const regenerated = await call('/api/children/child-1/pairing-code', { method: 'POST' });
    assert.equal(regenerated.status, 200);
    assert.match(regenerated.body.pairingCode, /^\d{6}$/);

    // Pairing accepts codes formatted with spaces or dashes (e.g. "123-456")
    const formattedCode = `${regenerated.body.pairingCode.slice(0, 3)}-${regenerated.body.pairingCode.slice(3)}`;
    const rePaired = await call(
      '/api/device/pair',
      jsonInit({ pairingCode: formattedCode, deviceUid: 'emu-2', deviceModel: 'Pixel 8' })
    );
    assert.equal(rePaired.status, 200);
    assert.equal(rePaired.body.status, 'paired');
    const secondToken = rePaired.body.deviceToken as string;

    // Dashboard unpair revokes the token and immediately issues a fresh pairing code
    const dashUnpaired = await call('/api/children/child-1/unpair', { method: 'POST' });
    assert.equal(dashUnpaired.status, 200);
    assert.equal(dashUnpaired.body.ok, true);
    assert.match(dashUnpaired.body.pairingCode, /^\d{6}$/);

    const secondRevoked = await call('/api/device/policy', {
      headers: { authorization: `Bearer ${secondToken}` },
    });
    assert.equal(secondRevoked.status, 403);
    assert.equal(secondRevoked.body.error.code, 'token_revoked');
  });

  await t.test('malformed JSON and unknown routes fail cleanly', async () => {
    const malformed = await call('/api/children', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{',
    });
    assert.equal(malformed.status, 400);
    assert.equal(malformed.body.error.code, 'invalid_payload');

    const missing = await call('/api/nope');
    assert.equal(missing.status, 404);
    assert.equal(missing.body.error.code, 'not_found');
  });

  await t.test('dashboard reset requires confirmation', async () => {
    const refused = await call('/api/dashboard/reset', jsonInit({ confirm: false }));
    assert.equal(refused.status, 400);

    const reset = await call('/api/dashboard/reset', jsonInit({ confirm: true }));
    assert.equal(reset.status, 200);
    assert.equal(reset.body.removedChildren, 1);
  });
});

test('pairing attempts are rate limited per IP', async (t) => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'familyguard-rate-'));
  const handle = await createApp({
    config: {
      stateFile: path.join(dir, 'state.json'),
      tokenSecret: 'rate-secret',
      pairRateLimitPerMin: 2,
      allowedOrigins: [],
    },
  });
  const { port } = await handle.start(0);
  const base = `http://127.0.0.1:${port}`;

  t.after(async () => {
    await handle.stop();
    await fs.rm(dir, { recursive: true, force: true });
  });

  const attempt = async () => {
    const response = await fetch(`${base}/api/device/pair`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ pairingCode: '000000', deviceUid: 'emu-1' }),
    });
    return { status: response.status, body: await response.json() };
  };

  assert.equal((await attempt()).status, 404);
  assert.equal((await attempt()).status, 404);
  const limited = await attempt();
  assert.equal(limited.status, 429);
  assert.equal(limited.body.error.code, 'rate_limited');
});
