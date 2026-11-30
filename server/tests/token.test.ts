import test from 'node:test';
import assert from 'node:assert/strict';
import { createTokenService } from '../auth/token';

const secret = 'unit-test-secret';

function serviceAt(clock: { value: number }, ttlSeconds = 60) {
  return createTokenService({ secret, ttlSeconds, now: () => clock.value });
}

test('signed tokens verify and carry the right claims', () => {
  const clock = { value: 1_700_000_000_000 };
  const tokens = serviceAt(clock);
  const { token, payload } = tokens.sign({ childId: 'child-1', deviceUid: 'device-abc' });

  const result = tokens.verify(token);
  assert.equal(result.ok, true);
  if (result.ok) {
    assert.equal(result.payload.sub, 'child-1');
    assert.equal(result.payload.did, 'device-abc');
    assert.equal(result.payload.jti, payload.jti);
    assert.equal(result.payload.exp, Math.floor(clock.value / 1000) + 60);
  }
});

test('tampered payloads fail signature checks', () => {
  const clock = { value: 1_700_000_000_000 };
  const tokens = serviceAt(clock);
  const { token } = tokens.sign({ childId: 'child-1', deviceUid: 'device-abc' });
  const [payloadPart, signaturePart] = token.split('.');

  const forged = Buffer.from(
    JSON.stringify({ v: 1, sub: 'child-999', did: 'x', jti: 'y', iat: 0, exp: 9_999_999_999 })
  )
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');

  const result = tokens.verify(`${forged}.${signaturePart}`);
  assert.deepEqual(result, { ok: false, reason: 'bad_signature' });
  assert.equal(tokens.verify(`${payloadPart}.${signaturePart}tamper`).ok, false);
});

test('expired tokens are reported as expired', () => {
  const clock = { value: 1_700_000_000_000 };
  const tokens = serviceAt(clock, 30);
  const { token } = tokens.sign({ childId: 'child-1', deviceUid: 'device-abc' });

  clock.value += 31_000;
  assert.deepEqual(tokens.verify(token), { ok: false, reason: 'expired' });
});

test('tokens signed with a different secret are rejected', () => {
  const clock = { value: 1_700_000_000_000 };
  const signer = serviceAt(clock);
  const { token } = signer.sign({ childId: 'child-1', deviceUid: 'device-abc' });

  const other = createTokenService({ secret: 'another-secret', ttlSeconds: 60, now: () => clock.value });
  assert.deepEqual(other.verify(token), { ok: false, reason: 'bad_signature' });
});

test('malformed tokens do not throw', () => {
  const clock = { value: 1_700_000_000_000 };
  const tokens = serviceAt(clock);

  assert.deepEqual(tokens.verify('not-a-token'), { ok: false, reason: 'malformed' });
  assert.deepEqual(tokens.verify('a.b.c'), { ok: false, reason: 'malformed' });
  assert.deepEqual(tokens.verify(''), { ok: false, reason: 'malformed' });
});
