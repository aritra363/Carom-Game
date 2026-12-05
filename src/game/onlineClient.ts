import type { ClientMessage, ServerMessage } from './protocol.ts';
import type { PlayerInput } from './types.ts';

export type ServerMessageHandler = (msg: ServerMessage) => void;

export class OnlineClient {
  private ws: WebSocket | null = null;
  private queue: ClientMessage[] = [];
  private onMessage: ServerMessageHandler;
  private onDisconnect: (() => void) | null = null;
  private manuallyClosed = false;

  constructor(onMessage: ServerMessageHandler, onDisconnect?: () => void) {
    this.onMessage = onMessage;
    this.onDisconnect = onDisconnect ?? null;
  }

  private getWsUrl(): string {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${protocol}//${window.location.host}/ws`;
  }

  public ensureConnected(): void {
    if (
      this.ws &&
      (this.ws.readyState === WebSocket.OPEN ||
        this.ws.readyState === WebSocket.CONNECTING)
    ) {
      return;
    }

    this.manuallyClosed = false;
    const socket = new WebSocket(this.getWsUrl());
    this.ws = socket;

    socket.addEventListener('open', () => {
      if (this.ws !== socket) return;
      while (this.queue.length > 0 && socket.readyState === WebSocket.OPEN) {
        const next = this.queue.shift();
        if (next) {
          socket.send(JSON.stringify(next));
        }
      }
    });

    socket.addEventListener('message', (event) => {
      if (this.ws !== socket) return;
      try {
        const data = JSON.parse(String(event.data)) as ServerMessage;
        if (data && typeof data.type === 'string') {
          this.onMessage(data);
        }
      } catch {
        // Ignore malformed server frame
      }
    });

    socket.addEventListener('close', () => {
      if (this.ws !== socket) return;
      this.ws = null;
      if (!this.manuallyClosed && this.onDisconnect) {
        this.onDisconnect();
      }
    });
  }

  private send(msg: ClientMessage): void {
    this.ensureConnected();
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg));
    } else {
      // Keep queue bounded for pending control messages
      if (msg.type !== 'input') {
        this.queue.push(msg);
      }
    }
  }

  public createRoom(): void {
    this.send({ type: 'create_room' });
  }

  public joinRoom(code: string): void {
    this.send({ type: 'join_room', code });
  }

  public sendInput(input: PlayerInput): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    this.ws.send(JSON.stringify({ type: 'input', input }));
  }

  public requestRematch(): void {
    this.send({ type: 'rematch' });
  }

  public leaveRoom(): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'leave_room' }));
    }
    this.queue = [];
  }

  public close(): void {
    this.manuallyClosed = true;
    this.queue = [];
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
  }
}
