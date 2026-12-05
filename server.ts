import 'dotenv/config';
import express from 'express';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocket, WebSocketServer } from 'ws';
import type { ClientMessage, ServerMessage } from './src/game/protocol.ts';
import { RoomManager, toNetworkSyncState } from './src/game/rooms.ts';
import type { PlayerId } from './src/game/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface ClientSession {
  ws: WebSocket;
  roomCode: string | null;
  playerId: PlayerId | null;
  isAlive: boolean;
}

interface RoomSockets {
  p1: WebSocket | null;
  p2: WebSocket | null;
}

function sendJson(ws: WebSocket | null | undefined, msg: ServerMessage): void {
  if (!ws || ws.readyState !== WebSocket.OPEN) return;
  ws.send(JSON.stringify(msg));
}

async function startServer(): Promise<void> {
  const app = express();
  const port = Number(process.env.PORT) || 3000;
  const isProd = process.env.NODE_ENV === 'production';

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  if (isProd) {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const server = http.createServer(app);
  const wss = new WebSocketServer({
    noServer: true,
    maxPayload: 4096,
  });

  const roomManager = new RoomManager();
  const roomSockets = new Map<string, RoomSockets>();
  const sessions = new Map<WebSocket, ClientSession>();

  const leaveCurrentRoom = (session: ClientSession, reason: string) => {
    const code = session.roomCode;
    const pid = session.playerId;
    if (!code || !pid) return;

    const sockets = roomSockets.get(code);
    if (sockets) {
      const other = pid === 1 ? sockets.p2 : sockets.p1;
      if (other && other !== session.ws) {
        sendJson(other, { type: 'opponent_left', reason });
        const otherSession = sessions.get(other);
        if (otherSession) {
          otherSession.roomCode = null;
          otherSession.playerId = null;
        }
      }
      roomSockets.delete(code);
    }

    roomManager.leaveRoom(code, pid);
    session.roomCode = null;
    session.playerId = null;
  };

  server.on('upgrade', (req, socket, head) => {
    const urlPath = (req.url || '/').split('?')[0];
    if (urlPath !== '/ws') {
      return;
    }
    wss.handleUpgrade(req, socket, head, (ws) => {
      wss.emit('connection', ws, req);
    });
  });

  wss.on('connection', (ws) => {
    const session: ClientSession = {
      ws,
      roomCode: null,
      playerId: null,
      isAlive: true,
    };
    sessions.set(ws, session);

    ws.on('pong', () => {
      session.isAlive = true;
    });

    ws.on('message', (rawData) => {
      let msg: ClientMessage | null = null;
      try {
        const text = typeof rawData === 'string' ? rawData : rawData.toString('utf8');
        const parsed = JSON.parse(text) as unknown;
        if (!parsed || typeof parsed !== 'object') return;
        msg = parsed as ClientMessage;
      } catch {
        sendJson(ws, { type: 'error', message: 'Invalid message format.' });
        return;
      }

      if (!msg || typeof msg.type !== 'string') return;

      if (msg.type === 'create_room') {
        leaveCurrentRoom(session, 'Host started a new room.');
        const res = roomManager.createRoom(Date.now());
        if (!res.ok) {
          sendJson(ws, { type: 'error', message: res.error });
          return;
        }
        session.roomCode = res.room.code;
        session.playerId = 1;
        roomSockets.set(res.room.code, { p1: ws, p2: null });
        sendJson(ws, {
          type: 'room_created',
          code: res.room.code,
          playerId: 1,
        });
        return;
      }

      if (msg.type === 'join_room') {
        leaveCurrentRoom(session, 'Player left the room.');
        const code = typeof msg.code === 'string' ? msg.code : '';
        const res = roomManager.joinRoom(code, Date.now());
        if (!res.ok) {
          sendJson(ws, { type: 'error', message: res.error });
          return;
        }
        const sockets = roomSockets.get(res.room.code);
        if (!sockets || !sockets.p1 || sockets.p1.readyState !== WebSocket.OPEN) {
          roomManager.leaveRoom(res.room.code, 2);
          roomSockets.delete(res.room.code);
          sendJson(ws, { type: 'error', message: 'Host disconnected before match started.' });
          return;
        }

        sockets.p2 = ws;
        session.roomCode = res.room.code;
        session.playerId = 2;

        sendJson(ws, {
          type: 'room_joined',
          code: res.room.code,
          playerId: 2,
          status: 'playing',
        });

        const initialSync = toNetworkSyncState(res.room.sim);
        sendJson(sockets.p1, {
          type: 'match_started',
          code: res.room.code,
          state: initialSync,
        });
        sendJson(sockets.p2, {
          type: 'match_started',
          code: res.room.code,
          state: initialSync,
        });
        return;
      }

      if (msg.type === 'input') {
        if (!session.roomCode || !session.playerId) return;
        roomManager.setPlayerInput(session.roomCode, session.playerId, msg.input, Date.now());
        return;
      }

      if (msg.type === 'rematch') {
        if (!session.roomCode) return;
        const res = roomManager.rematchRoom(session.roomCode, Date.now());
        if (!res.ok) {
          sendJson(ws, { type: 'error', message: res.error });
          return;
        }
        const sockets = roomSockets.get(res.room.code);
        if (!sockets) return;
        const sync = toNetworkSyncState(res.room.sim);
        sendJson(sockets.p1, {
          type: 'match_started',
          code: res.room.code,
          state: sync,
        });
        sendJson(sockets.p2, {
          type: 'match_started',
          code: res.room.code,
          state: sync,
        });
        return;
      }

      if (msg.type === 'leave_room') {
        leaveCurrentRoom(session, 'Opponent left the match.');
      }
    });

    ws.on('close', () => {
      leaveCurrentRoom(session, 'Opponent disconnected from the match.');
      sessions.delete(ws);
    });
  });

  // 60Hz authoritative game loop
  let lastTick = performance.now();
  const simInterval = setInterval(() => {
    const now = performance.now();
    const dt = Math.min(0.05, Math.max(0.001, (now - lastTick) / 1000));
    lastTick = now;

    const updates = roomManager.stepActiveRooms(dt, Date.now());
    for (const update of updates) {
      const sockets = roomSockets.get(update.code);
      if (!sockets) continue;
      const payload: ServerMessage = {
        type: 'state_sync',
        state: update.state,
        events: update.events,
      };
      const serialized = JSON.stringify(payload);
      if (sockets.p1 && sockets.p1.readyState === WebSocket.OPEN) {
        sockets.p1.send(serialized);
      }
      if (sockets.p2 && sockets.p2.readyState === WebSocket.OPEN) {
        sockets.p2.send(serialized);
      }
    }
  }, 1000 / 60);

  // Heartbeat to clean up stale WebSocket connections
  const heartbeatInterval = setInterval(() => {
    for (const [ws, session] of sessions.entries()) {
      if (!session.isAlive) {
        ws.terminate();
        continue;
      }
      session.isAlive = false;
      ws.ping();
    }
    roomManager.pruneIdleRooms(Date.now());
  }, 25000);

  server.on('close', () => {
    clearInterval(simInterval);
    clearInterval(heartbeatInterval);
  });

  server.listen(port, '0.0.0.0', () => {
    console.log(`Carom server listening on http://0.0.0.0:${port}`);
  });
}

void startServer();
