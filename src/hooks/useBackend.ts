import { useEffect, useRef, useState } from 'react';
import type { RemoteCommandDto, ScreenMirrorFrame, ServerChildView, WsEvent } from '../../shared/api';
import { api } from '../lib/apiClient';

export type BackendStatus = 'connecting' | 'online' | 'offline';

export interface LiveSosEvent {
  childId: string;
  triggeredAt: string;
  message: string;
  location: ServerChildView['location'];
}

export interface BackendState {
  status: BackendStatus;
  serverChildren: Record<string, ServerChildView>;
  serverCommands: Record<string, RemoteCommandDto[]>;
  screenFrames: Record<string, ScreenMirrorFrame | null>;
  latestSos: LiveSosEvent | null;
  lastEventAt: number | null;
  refresh: () => Promise<void>;
  setChildCommands: (childId: string, commands: RemoteCommandDto[]) => void;
  setChildScreenFrame: (childId: string, frame: ScreenMirrorFrame | null) => void;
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

export function useBackend(ownerId?: string): BackendState {
  const [status, setStatus] = useState<BackendStatus>('connecting');
  const [serverChildren, setServerChildren] = useState<Record<string, ServerChildView>>({});
  const [serverCommands, setServerCommands] = useState<Record<string, RemoteCommandDto[]>>({});
  const [screenFrames, setScreenFrames] = useState<Record<string, ScreenMirrorFrame | null>>({});
  const [latestSos, setLatestSos] = useState<LiveSosEvent | null>(null);
  const [lastEventAt, setLastEventAt] = useState<number | null>(null);

  const socketRef = useRef<WebSocket | null>(null);
  const childrenRef = useRef<Record<string, ServerChildView>>({});
  const probeRef = useRef<(() => Promise<void>) | null>(null);

  const refresh = async (): Promise<void> => {
    if (probeRef.current) {
      await probeRef.current();
    }
  };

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

  const setChildScreenFrame = (childId: string, frame: ScreenMirrorFrame | null): void => {
    setScreenFrames((prev) => ({
      ...prev,
      [childId]: frame,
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
            ...(event.foregroundAppName !== undefined
              ? { foregroundAppName: event.foregroundAppName }
              : {}),
            ...(event.perAppUsage !== undefined ? { perAppUsage: event.perAppUsage } : {}),
            ...(event.visitedDomains !== undefined
              ? { visitedDomains: event.visitedDomains }
              : {}),
            ...(event.networkInfo !== undefined ? { networkInfo: event.networkInfo } : {}),
            ...(event.wsConnected !== undefined ? { wsConnected: event.wsConnected } : {}),
            location: event.location,
            ...(event.permissionStates !== undefined
              ? { permissionStates: event.permissionStates }
              : {}),
          });
          break;
        case 'device.channel':
          patch(event.childId, {
            wsConnected: event.wsConnected,
            ...(event.wsConnected ? { isOnline: true, lastSeenAt: event.at } : {}),
          });
          break;
        case 'device.sos':
          setLatestSos({
            childId: event.childId,
            triggeredAt: event.triggeredAt,
            message: event.message,
            location: event.location,
          });
          if (event.location) {
            patch(event.childId, { location: event.location, isOnline: true, lastSeenAt: event.triggeredAt });
          }
          break;
        case 'device.offline':
          patch(event.childId, { isOnline: false, wsConnected: false, lastSeenAt: event.lastSeenAt });
          setChildScreenFrame(event.childId, null);
          break;
        case 'device.unpaired':
          patch(event.childId, { paired: false, isOnline: false, wsConnected: false });
          setChildScreenFrame(event.childId, null);
          break;
        case 'device.screen_frame':
          setChildScreenFrame(event.childId, event.frame);
          break;
        case 'device.screen_stopped':
          setChildScreenFrame(event.childId, null);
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

    const closeSocketGracefully = (socket: WebSocket | null): void => {
      if (!socket) return;
      socket.onmessage = null;
      socket.onclose = null;
      socket.onerror = null;
      if (socket.readyState === WebSocket.CONNECTING) {
        socket.onopen = () => {
          try {
            socket.close();
          } catch {
            // ignore close error
          }
        };
      } else if (socket.readyState === WebSocket.OPEN) {
        socket.onopen = null;
        try {
          socket.close();
        } catch {
          // ignore close error
        }
      } else {
        socket.onopen = null;
      }
    };

    function connect(): void {
      if (disposed) return;
      setStatus((prev) => (prev === 'online' ? prev : 'connecting'));
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const socket = new WebSocket(`${protocol}//${window.location.host}/ws`);
      socketRef.current = socket;

      socket.onopen = () => {
        if (disposed) {
          closeSocketGracefully(socket);
          return;
        }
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
        void probe();
        scheduleReconnect();
      };
      socket.onerror = () => {
        if (socket.readyState === WebSocket.OPEN) {
          socket.close();
        }
      };
    }

    const probe = async (): Promise<void> => {
      try {
        await api.health();
        if (disposed) return;
        const list = await api.listChildren(ownerId);
        if (disposed) return;
        setChildren(Object.fromEntries(list.children.map((child) => [child.childId, child])));
        setStatus('online');
      } catch {
        if (!disposed) setStatus('offline');
      }
    };
    probeRef.current = probe;

    const onVisibilityChange = (): void => {
      if (document.visibilityState !== 'visible') return;
      void probe();
      if (
        socketRef.current &&
        (socketRef.current.readyState === WebSocket.OPEN ||
          socketRef.current.readyState === WebSocket.CONNECTING)
      ) {
        return;
      }
      if (retryTimer !== null) {
        window.clearTimeout(retryTimer);
        retryTimer = null;
      }
      connect();
    };

    void probe();
    retryTimer = window.setTimeout(connect, 50);
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      disposed = true;
      probeRef.current = null;
      document.removeEventListener('visibilitychange', onVisibilityChange);
      if (retryTimer !== null) window.clearTimeout(retryTimer);
      closeSocketGracefully(socketRef.current);
      socketRef.current = null;
    };
  }, [ownerId]);

  return {
    status,
    serverChildren,
    serverCommands,
    screenFrames,
    latestSos,
    lastEventAt,
    refresh,
    setChildCommands,
    setChildScreenFrame,
    upsertCommand,
  };
}
