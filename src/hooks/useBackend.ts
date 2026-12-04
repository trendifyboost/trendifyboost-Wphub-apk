import { useEffect, useRef, useState } from 'react';
import type { RemoteCommandDto, ServerChildView, WsEvent } from '../../shared/api';
import { api } from '../lib/apiClient';

export type BackendStatus = 'connecting' | 'online' | 'offline';

export interface BackendState {
  status: BackendStatus;
  serverChildren: Record<string, ServerChildView>;
  serverCommands: Record<string, RemoteCommandDto[]>;
  lastEventAt: number | null;
  setChildCommands: (childId: string, commands: RemoteCommandDto[]) => void;
  upsertCommand: (command: RemoteCommandDto) => void;
}

function mergeCommandList(existing: RemoteCommandDto[], incoming: RemoteCommandDto): RemoteCommandDto[] {
  const index = existing.findIndex((c) => c.id === incoming.id);
  if (index === -1) {
    return [incoming, ...existing].slice(0, 50);
  }
  const next = [...existing];
  next[index] = incoming;
  return next;
}

export function useBackend(): BackendState {
  const [status, setStatus] = useState<BackendStatus>('connecting');
  const [serverChildren, setServerChildren] = useState<Record<string, ServerChildView>>({});
  const [serverCommands, setServerCommands] = useState<Record<string, RemoteCommandDto[]>>({});
  const [lastEventAt, setLastEventAt] = useState<number | null>(null);

  const socketRef = useRef<WebSocket | null>(null);
  const childrenRef = useRef<Record<string, ServerChildView>>({});

  const upsertCommand = (command: RemoteCommandDto): void => {
    setServerCommands((prev) => ({
      ...prev,
      [command.childId]: mergeCommandList(prev[command.childId] ?? [], command),
    }));
  };

  const setChildCommands = (childId: string, commands: RemoteCommandDto[]): void => {
    setServerCommands((prev) => ({
      ...prev,
      [childId]: commands,
    }));
  };

  useEffect(() => {
    let disposed = false;
    let retrySeconds = 1;
    let retryTimer: number | null = null;

    const setChildren = (next: Record<string, ServerChildView>): void => {
      childrenRef.current = next;
      setServerChildren(next);
    };
    const patch = (childId: string, partial: Partial<ServerChildView>): void => {
      const current = childrenRef.current[childId];
      if (!current) {
        // Child registered after connect — refetch so later events apply.
        void probe();
        return;
      }
      setChildren({ ...childrenRef.current, [childId]: { ...current, ...partial } });
    };

    const handleEvent = (event: WsEvent): void => {
      setLastEventAt(Date.now());
      switch (event.type) {
        case 'snapshot':
          setChildren(Object.fromEntries(event.children.map((child) => [child.childId, child])));
          break;
        case 'device.paired':
          patch(event.childId, {
            paired: true,
            pairedAt: event.pairedAt,
            deviceModel: event.deviceModel,
            osVersion: event.osVersion,
          });
          break;
        case 'device.heartbeat':
          patch(event.childId, {
            isOnline: true,
            lastSeenAt: event.receivedAt,
            batteryLevel: event.batteryLevel,
            isCharging: event.isCharging,
            screenTimeMinutes: event.screenTimeMinutes,
            foregroundPackage: event.foregroundPackage,
            location: event.location,
          });
          break;
        case 'device.offline':
          patch(event.childId, { isOnline: false, lastSeenAt: event.lastSeenAt });
          break;
        case 'device.unpaired':
          patch(event.childId, { paired: false, isOnline: false });
          break;
        case 'policy.updated':
          patch(event.childId, { policyVersion: event.policyVersion });
          break;
        case 'command.queued':
        case 'command.updated':
          upsertCommand(event.command);
          break;
        default:
          break;
      }
    };

    const scheduleReconnect = (): void => {
      if (disposed) return;
      const delay = Math.min(retrySeconds, 15) * 1000;
      retrySeconds = Math.min(retrySeconds * 2, 15);
      retryTimer = window.setTimeout(connect, delay);
    };

    function connect(): void {
      if (disposed) return;
      setStatus((prev) => (prev === 'online' ? prev : 'connecting'));
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const socket = new WebSocket(`${protocol}//${window.location.host}/ws`);
      socketRef.current = socket;

      socket.onopen = () => {
        retrySeconds = 1;
        setStatus('online');
      };
      socket.onmessage = (message) => {
        try {
          handleEvent(JSON.parse(message.data as string) as WsEvent);
        } catch {
          // ignore malformed frames
        }
      };
      socket.onclose = () => {
        if (socketRef.current === socket) socketRef.current = null;
        if (disposed) return;
        setStatus('offline');
        scheduleReconnect();
      };
      socket.onerror = () => socket.close();
    }

    const probe = async (): Promise<void> => {
      try {
        await api.health();
        if (disposed) return;
        const list = await api.listChildren();
        if (disposed) return;
        setChildren(Object.fromEntries(list.children.map((child) => [child.childId, child])));
      } catch {
        if (!disposed) setStatus('offline');
      }
    };

    const onVisibilityChange = (): void => {
      if (document.visibilityState !== 'visible') return;
      if (socketRef.current && socketRef.current.readyState === WebSocket.OPEN) return;
      if (retryTimer !== null) {
        window.clearTimeout(retryTimer);
        retryTimer = null;
      }
      connect();
    };

    void probe();
    connect();
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      disposed = true;
      document.removeEventListener('visibilitychange', onVisibilityChange);
      if (retryTimer !== null) window.clearTimeout(retryTimer);
      socketRef.current?.close();
      socketRef.current = null;
    };
  }, []);

  return { status, serverChildren, serverCommands, lastEventAt, setChildCommands, upsertCommand };
}
