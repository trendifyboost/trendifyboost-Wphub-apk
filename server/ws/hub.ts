import type { IncomingMessage, Server as HttpServer } from 'node:http';
import type { Duplex } from 'node:stream';
import { WebSocket, WebSocketServer } from 'ws';
import type { ServerChildView, WsEvent } from '../../shared/api';
import type { TokenService } from '../auth/token';
import type { Store } from '../state/store';
import type { DbState } from '../types';
import type { Presence } from '../services/presence';

export interface Hub {
  broadcast(event: WsEvent): void;
  clientCount(): number;
  close(): Promise<void>;
}

interface ClientMeta {
  role: 'dashboard' | 'device';
  childId?: string;
}

export function createHub({
  server,
  allowedOrigins,
  getChildren,
  tokens,
  store,
  presence,
}: {
  server: HttpServer;
  allowedOrigins: string[];
  getChildren: () => ServerChildView[];
  tokens?: TokenService;
  store?: Store<DbState>;
  presence?: Presence;
}): Hub {
  const wss = new WebSocketServer({ noServer: true });
  const alive = new Map<WebSocket, boolean>();
  const clientMeta = new Map<WebSocket, ClientMeta>();
  const deviceSockets = new Map<string, Set<WebSocket>>();

  function reject(socket: Duplex, status: string): void {
    if (socket.writable && !socket.destroyed) {
      try {
        socket.write(`HTTP/1.1 ${status}\r\nConnection: close\r\n\r\n`);
      } catch {
        // ignore broken pipe on closed client socket
      }
    }
    if (!socket.destroyed) {
      socket.destroy();
    }
  }

  function broadcastToDashboards(event: WsEvent): void {
    const data = JSON.stringify(event);
    for (const ws of wss.clients) {
      const meta = clientMeta.get(ws);
      if (ws.readyState !== WebSocket.OPEN) continue;
      if (meta?.role === 'device') continue;
      ws.send(data);
    }
  }

  function broadcast(event: WsEvent): void {
    const data = JSON.stringify(event);
    const targetChildId =
      event.type === 'command.queued' ||
      event.type === 'command.updated' ||
      event.type === 'policy.updated' ||
      event.type === 'device.unpaired'
        ? event.childId
        : null;

    for (const ws of wss.clients) {
      if (ws.readyState !== WebSocket.OPEN) continue;
      const meta = clientMeta.get(ws);
      if (meta?.role === 'device') {
        if (targetChildId && meta.childId === targetChildId) {
          ws.send(data);
        }
        continue;
      }
      ws.send(data);
    }
  }

  function onUpgrade(req: IncomingMessage, socket: Duplex, head: Buffer): void {
    socket.on('error', () => {
      if (!socket.destroyed) socket.destroy();
    });
    let url: URL;
    try {
      url = new URL(req.url ?? '/', 'http://internal');
    } catch {
      reject(socket, '400 Bad Request');
      return;
    }
    if (url.pathname !== '/ws') {
      reject(socket, '404 Not Found');
      return;
    }

    const deviceToken = url.searchParams.get('deviceToken')?.trim() || '';
    let resolvedMeta: ClientMeta = { role: 'dashboard' };

    if (deviceToken) {
      if (!tokens || !store) {
        reject(socket, '401 Unauthorized');
        return;
      }
      const verified = tokens.verify(deviceToken);
      if (!verified.ok) {
        reject(socket, '401 Unauthorized');
        return;
      }
      const child = store.read().children[verified.payload.sub];
      if (!child || !child.tokenId || child.tokenId !== verified.payload.jti) {
        reject(socket, '403 Forbidden');
        return;
      }
      resolvedMeta = { role: 'device', childId: child.childId };
    } else {
      const origin = req.headers.origin;
      if (origin && allowedOrigins.length > 0 && !allowedOrigins.includes(origin)) {
        let sameHost = false;
        try {
          const originHost = new URL(origin).host.toLowerCase();
          const forwardedHost = (req.headers['x-forwarded-host']?.toString().split(',')[0] ?? '').trim().toLowerCase();
          const requestHost = (req.headers.host ?? '').trim().toLowerCase();
          sameHost = Boolean(originHost) && (originHost === requestHost || originHost === forwardedHost);
        } catch {
          sameHost = false;
        }
        if (!sameHost) {
          reject(socket, '403 Forbidden');
          return;
        }
      }
    }

    if (socket.destroyed) return;
    wss.handleUpgrade(req, socket, head, (ws) => {
      clientMeta.set(ws, resolvedMeta);
      wss.emit('connection', ws, req);
    });
  }

  server.on('upgrade', onUpgrade);

  wss.on('connection', (ws) => {
    const meta = clientMeta.get(ws) ?? { role: 'dashboard' };
    alive.set(ws, true);
    ws.on('pong', () => alive.set(ws, true));

    if (meta.role === 'device' && meta.childId) {
      const childId = meta.childId;
      let set = deviceSockets.get(childId);
      if (!set) {
        set = new Set();
        deviceSockets.set(childId, set);
      }
      set.add(ws);

      const at = new Date().toISOString();
      if (store) {
        const child = store.read().children[childId];
        if (child) {
          store.mutate(() => {
            child.lastSeenAt = at;
          });
        }
      }
      presence?.setDeviceConnected(childId, true);
      presence?.markSeen(childId);
      broadcastToDashboards({ type: 'device.channel', childId, wsConnected: true, at });

      // Immediately push pending commands on device reconnect
      if (store) {
        const child = store.read().children[childId];
        if (child) {
          const pending = (child.commands ?? []).filter(
            (c) => c.status === 'queued' || c.status === 'delivered'
          );
          for (const cmd of pending.reverse()) {
            ws.send(JSON.stringify({ type: 'command.queued', childId, command: cmd } satisfies WsEvent));
          }
        }
      }
    } else {
      ws.send(
        JSON.stringify({
          type: 'snapshot',
          serverTime: new Date().toISOString(),
          children: getChildren(),
        } satisfies WsEvent)
      );
    }

    ws.on('message', (raw) => {
      try {
        const message = JSON.parse(raw.toString()) as { type?: string };
        if (message.type === 'ping') {
          if (meta.role === 'device' && meta.childId) {
            presence?.markSeen(meta.childId);
            if (store) {
              const child = store.read().children[meta.childId];
              if (child) {
                store.mutate(() => {
                  child.lastSeenAt = new Date().toISOString();
                });
              }
            }
          }
          ws.send(JSON.stringify({ type: 'pong' } satisfies WsEvent));
        }
      } catch {
        // ignore non-JSON frames
      }
    });

    const cleanup = () => {
      alive.delete(ws);
      const m = clientMeta.get(ws);
      clientMeta.delete(ws);
      if (m?.role === 'device' && m.childId) {
        const set = deviceSockets.get(m.childId);
        if (set) {
          set.delete(ws);
          if (set.size === 0) {
            deviceSockets.delete(m.childId);
            presence?.setDeviceConnected(m.childId, false);
            broadcastToDashboards({
              type: 'device.channel',
              childId: m.childId,
              wsConnected: false,
              at: new Date().toISOString(),
            });
          }
        }
      }
    };

    ws.on('close', cleanup);
    ws.on('error', cleanup);
  });

  const pingTimer = setInterval(() => {
    for (const ws of wss.clients) {
      if (alive.get(ws) === false) {
        ws.terminate();
        alive.delete(ws);
        continue;
      }
      alive.set(ws, false);
      try {
        ws.ping();
      } catch {
        alive.delete(ws);
      }
    }
  }, 20_000);
  pingTimer.unref?.();

  return {
    broadcast,
    clientCount: () => wss.clients.size,
    async close(): Promise<void> {
      clearInterval(pingTimer);
      server.off('upgrade', onUpgrade);
      for (const ws of wss.clients) ws.terminate();
      await new Promise<void>((resolve) => wss.close(() => resolve()));
    },
  };
}
