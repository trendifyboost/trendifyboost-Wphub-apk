import test from 'node:test';
import assert from 'node:assert/strict';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../app';

test('Parent username/password auth, ownerId child scoping, and device SOS endpoint', async (t) => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'familyguard-auth-'));
  const handle = await createApp({
    config: {
      stateFile: path.join(dir, 'state.json'),
      tokenSecret: 'test-auth-secret',
      pairRateLimitPerMin: 100,
    },
  });
  const { port } = await handle.start(0);
  const baseUrl = `http://127.0.0.1:${port}`;

  t.after(async () => {
    await handle.stop();
    await fs.rm(dir, { recursive: true, force: true });
  });

  const apiCall = async (method: string, route: string, body?: unknown, token?: string) => {
    const res = await fetch(`${baseUrl}${route}`, {
      method,
      headers: {
        ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    return { status: res.status, body: (await res.json()) as Record<string, any> };
  };

  // 1. Register parent account
  const reg = await apiCall('POST', '/api/auth/register', {
    username: 'parent.demo@example.com',
    password: 'StrongPassword123!',
    displayName: 'Demo Parent',
  });
  assert.equal(reg.status, 201);
  assert.ok(reg.body.token);
  assert.equal(reg.body.parent.username, 'parent.demo@example.com');
  assert.equal(reg.body.parent.displayName, 'Demo Parent');
  const parentId = reg.body.parent.id as string;

  // 2. Duplicate username rejected
  const dup = await apiCall('POST', '/api/auth/register', {
    username: 'PARENT.DEMO@example.com',
    password: 'AnotherPassword123!',
  });
  assert.equal(dup.status, 409);
  assert.equal(dup.body.error.code, 'username_taken');

  // 3. Wrong password rejected
  const badLogin = await apiCall('POST', '/api/auth/login', {
    username: 'parent.demo@example.com',
    password: 'WrongPassword123!',
  });
  assert.equal(badLogin.status, 401);
  assert.equal(badLogin.body.error.code, 'invalid_credentials');

  // 4. Valid login works & /api/auth/me returns parent
  const login = await apiCall('POST', '/api/auth/login', {
    username: 'parent.demo@example.com',
    password: 'StrongPassword123!',
  });
  assert.equal(login.status, 200);
  const parentToken = login.body.token as string;
  assert.ok(parentToken);

  const me = await apiCall('GET', '/api/auth/me', undefined, parentToken);
  assert.equal(me.status, 200);
  assert.equal(me.body.parent.id, parentId);

  // 5. Register children under two different parents and verify ownerId filter
  const c1 = await apiCall('POST', '/api/children', {
    childId: 'child-owned-1',
    ownerId: parentId,
    name: 'Mia',
    deviceName: 'Mia Phone',
  });
  assert.equal(c1.status, 201);
  assert.equal(c1.body.pairingCode.length, 6);

  const c2 = await apiCall('POST', '/api/children', {
    childId: 'child-other-2',
    ownerId: 'other-parent-uid',
    name: 'Leo',
  });
  assert.equal(c2.status, 201);

  const filtered = await apiCall('GET', `/api/children?ownerId=${encodeURIComponent(parentId)}`);
  assert.equal(filtered.status, 200);
  assert.equal(filtered.body.children.length, 1);
  assert.equal(filtered.body.children[0].childId, 'child-owned-1');
  assert.equal(filtered.body.children[0].pairingCode, c1.body.pairingCode);

  // 6. Pair child device permanently & send SOS alert
  const pair = await apiCall('POST', '/api/device/pair', {
    pairingCode: c1.body.pairingCode,
    deviceUid: 'device-mia-permanent',
    deviceName: 'Mia Pixel',
  });
  assert.equal(pair.status, 200);
  assert.ok(pair.body.deviceToken);

  const sos = await apiCall(
    'POST',
    '/api/device/sos',
    {
      message: 'Need pickup at school',
      location: { lat: 37.7749, lng: -122.4194, accuracyMeters: 12, address: 'School Gate' },
    },
    pair.body.deviceToken
  );
  assert.equal(sos.status, 200);
  assert.equal(sos.body.ok, true);
  assert.ok(sos.body.triggeredAt);

  // 7. Logout revokes parent token
  const logout = await apiCall('POST', '/api/auth/logout', {}, parentToken);
  assert.equal(logout.status, 200);
  const meAfterLogout = await apiCall('GET', '/api/auth/me', undefined, parentToken);
  assert.equal(meAfterLogout.status, 401);
});
