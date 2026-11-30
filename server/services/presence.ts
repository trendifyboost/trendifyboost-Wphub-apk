import type { Store } from '../state/store';
import type { DbState, StoredChild } from '../types';

export interface Presence {
  isOnline(child: StoredChild): boolean;
  markSeen(childId: string): void;
  /** Returns child ids that just crossed from online to offline. */
  sweep(): string[];
}

export function createPresence({
  store,
  offlineAfterSeconds,
  now = Date.now,
}: {
  store: Store<DbState>;
  offlineAfterSeconds: number;
  now?: () => number;
}): Presence {
  const online = new Map<string, boolean>();

  function isOnline(child: StoredChild): boolean {
    if (!child.lastSeenAt) return false;
    return now() - Date.parse(child.lastSeenAt) <= offlineAfterSeconds * 1000;
  }

  return {
    isOnline,
    markSeen(childId: string): void {
      online.set(childId, true);
    },
    sweep(): string[] {
      const offline: string[] = [];
      for (const child of Object.values(store.read().children)) {
        const current = isOnline(child);
        const previous = online.get(child.childId) ?? false;
        if (previous && !current) offline.push(child.childId);
        online.set(child.childId, current);
      }
      return offline;
    },
  };
}
