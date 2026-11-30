import { emptyState, emptyTelemetry, type DbState, type StoredChild } from '../types';
import type { Store } from '../state/store';

export function memoryStore(initial: DbState = emptyState()): Store<DbState> {
  let state = initial;
  return {
    async load() {
      return state;
    },
    read: () => state,
    mutate(fn) {
      fn(state);
      return state;
    },
    async flush() {},
  };
}

export function makeChild(childId = 'child-1', overrides: Partial<StoredChild> = {}): StoredChild {
  const createdAt = new Date(0).toISOString();
  return {
    childId,
    name: 'Test Child',
    createdAt,
    deviceName: null,
    deviceModel: null,
    osVersion: null,
    timezone: 'UTC',
    dailyLimitMinutes: 180,
    pairing: null,
    tokenId: null,
    deviceUid: null,
    pairedAt: null,
    lastSeenAt: null,
    policy: {
      version: 1,
      updatedAt: createdAt,
      timezone: 'UTC',
      dailyAllowanceMinutes: 180,
      internetPaused: false,
      bedtimeActive: false,
      schedule: null,
      appLimits: [],
      webFilters: null,
    },
    telemetry: emptyTelemetry(),
    ...overrides,
  };
}

export function addChild(store: Store<DbState>, child: StoredChild): StoredChild {
  store.mutate((state) => {
    state.children[child.childId] = child;
  });
  return child;
}
