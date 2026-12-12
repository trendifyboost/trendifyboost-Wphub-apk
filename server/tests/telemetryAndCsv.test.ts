import test from 'node:test';
import assert from 'node:assert/strict';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { WebSocket } from 'ws';
import { createApp } from '../app';
import type { WsEvent } from '../../shared/api';
import {
  buildDeviceActivityAndSyncCsv,
  buildSyncHistoryCsv,
  escapeCsvCell,
  toCsvString,
} from '../../src/lib/csvExport';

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

test('24/7 device WebSocket channel, live command push, and network/app/domain telemetry', async (t) => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'familyguard-ws-telemetry-'));
  const handle = await createApp({
    config: {
      stateFile: path.join(dir, 'state.json'),
      tokenSecret: 'ws-telemetry-secret',
      pairRateLimitPerMin: 100,
      pairingTtlMinutes: 60,
      offlineAfterSeconds: 1,
      allowedOrigins: [],
    },
  });
  const { port } = await handle.start(0);
  const base = `http://127.0.0.1:${port}`;

  t.after(async () => {
    await handle.stop();
    await fs.rm(dir, { recursive: true, force: true });
  });

  const reg = await fetch(`${base}/api/children`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ childId: 'child-ws-1', name: 'Nabil' }),
  }).then((r) => r.json());

  const validated = await fetch(`${base}/api/device/pair/validate`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ pairingCode: reg.pairingCode }),
  }).then((r) => r.json());
  assert.equal(validated.status, 'valid');
  assert.equal(validated.childName, 'Nabil');
  assert.equal(validated.consumed, false);

  const paired = await fetch(`${base}/api/device/pair`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      pairingCode: reg.pairingCode,
      deviceUid: 'android-uid-99',
      deviceModel: 'Redmi Note 13',
      osVersion: 'Android 14',
    }),
  }).then((r) => r.json());
  const deviceToken = paired.deviceToken as string;
  assert.ok(deviceToken);

  // Dashboard WS listener
  const adminWs = new WebSocket(`ws://127.0.0.1:${port}/ws`);
  const adminFeed = eventFeed(adminWs);
  await new Promise<void>((resolve, reject) => {
    adminWs.once('open', () => resolve());
    adminWs.once('error', reject);
  });
  const snap = await adminFeed.next();
  assert.equal(snap.type, 'snapshot');

  // Connect device over 24/7 WebSocket channel
  const deviceWs = new WebSocket(`ws://127.0.0.1:${port}/ws?deviceToken=${encodeURIComponent(deviceToken)}`);
  const deviceFeed = eventFeed(deviceWs);
  await new Promise<void>((resolve, reject) => {
    deviceWs.once('open', () => resolve());
    deviceWs.once('error', reject);
  });

  const channelOnEvt = await adminFeed.next();
  assert.equal(channelOnEvt.type, 'device.channel');
  if (channelOnEvt.type === 'device.channel') {
    assert.equal(channelOnEvt.childId, 'child-ws-1');
    assert.equal(channelOnEvt.wsConnected, true);
  }

  // Wait > offlineAfterSeconds (1s) and confirm device remains online via 24/7 socket
  await new Promise((r) => setTimeout(r, 1150));
  const status = await fetch(`${base}/api/children/child-ws-1/status`).then((r) => r.json());
  assert.equal(status.wsConnected, true);
  assert.equal(status.isOnline, true);

  // Queue a remote command from admin panel -> pushed immediately over deviceWs
  const queued = await fetch(`${base}/api/children/child-ws-1/commands`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ action: 'request_screen_mirror' }),
  }).then((r) => r.json());
  assert.equal(queued.command.action, 'request_screen_mirror');

  const pushedToDevice = await deviceFeed.next();
  assert.equal(pushedToDevice.type, 'command.queued');
  if (pushedToDevice.type === 'command.queued') {
    assert.equal(pushedToDevice.command.id, queued.command.id);
    assert.equal(pushedToDevice.command.action, 'request_screen_mirror');
  }
  const adminQueuedEvt = await adminFeed.next();
  assert.equal(adminQueuedEvt.type, 'command.queued');

  // Send rich heartbeat with app usage, visited domains, and network telemetry
  const richHb = await fetch(`${base}/api/device/heartbeat`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${deviceToken}` },
    body: JSON.stringify({
      batteryLevel: 84,
      isCharging: false,
      screenTimeMinutes: 95,
      foregroundPackage: 'com.google.android.youtube',
      foregroundAppName: 'YouTube',
      perAppUsage: [
        { packageName: 'com.google.android.youtube', appName: 'YouTube', minutes: 55 },
        { packageName: 'com.roblox.client', appName: 'Roblox', minutes: 40 },
      ],
      visitedDomains: [
        { domain: 'youtube.com', visits: 14, blocked: false },
        { domain: 'roblox.com', visits: 7, blocked: false },
        { domain: 'casino.test', visits: 2, blocked: true },
      ],
      networkInfo: {
        connectionType: 'wifi',
        effectiveType: 'Wi-Fi 6',
        carrierOrSsid: 'HomeFiber-5G',
        downlinkMbps: 142.5,
        rttMs: 18,
        signalStrengthDbm: -54,
        localIp: '192.168.1.42',
        dnsServer: '10.120.0.53',
        vpnActive: true,
        rxBytesToday: 268435456,
        txBytesToday: 33554432,
      },
    }),
  }).then((r) => r.json());
  assert.equal(richHb.ok, true);

  const hbEvt = await adminFeed.next();
  assert.equal(hbEvt.type, 'device.heartbeat');
  if (hbEvt.type === 'device.heartbeat') {
    assert.equal(hbEvt.foregroundAppName, 'YouTube');
    assert.equal(hbEvt.perAppUsage?.length, 2);
    assert.equal(hbEvt.visitedDomains?.length, 3);
    assert.equal(hbEvt.networkInfo?.carrierOrSsid, 'HomeFiber-5G');
    assert.equal(hbEvt.networkInfo?.vpnActive, true);
  }

  // Subsequent partial heartbeat omits arrays/networkInfo -> preserved rather than wiped
  const partialHb = await fetch(`${base}/api/device/heartbeat`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${deviceToken}` },
    body: JSON.stringify({
      batteryLevel: 83,
      isCharging: false,
      screenTimeMinutes: 96,
      foregroundPackage: 'com.roblox.client',
    }),
  }).then((r) => r.json());
  assert.equal(partialHb.ok, true);
  await adminFeed.next();

  const afterStatus = await fetch(`${base}/api/children/child-ws-1/status`).then((r) => r.json());
  assert.equal(afterStatus.batteryLevel, 83);
  assert.equal(afterStatus.perAppUsage.length, 2);
  assert.equal(afterStatus.visitedDomains.length, 3);
  assert.equal(afterStatus.networkInfo.carrierOrSsid, 'HomeFiber-5G');

  deviceWs.close();
  const channelOffEvt = await adminFeed.next();
  assert.equal(channelOffEvt.type, 'device.channel');
  if (channelOffEvt.type === 'device.channel') {
    assert.equal(channelOffEvt.wsConnected, false);
  }

  adminWs.close();
});

test('CSV export helpers format RFC 4180 rows and neutralize formula injection', () => {
  assert.equal(escapeCsvCell('=SUM(A1:A2)'), `"'=SUM(A1:A2)"`);
  assert.equal(escapeCsvCell('+1234'), `"'+1234"`);
  assert.equal(escapeCsvCell('Hello "World", ok'), `"Hello ""World"", ok"`);

  const rawCsv = toCsvString(['Col1', 'Col2'], [['=cmd', 'normal']]);
  assert.ok(rawCsv.startsWith('\uFEFF'));
  assert.ok(rawCsv.includes('\r\n'));
  assert.ok(rawCsv.includes(`"'=cmd","normal"`));

  const syncCsv = buildSyncHistoryCsv(
    { name: 'Amina Rahman', deviceModel: 'Pixel 8' },
    [
      {
        id: 'sync-1',
        childId: 'child-1',
        timestamp: '2026-12-12 10:00:00',
        status: 'Success',
        policyCategory: 'Web Filter',
        policyChange: 'Blocked casino.test',
        fcmMessageId: 'srv-123',
        deliveryLatencyMs: 42,
      },
    ]
  );
  assert.match(syncCsv.filename, /^familyguard-amina-rahman-sync-history-\d{4}-\d{2}-\d{2}\.csv$/);
  assert.equal(syncCsv.rows.length, 1);

  const combined = buildDeviceActivityAndSyncCsv({
    child: {
      id: 'child-1',
      name: 'Nabil',
      age: 11,
      grade: '6th Grade',
      avatar: '',
      deviceName: 'Redmi Note',
      deviceModel: 'Redmi Note 13',
      osVersion: 'Android 14',
      batteryLevel: 84,
      isCharging: false,
      isOnline: true,
      wsConnected: true,
      lastSeen: 'Online now',
      screenTimeTodayMinutes: 95,
      dailyLimitMinutes: 180,
      isInternetPaused: false,
      isBedtimeActive: false,
      pairingCode: '123456',
      currentStatus: 'in_safe_zone',
      foregroundAppName: 'YouTube',
      networkInfo: { connectionType: 'wifi', carrierOrSsid: 'HomeFiber-5G', transportActive: true },
      location: { lat: 23.81, lng: 90.41, address: 'Dhaka', updatedTime: 'Now', accuracyMeters: 10 },
    },
    syncEvents: [
      {
        id: 's1',
        childId: 'child-1',
        timestamp: 'Now',
        status: 'Success',
        policyCategory: 'Network',
        policyChange: 'Resumed internet',
        fcmMessageId: 'srv-1',
        deliveryLatencyMs: 18,
      },
    ],
    alerts: [
      {
        id: 'a1',
        childId: 'child-1',
        type: 'block_site',
        title: 'Blocked Site',
        details: 'casino.test',
        timestamp: 'Now',
        severity: 'warning',
      },
    ],
  });
  assert.equal(combined.rows.length, 3);
  assert.equal(combined.rows[0][0], 'Device Snapshot');
  assert.equal(combined.rows[1][0], 'Policy Sync');
  assert.equal(combined.rows[2][0], 'Safety Alert');
});
