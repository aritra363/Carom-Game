import {
  createInitialState,
  stepSimulation,
} from './engine.ts';
import {
  generateInviteCode,
  isValidRoomCode,
  normalizeRoomCode,
  sanitizePlayerInput,
} from './protocol.ts';
import type { NetworkSyncState } from './protocol.ts';
import type {
  PlayerId,
  PlayerInput,
  SimEvent,
  SimulationState,
} from './types.ts';

export interface GameRoom {
  code: string;
  sim: SimulationState;
  players: {
    p1Connected: boolean;
    p2Connected: boolean;
  };
  inputs: {
    p1: PlayerInput;
    p2: PlayerInput;
  };
  lastActivityAt: number;
}

export interface RoomStepOutput {
  code: string;
  state: NetworkSyncState;
  events: SimEvent[];
}

const MAX_ROOMS = 500;
const IDLE_ROOM_TTL_MS = 15 * 60 * 1000;

export function toNetworkSyncState(sim: SimulationState): NetworkSyncState {
  return {
    phase: sim.phase,
    p1: { ...sim.p1 },
    p2: { ...sim.p2 },
    puck: { ...sim.puck },
    orbs: sim.orbs.map((o) => ({ ...o })),
    scores: { ...sim.scores },
    winner: sim.winner,
    elapsedSeconds: sim.elapsedSeconds,
    bestRally: sim.bestRally,
    topPuckSpeed: sim.topPuckSpeed,
    goalPauseTimer: sim.goalPauseTimer,
    lastScorer: sim.lastScorer,
    hitstopTimer: sim.hitstopTimer,
  };
}

export class RoomManager {
  private rooms = new Map<string, GameRoom>();

  public getRoomCount(): number {
    return this.rooms.size;
  }

  public getRoom(code: string): GameRoom | undefined {
    return this.rooms.get(normalizeRoomCode(code));
  }

  public createRoom(
    now: number = Date.now(),
    rng: () => number = Math.random,
  ): { ok: true; room: GameRoom; playerId: 1 } | { ok: false; error: string } {
    this.pruneIdleRooms(now);
    if (this.rooms.size >= MAX_ROOMS) {
      return { ok: false, error: 'Server is busy. Please try again shortly.' };
    }

    let code = generateInviteCode(rng);
    let attempts = 0;
    while (this.rooms.has(code) && attempts < 20) {
      code = generateInviteCode(rng);
      attempts += 1;
    }
    if (this.rooms.has(code)) {
      return { ok: false, error: 'Could not allocate room code.' };
    }

    const room: GameRoom = {
      code,
      sim: createInitialState('2p', 'title'),
      players: {
        p1Connected: true,
        p2Connected: false,
      },
      inputs: {
        p1: { moveX: 0, moveY: 0, dashJustPressed: false },
        p2: { moveX: 0, moveY: 0, dashJustPressed: false },
      },
      lastActivityAt: now,
    };

    this.rooms.set(code, room);
    return { ok: true, room, playerId: 1 };
  }

  public joinRoom(
    rawCode: string,
    now: number = Date.now(),
  ): { ok: true; room: GameRoom; playerId: 2 } | { ok: false; error: string } {
    const code = normalizeRoomCode(rawCode);
    if (!isValidRoomCode(code)) {
      return { ok: false, error: 'Enter a valid 6-character invite code.' };
    }

    const room = this.rooms.get(code);
    if (!room) {
      return { ok: false, error: 'Room not found or expired.' };
    }

    if (room.players.p2Connected) {
      return { ok: false, error: 'Room is already full.' };
    }

    room.players.p2Connected = true;
    room.sim = createInitialState('2p', 'playing');
    room.inputs.p1 = { moveX: 0, moveY: 0, dashJustPressed: false };
    room.inputs.p2 = { moveX: 0, moveY: 0, dashJustPressed: false };
    room.lastActivityAt = now;

    return { ok: true, room, playerId: 2 };
  }

  public setPlayerInput(
    code: string,
    playerId: PlayerId,
    rawInput: unknown,
    now: number = Date.now(),
  ): boolean {
    const room = this.rooms.get(code);
    if (!room) return false;
    const clean = sanitizePlayerInput(rawInput);
    const slot = playerId === 1 ? room.inputs.p1 : room.inputs.p2;
    slot.moveX = clean.moveX;
    slot.moveY = clean.moveY;
    // Preserve buffered dash edge until next server simulation step consumes it
    slot.dashJustPressed = slot.dashJustPressed || clean.dashJustPressed;
    slot.pointerActive = clean.pointerActive;
    slot.pointerX = clean.pointerX;
    slot.pointerY = clean.pointerY;
    room.lastActivityAt = now;
    return true;
  }

  public rematchRoom(
    code: string,
    now: number = Date.now(),
  ): { ok: true; room: GameRoom } | { ok: false; error: string } {
    const room = this.rooms.get(code);
    if (!room) {
      return { ok: false, error: 'Room no longer exists.' };
    }
    if (!room.players.p1Connected || !room.players.p2Connected) {
      return { ok: false, error: 'Waiting for both players to be connected.' };
    }
    room.sim = createInitialState('2p', 'playing');
    room.inputs.p1 = { moveX: 0, moveY: 0, dashJustPressed: false };
    room.inputs.p2 = { moveX: 0, moveY: 0, dashJustPressed: false };
    room.lastActivityAt = now;
    return { ok: true, room };
  }

  public leaveRoom(
    code: string,
    playerId: PlayerId,
  ): { remainingConnected: boolean; roomDeleted: boolean } {
    const room = this.rooms.get(code);
    if (!room) {
      return { remainingConnected: false, roomDeleted: true };
    }
    if (playerId === 1) {
      room.players.p1Connected = false;
    } else {
      room.players.p2Connected = false;
    }

    const remainingConnected = room.players.p1Connected || room.players.p2Connected;
    // Close room immediately once either player disconnects so stale lobbies don't linger
    this.rooms.delete(code);
    return { remainingConnected, roomDeleted: true };
  }

  public stepActiveRooms(
    dt: number,
    now: number = Date.now(),
    rng: () => number = Math.random,
  ): RoomStepOutput[] {
    const updates: RoomStepOutput[] = [];
    for (const room of this.rooms.values()) {
      if (
        !room.players.p1Connected ||
        !room.players.p2Connected ||
        room.sim.phase !== 'playing'
      ) {
        continue;
      }

      const events = stepSimulation(room.sim, room.inputs, dt, rng);
      room.inputs.p1.dashJustPressed = false;
      room.inputs.p2.dashJustPressed = false;
      room.lastActivityAt = now;

      updates.push({
        code: room.code,
        state: toNetworkSyncState(room.sim),
        events,
      });
    }
    return updates;
  }

  public pruneIdleRooms(now: number = Date.now()): number {
    let removed = 0;
    for (const [code, room] of this.rooms.entries()) {
      if (now - room.lastActivityAt > IDLE_ROOM_TTL_MS) {
        this.rooms.delete(code);
        removed += 1;
      }
    }
    return removed;
  }
}
