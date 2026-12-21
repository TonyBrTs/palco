import type { Server as HttpServer } from 'node:http';
import { WebSocketServer, WebSocket } from 'ws';
import type { WsSeatChange, WsServerEvent } from '@palco/shared';

interface TrackedSocket extends WebSocket {
  isAlive?: boolean;
}

export class ShowtimeWsHub {
  private wss: WebSocketServer | null = null;
  private rooms = new Map<number, Set<TrackedSocket>>();
  private pingTimer: NodeJS.Timeout | null = null;

  attach(httpServer: HttpServer): void {
    this.wss = new WebSocketServer({ noServer: true });

    httpServer.on('upgrade', (request, socket, head) => {
      try {
        const url = new URL(request.url ?? '/', 'http://127.0.0.1');
        if (url.pathname !== '/ws') {
          socket.destroy();
          return;
        }
        const showtimeId = Number(url.searchParams.get('showtimeId'));
        if (!Number.isInteger(showtimeId) || showtimeId <= 0) {
          socket.destroy();
          return;
        }

        this.wss!.handleUpgrade(request, socket, head, (ws) => {
          this.registerSocket(showtimeId, ws as TrackedSocket);
        });
      } catch {
        socket.destroy();
      }
    });

    this.pingTimer = setInterval(() => {
      for (const sockets of this.rooms.values()) {
        for (const ws of sockets) {
          if (ws.isAlive === false) {
            ws.terminate();
            continue;
          }
          if (ws.readyState === WebSocket.OPEN) {
            ws.isAlive = false;
            ws.ping();
          }
        }
      }
    }, 30_000);
    this.pingTimer.unref();
  }

  private registerSocket(showtimeId: number, ws: TrackedSocket): void {
    ws.isAlive = true;
    ws.on('pong', () => {
      ws.isAlive = true;
    });

    let room = this.rooms.get(showtimeId);
    if (!room) {
      room = new Set();
      this.rooms.set(showtimeId, room);
    }
    room.add(ws);

    const welcome: WsServerEvent = {
      type: 'ws:connected',
      showtimeId,
      serverTime: new Date().toISOString(),
    };
    ws.send(JSON.stringify(welcome), () => {});

    const cleanup = () => {
      const currentRoom = this.rooms.get(showtimeId);
      if (currentRoom) {
        currentRoom.delete(ws);
        if (currentRoom.size === 0) {
          this.rooms.delete(showtimeId);
        }
      }
    };

    ws.on('close', cleanup);
    ws.on('error', cleanup);
  }

  broadcastSeatsUpdated(showtimeId: number, changes: WsSeatChange[]): void {
    if (changes.length === 0) return;
    const room = this.rooms.get(showtimeId);
    if (!room || room.size === 0) return;

    const event: WsServerEvent = {
      type: 'seats:updated',
      showtimeId,
      serverTime: new Date().toISOString(),
      changes,
    };
    const payload = JSON.stringify(event);

    for (const ws of room) {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(payload, () => {});
      }
    }
  }

  async close(): Promise<void> {
    if (this.pingTimer) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
    for (const sockets of this.rooms.values()) {
      for (const ws of sockets) {
        try {
          ws.terminate();
        } catch {
          // ignore
        }
      }
    }
    this.rooms.clear();

    if (this.wss) {
      await new Promise<void>((resolve) => {
        this.wss!.close(() => resolve());
      });
      this.wss = null;
    }
  }
}
