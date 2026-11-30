import test from 'node:test';
import assert from 'node:assert/strict';
import { addChild, makeChild, memoryStore } from './helpers';
import { createPresence } from '../services/presence';

test('presence flips offline once and only once', () => {
  const clock = { value: 1_700_000_000_000 };
  const store = memoryStore();
  const child = addChild(store, makeChild());

  clock.value += 1_000;
  child.lastSeenAt = new Date(clock.value).toISOString();

  const presence = createPresence({ store, offlineAfterSeconds: 120, now: () => clock.value });
  presence.markSeen(child.childId);
  assert.equal(presence.isOnline(child), true);

  clock.value += 121_000;
  assert.equal(presence.isOnline(child), false);
  assert.deepEqual(presence.sweep(), [child.childId]);
  assert.deepEqual(presence.sweep(), []);
});

test('children that were never seen are offline without emitting', () => {
  const store = memoryStore();
  addChild(store, makeChild());
  const presence = createPresence({ store, offlineAfterSeconds: 60, now: () => 1_700_000_000_000 });

  assert.deepEqual(presence.sweep(), []);
});
