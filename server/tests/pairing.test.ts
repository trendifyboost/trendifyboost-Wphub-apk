import test from 'node:test';
import assert from 'node:assert/strict';
import { addChild, makeChild, memoryStore } from './helpers';
import {
  assertPairingUsable,
  findChildByPairingCode,
  generatePairingCode,
  issuePairingCode,
} from '../services/pairing';

const codeError = (code: string) => (error: unknown) =>
  typeof error === 'object' && error !== null && (error as { code?: string }).code === code;

test('generated codes are always six digits', () => {
  for (let index = 0; index < 500; index += 1) {
    assert.match(generatePairingCode(), /^\d{6}$/);
  }
});

test('issued code is discoverable and usable', () => {
  const store = memoryStore();
  const child = addChild(store, makeChild());
  const pairing = issuePairingCode({ store, child, ttlMinutes: 10, now: () => 1_000_000 });

  assert.match(pairing.code, /^\d{6}$/);
  assert.equal(pairing.expiresAt, new Date(1_000_000 + 600_000).toISOString());
  assert.equal(findChildByPairingCode(store, ` ${pairing.code} `)?.childId, child.childId);
  assert.doesNotThrow(() => assertPairingUsable(child, 1_000_000));
});

test('expired codes are rejected', () => {
  const store = memoryStore();
  const child = addChild(store, makeChild());
  issuePairingCode({ store, child, ttlMinutes: 10, now: () => 1_000_000 });

  assert.throws(() => assertPairingUsable(child, 1_600_000), codeError('code_expired'));
});

test('consumed codes are rejected as unknown', () => {
  const store = memoryStore();
  const child = addChild(store, makeChild());
  const pairing = issuePairingCode({ store, child, ttlMinutes: 10, now: () => 1_000_000 });
  child.pairing = null;

  assert.equal(findChildByPairingCode(store, pairing.code), null);
  assert.throws(() => assertPairingUsable(child, 1_000_000), codeError('unknown_code'));
});

test('regenerating invalidates the previous code', () => {
  const store = memoryStore();
  const child = addChild(store, makeChild());
  const first = issuePairingCode({ store, child, ttlMinutes: 10, now: () => 1_000_000 });
  const second = issuePairingCode({ store, child, ttlMinutes: 10, now: () => 1_000_000 });

  assert.notEqual(first.code, second.code);
  assert.equal(findChildByPairingCode(store, first.code), null);
  assert.equal(findChildByPairingCode(store, second.code)?.childId, child.childId);
});

test('paired children cannot be re-paired', () => {
  const store = memoryStore();
  const child = addChild(store, makeChild('child-2', { tokenId: 'jti-1' }));

  assert.throws(() => assertPairingUsable(child, 1_000_000), codeError('already_paired'));
});
