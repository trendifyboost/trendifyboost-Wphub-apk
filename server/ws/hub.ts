import type { IncomingMessage, Server as HttpServer } from 'node:http';
import type { Duplex } from 'node:stream';
import { WebSocket, WebSocketServer } from 'ws';
import type { ServerChildView, WsEvent } from '../../shared/api';

export interface Hub {
  broadcast(event: WsEvent): void;
  clientCount(): number;
  close(): Promise<void>;
}

export function createHub({
  server,
  allowedOrigins,
  getChildren,
}: {
  server: HttpServer;
  allowedOrigins: string[];
  getChildren: () => ServerChildView[];
}): Hub {
  const wss = new WebSocketServer({ noServer: true });
  const alive = new Map<WebSocket, boolean>();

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

  function onUpgrade(req: IncomingMessage, socket: Duplex, head: Buffer): void {
    socket.on('error', () => {
      if (!socket.destroyed) socket.destroy();
    });
    let pathname = '/';
    try {
      pathname = new URL(req.url ?? '/', 'http://internal').pathname;
    } catch {
      reject(socket, '400 Bad Request');
      return;
    }
    if (pathname !== '/ws') {
      reject(socket, '404 Not Found');
      return;
    }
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
    if (socket.destroyed) return;
    wss.handleUpgrade(req, socket, head, (ws) => {
      wss.emit('connection', ws, req);
    });
  }

  server.on('upgrade', onUpgrade);

  wss.on('connection', (ws) => {
    alive.set(ws, true);
    ws.on('pong', () => alive.set(ws, true));
    ws.on('message', (raw) => {
      try {
        const message = JSON.parse(raw.toString()) as { type?: string };
        if (message.type === 'ping') {
          ws.send(JSON.stringify({ type: 'pong' } satisfies WsEvent));
        }
      } catch {
        // ignore non-JSON frames
      }
    });
    ws.on('close', () => alive.delete(ws));
    ws.on('error', () => alive.delete(ws));

    ws.send(
      JSON.stringify({
        type: 'snapshot',
        serverTime: new Date().toISOString(),
        children: getChildren(),
      } satisfies WsEvent)
    );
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
  }, 30_000);
  pingTimer.unref?.();

  return {
    broadcast(event: WsEvent): void {
      const data = JSON.stringify(event);
      for (const ws of wss.clients) {
        if (ws.readyState === WebSocket.OPEN) ws.send(data);
      }
    },
    clientCount: () => wss.clients.size,
    async close(): Promise<void> {
      clearInterval(pingTimer);
      server.off('upgrade', onUpgrade);
      for (const ws of wss.clients) ws.terminate();
      await new Promise<void>((resolve) => wss.close(() => resolve()));
    },
  };
}
