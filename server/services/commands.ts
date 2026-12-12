import crypto from 'node:crypto';
import type {
  RemoteCommandAction,
  RemoteCommandDto,
  RemoteCommandPayload,
} from '../../shared/api';
import type { Store } from '../state/store';
import type { DbState, StoredChild } from '../types';
import { ApiError, badRequest } from '../lib/errors';
import { asObject, optionalNumber, optionalString, requireString } from '../lib/validate';

const MAX_COMMANDS_PER_CHILD = 50;

export const ALLOWED_REMOTE_ACTIONS: ReadonlySet<RemoteCommandAction> = new Set([
  'lock_screen',
  'unlock_screen',
  'pause_internet',
  'resume_internet',
  'ring_alarm',
  'ping_location',
  'send_message',
  'grant_bonus_time',
  'force_sync',
  'request_screen_mirror',
  'stop_screen_mirror',
]);

export function parseRemoteCommandInput(body: unknown): {
  action: RemoteCommandAction;
  payload: RemoteCommandPayload;
} {
  const obj = asObject(body);
  const rawAction = requireString(obj, 'action', { max: 40 }) as RemoteCommandAction;
  if (!ALLOWED_REMOTE_ACTIONS.has(rawAction)) {
    throw badRequest(`Unsupported remote action "${rawAction}"`);
  }

  const rawPayload = obj.payload === undefined || obj.payload === null ? {} : asObject(obj.payload);
  const payload: RemoteCommandPayload = {};

  if (rawAction === 'send_message') {
    payload.message = requireString(rawPayload, 'message', { max: 200 });
  } else if (rawAction === 'ring_alarm') {
    payload.durationSeconds = Math.round(
      optionalNumber(rawPayload, 'durationSeconds', { min: 5, max: 60 }) ?? 15
    );
  } else if (rawAction === 'grant_bonus_time') {
    payload.bonusMinutes = Math.round(
      optionalNumber(rawPayload, 'bonusMinutes', { min: 5, max: 120 }) ?? 15
    );
  } else {
    const optionalMsg = optionalString(rawPayload, 'message', { max: 200 });
    if (optionalMsg) payload.message = optionalMsg;
  }

  return { action: rawAction, payload };
}

export function listCommands(child: StoredChild): RemoteCommandDto[] {
  return [...(child.commands ?? [])];
}

export function countPendingCommands(child: StoredChild): number {
  return (child.commands ?? []).filter((c) => c.status === 'queued' || c.status === 'delivered').length;
}

export function enqueueCommand({
  store,
  child,
  action,
  payload,
  now,
}: {
  store: Store<DbState>;
  child: StoredChild;
  action: RemoteCommandAction;
  payload: RemoteCommandPayload;
  now: () => number;
}): RemoteCommandDto {
  const command: RemoteCommandDto = {
    id: `cmd_${crypto.randomBytes(6).toString('hex')}`,
    childId: child.childId,
    action,
    payload,
    status: 'queued',
    createdAt: new Date(now()).toISOString(),
    deliveredAt: null,
    acknowledgedAt: null,
    resultMessage: null,
  };

  store.mutate(() => {
    const current = child.commands ?? [];
    child.commands = [command, ...current].slice(0, MAX_COMMANDS_PER_CHILD);
  });

  return command;
}

export function pullPendingCommands({
  store,
  child,
  now,
}: {
  store: Store<DbState>;
  child: StoredChild;
  now: () => number;
}): { pending: RemoteCommandDto[]; newlyDelivered: RemoteCommandDto[] } {
  const timestamp = new Date(now()).toISOString();
  const newlyDelivered: RemoteCommandDto[] = [];

  store.mutate(() => {
    const list = child.commands ?? [];
    for (const cmd of list) {
      if (cmd.status === 'queued') {
        cmd.status = 'delivered';
        cmd.deliveredAt = timestamp;
        newlyDelivered.push({ ...cmd });
      }
    }
  });

  const pending = (child.commands ?? [])
    .filter((c) => c.status === 'delivered' || c.status === 'queued')
    .reverse();

  return { pending, newlyDelivered };
}

export function acknowledgeCommand({
  store,
  child,
  commandId,
  status,
  resultMessage,
  now,
}: {
  store: Store<DbState>;
  child: StoredChild;
  commandId: string;
  status: 'executed' | 'failed';
  resultMessage: string | null;
  now: () => number;
}): RemoteCommandDto {
  const existing = (child.commands ?? []).find((c) => c.id === commandId);
  if (!existing) {
    throw new ApiError(404, 'not_found', `Command "${commandId}" not found for this device`);
  }

  const timestamp = new Date(now()).toISOString();
  store.mutate(() => {
    existing.status = status;
    existing.deliveredAt = existing.deliveredAt ?? timestamp;
    existing.acknowledgedAt = timestamp;
    existing.resultMessage = resultMessage;
  });

  return { ...existing };
}

export function cancelCommand({
  store,
  child,
  commandId,
  now,
}: {
  store: Store<DbState>;
  child: StoredChild;
  commandId: string;
  now: () => number;
}): RemoteCommandDto {
  const existing = (child.commands ?? []).find((c) => c.id === commandId);
  if (!existing) {
    throw new ApiError(404, 'not_found', `Command "${commandId}" not found`);
  }
  if (existing.status !== 'queued' && existing.status !== 'delivered') {
    throw badRequest(`Cannot cancel command in "${existing.status}" state`);
  }

  const timestamp = new Date(now()).toISOString();
  store.mutate(() => {
    existing.status = 'cancelled';
    existing.acknowledgedAt = timestamp;
    existing.resultMessage = 'Cancelled by parent';
  });

  return { ...existing };
}
