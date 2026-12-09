import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import type { ChildProfile, SafeZone } from '../types';

const ID_PATTERN = /^[a-zA-Z0-9_-]+$/;

// Per-document write queue to prevent concurrent getDoc + setDoc races
// (e.g. creating a child profile and immediately updating it with a server pairing code).
const docWriteQueues = new Map<string, Promise<unknown>>();
const ensuredParentUids = new Set<string>();
const pendingParentEnsures = new Map<string, Promise<void>>();

function enqueueDocOp<T>(key: string, op: () => Promise<T>): Promise<T> {
  const previous = docWriteQueues.get(key) ?? Promise.resolve();
  const next = previous.then(op, op);
  const tracked = next.then(
    () => undefined,
    () => undefined
  );
  docWriteQueues.set(key, tracked);
  void tracked.finally(() => {
    if (docWriteQueues.get(key) === tracked) {
      docWriteQueues.delete(key);
    }
  });
  return next;
}

function sanitizeId(raw: string, maxLen: number): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, maxLen);
  return cleaned.length > 0 && ID_PATTERN.test(cleaned) ? cleaned : `id_${Date.now()}`;
}

function clampString(value: string | undefined | null, fallback: string, maxLen: number): string {
  const trimmed = (value ?? '').trim();
  const base = trimmed.length > 0 ? trimmed : fallback;
  return base.slice(0, maxLen);
}

function clampNumber(value: number, min: number, max: number, fallback: number): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, value));
}

function safeAvatarForFirestore(avatar: string | undefined | null): string {
  const value = (avatar ?? '').trim();
  // Do not store truncated inline SVG/base64 data URIs that exceed the 512-char rule limit
  if (value.length > 512) return '';
  return value;
}

function fallbackAvatarUrl(name: string): string {
  return `https://api.dicebear.com/9.x/initials/svg?seed=${encodeURIComponent(name || 'Child')}&backgroundColor=0f766e`;
}

async function ensureParentRootReady(uid: string): Promise<void> {
  const safeUid = sanitizeId(uid, 128);
  if (ensuredParentUids.has(safeUid)) return;
  const inflight = pendingParentEnsures.get(safeUid);
  if (inflight) {
    await inflight;
    return;
  }
  const currentUser = auth.currentUser;
  if (!currentUser || currentUser.uid !== safeUid) return;
  await ensureParentAccountDocs({
    uid: safeUid,
    displayName: currentUser.displayName || currentUser.email?.split('@')[0] || 'Parent',
    email: currentUser.email || `${safeUid}@familyguard.local`,
    authProvider: 'google',
  });
}

export async function ensureParentAccountDocs(params: {
  uid: string;
  displayName: string;
  email: string;
  authProvider: 'google' | 'password';
}): Promise<void> {
  const uid = sanitizeId(params.uid, 128);
  const existingPromise = pendingParentEnsures.get(uid);
  if (existingPromise) {
    return existingPromise;
  }

  const run = enqueueDocOp(`parent:${uid}`, async () => {
    const userPath = `users/${uid}`;
    const privatePath = `users/${uid}/private/profile`;

    const displayName = clampString(params.displayName, 'Parent', 80);
    const email = clampString(params.email, 'parent@familyguard.local', 254);

    try {
      const userRef = doc(db, 'users', uid);
      const snap = await getDoc(userRef);
      if (!snap.exists()) {
        await setDoc(userRef, {
          uid,
          displayName,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        await updateDoc(userRef, {
          displayName,
          updatedAt: serverTimestamp(),
        });
      }
      ensuredParentUids.add(uid);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, userPath);
    }

    try {
      const privateRef = doc(db, 'users', uid, 'private', 'profile');
      const privSnap = await getDoc(privateRef);
      if (!privSnap.exists()) {
        await setDoc(privateRef, {
          uid,
          email,
          authProvider: params.authProvider,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        await updateDoc(privateRef, {
          email,
          authProvider: params.authProvider,
          updatedAt: serverTimestamp(),
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, privatePath);
    }
  });

  pendingParentEnsures.set(uid, run);
  try {
    await run;
  } finally {
    if (pendingParentEnsures.get(uid) === run) {
      pendingParentEnsures.delete(uid);
    }
  }
}

export async function loadParentChildrenFromFirestore(uid: string): Promise<ChildProfile[]> {
  const safeUid = sanitizeId(uid, 128);
  const path = `users/${safeUid}/children`;
  await ensureParentRootReady(safeUid);
  try {
    const q = query(
      collection(db, 'users', safeUid, 'children'),
      where('ownerId', '==', safeUid),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((docSnap) => {
      const d = docSnap.data();
      const childName = String(d.name || 'Child');
      const storedAvatar = typeof d.avatar === 'string' && d.avatar.trim() ? d.avatar : '';
      return {
        id: String(d.id || docSnap.id),
        name: childName,
        age: Number(d.age) || 10,
        grade: String(d.grade || 'Student'),
        avatar: storedAvatar || fallbackAvatarUrl(childName),
        deviceName: String(d.deviceName || 'Child Device'),
        deviceModel: String(d.deviceModel || 'Android Device'),
        osVersion: String(d.osVersion || 'Android'),
        batteryLevel: 0,
        isCharging: false,
        isOnline: false,
        lastSeen: d.isPaired ? 'Connecting...' : 'Not paired yet',
        screenTimeTodayMinutes: 0,
        dailyLimitMinutes: Number(d.dailyLimitMinutes) || 180,
        isInternetPaused: Boolean(d.isInternetPaused),
        isBedtimeActive: Boolean(d.isBedtimeActive),
        currentStatus: 'offline',
        location: {
          lat: 0,
          lng: 0,
          address: 'Awaiting GPS telemetry',
          updatedTime: 'Not reported yet',
          accuracyMeters: 0,
        },
        pairingCode: typeof d.pairingCode === 'string' ? d.pairingCode : '',
        pairingCodeExpiresAt:
          typeof d.pairingCodeExpiresAt === 'string' && d.pairingCodeExpiresAt
            ? d.pairingCodeExpiresAt
            : undefined,
        pairingStatus: d.isPaired ? 'registered' : d.pairingCode ? 'registered' : 'pending',
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveChildToFirestore(
  uid: string,
  child: ChildProfile,
  isPaired: boolean
): Promise<void> {
  const safeUid = sanitizeId(uid, 128);
  const safeChildId = sanitizeId(child.id, 64);
  const path = `users/${safeUid}/children/${safeChildId}`;

  return enqueueDocOp(path, async () => {
    await ensureParentRootReady(safeUid);
    const ref = doc(db, 'users', safeUid, 'children', safeChildId);

    const mutableFields = {
      name: clampString(child.name, 'Child', 60),
      age: clampNumber(Math.round(child.age), 1, 25, 10),
      grade: clampString(child.grade, 'Student', 40),
      avatar: safeAvatarForFirestore(child.avatar),
      deviceName: clampString(child.deviceName, 'Child Device', 80),
      deviceModel: clampString(child.deviceModel, 'Android Device', 80),
      osVersion: clampString(child.osVersion, 'Android', 80),
      dailyLimitMinutes: clampNumber(Math.round(child.dailyLimitMinutes), 0, 1440, 180),
      isInternetPaused: Boolean(child.isInternetPaused),
      isBedtimeActive: Boolean(child.isBedtimeActive),
      isPaired: Boolean(isPaired),
      pairingCode: (child.pairingCode ?? '').slice(0, 16),
      pairingCodeExpiresAt: (child.pairingCodeExpiresAt ?? '').slice(0, 64),
      updatedAt: serverTimestamp(),
    };

    try {
      await runTransaction(db, async (tx) => {
        const existing = await tx.get(ref);
        if (!existing.exists()) {
          tx.set(ref, {
            id: safeChildId,
            ownerId: safeUid,
            ...mutableFields,
            createdAt: serverTimestamp(),
          });
        } else {
          tx.update(ref, mutableFields);
        }
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  });
}

export async function deleteChildFromFirestore(uid: string, childId: string): Promise<void> {
  const safeUid = sanitizeId(uid, 128);
  const safeChildId = sanitizeId(childId, 64);
  const path = `users/${safeUid}/children/${safeChildId}`;
  return enqueueDocOp(path, async () => {
    await ensureParentRootReady(safeUid);
    try {
      await deleteDoc(doc(db, 'users', safeUid, 'children', safeChildId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  });
}

export async function loadSafeZonesFromFirestore(uid: string): Promise<SafeZone[]> {
  const safeUid = sanitizeId(uid, 128);
  const path = `users/${safeUid}/safeZones`;
  await ensureParentRootReady(safeUid);
  try {
    const q = query(
      collection(db, 'users', safeUid, 'safeZones'),
      where('ownerId', '==', safeUid),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((docSnap) => {
      const d = docSnap.data();
      return {
        id: String(d.id || docSnap.id),
        name: String(d.name || 'Safe Zone'),
        address: String(d.address || ''),
        lat: Number(d.lat) || 0,
        lng: Number(d.lng) || 0,
        radiusMeters: Number(d.radiusMeters) || 200,
        color: String(d.color || '#10B981'),
        alertOnEntry: Boolean(d.alertOnEntry),
        alertOnExit: Boolean(d.alertOnExit),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveSafeZoneToFirestore(uid: string, zone: SafeZone): Promise<void> {
  const safeUid = sanitizeId(uid, 128);
  const safeZoneId = sanitizeId(zone.id, 64);
  const path = `users/${safeUid}/safeZones/${safeZoneId}`;

  return enqueueDocOp(path, async () => {
    await ensureParentRootReady(safeUid);
    const ref = doc(db, 'users', safeUid, 'safeZones', safeZoneId);

    const payload = {
      name: clampString(zone.name, 'Safe Zone', 80),
      address: (zone.address ?? '').slice(0, 200),
      lat: clampNumber(zone.lat, -90, 90, 0),
      lng: clampNumber(zone.lng, -180, 180, 0),
      radiusMeters: clampNumber(zone.radiusMeters, 10, 50000, 200),
      color: clampString(zone.color, '#10B981', 24),
      alertOnEntry: Boolean(zone.alertOnEntry),
      alertOnExit: Boolean(zone.alertOnExit),
      updatedAt: serverTimestamp(),
    };

    try {
      await runTransaction(db, async (tx) => {
        const existing = await tx.get(ref);
        if (!existing.exists()) {
          tx.set(ref, {
            id: safeZoneId,
            ownerId: safeUid,
            ...payload,
            createdAt: serverTimestamp(),
          });
        } else {
          tx.update(ref, payload);
        }
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  });
}

export async function deleteSafeZoneFromFirestore(uid: string, zoneId: string): Promise<void> {
  const safeUid = sanitizeId(uid, 128);
  const safeZoneId = sanitizeId(zoneId, 64);
  const path = `users/${safeUid}/safeZones/${safeZoneId}`;
  return enqueueDocOp(path, async () => {
    await ensureParentRootReady(safeUid);
    try {
      await deleteDoc(doc(db, 'users', safeUid, 'safeZones', safeZoneId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  });
}
