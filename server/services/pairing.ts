import { randomInt } from 'node:crypto';
import type { Store } from '../state/store';
import type { DbState, StoredChild, StoredPairing } from '../types';
import { alreadyPaired, codeExpired, unknownCode } from '../lib/errors';

const CODE_SPACE = 1_000_000;

export function generatePairingCode(): string {
  return String(randomInt(0, CODE_SPACE)).padStart(6, '0');
}

export function issuePairingCode({
  store,
  child,
  ttlMinutes,
  now = Date.now,
}: {
  store: Store<DbState>;
  child: StoredChild;
  ttlMinutes: number;
  now?: () => number;
}): StoredPairing {
  const existingCodes = new Set(
    Object.values(store.read().children)
      .filter((c) => c.childId !== child.childId && c.pairing?.code)
      .map((c) => c.pairing!.code)
  );
  let code = generatePairingCode();
  for (let attempt = 0; attempt < 10 && existingCodes.has(code); attempt += 1) {
    code = generatePairingCode();
  }
  const pairing: StoredPairing = {
    code,
    expiresAt: new Date(now() + ttlMinutes * 60_000).toISOString(),
  };
  store.mutate(() => {
    child.pairing = pairing;
  });
  return pairing;
}

export function findChildByPairingCode(
  store: Store<DbState>,
  rawCode: string
): StoredChild | null {
  const code = rawCode.replace(/[\s-]+/g, '').trim();
  if (!/^\d{6}$/.test(code)) return null;
  for (const child of Object.values(store.read().children)) {
    if (child.pairing?.code === code) return child;
  }
  return null;
}

export function assertPairingUsable(child: StoredChild, now: number = Date.now()): void {
  if (child.tokenId) throw alreadyPaired();
  if (!child.pairing) throw unknownCode();
  if (Date.parse(child.pairing.expiresAt) <= now) throw codeExpired();
}
