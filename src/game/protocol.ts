import type {
  GamePhase,
  PlayerId,
  PlayerInput,
  PowerUpOrb,
  PuckState,
  SimEvent,
  StrikerState,
} from './types.ts';

export const INVITE_CODE_LENGTH = 6;
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const ROOM_CODE_PATTERN = /^[A-HJ-NP-Z2-9]{6}$/;

export function normalizeRoomCode(raw: string): string {
  return raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export function isValidRoomCode(code: string): boolean {
  return ROOM_CODE_PATTERN.test(code);
}

export function generateInviteCode(rng: () => number = Math.random): string {
  let out = '';
  for (let i = 0; i < INVITE_CODE_LENGTH; i += 1) {
    const idx = Math.floor(rng() * CODE_ALPHABET.length) % CODE_ALPHABET.length;
    out += CODE_ALPHABET[idx];
  }
  return out;
}

function clampUnit(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 0;
  return Math.max(-1, Math.min(1, value));
}

function finiteCoord(value: unknown, min: number, max: number): number | undefined {
  if (typeof value !== 'number' || !Number.isFinite(value)) return undefined;
  return Math.max(min, Math.min(max, value));
}

export function sanitizePlayerInput(raw: unknown): PlayerInput {
  if (!raw || typeof raw !== 'object') {
    return { moveX: 0, moveY: 0, dashJustPressed: false };
  }
  const obj = raw as Record<string, unknown>;
  const pointerActive = obj.pointerActive === true;
  const pointerX = pointerActive ? finiteCoord(obj.pointerX, -100, 1300) : undefined;
  const pointerY = pointerActive ? finiteCoord(obj.pointerY, -100, 780) : undefined;

  return {
    moveX: clampUnit(obj.moveX),
    moveY: clampUnit(obj.moveY),
    dashJustPressed: obj.dashJustPressed === true,
    pointerActive: pointerActive && pointerX !== undefined && pointerY !== undefined,
    pointerX,
    pointerY,
  };
}

export interface NetworkSyncState {
  phase: GamePhase;
  p1: StrikerState;
  p2: StrikerState;
  puck: PuckState;
  orbs: PowerUpOrb[];
  scores: {
    p1: number;
    p2: number;
  };
  winner: PlayerId | null;
  elapsedSeconds: number;
  bestRally: number;
  topPuckSpeed: number;
  goalPauseTimer: number;
  lastScorer: PlayerId | null;
  hitstopTimer: number;
}

export type ClientMessage =
  | { type: 'create_room' }
  | { type: 'join_room'; code: string }
  | { type: 'input'; input: PlayerInput }
  | { type: 'rematch' }
  | { type: 'leave_room' };

export type ServerMessage =
  | { type: 'room_created'; code: string; playerId: 1 }
  | { type: 'room_joined'; code: string; playerId: PlayerId; status: 'waiting' | 'playing' }
  | { type: 'match_started'; code: string; state: NetworkSyncState }
  | { type: 'state_sync'; state: NetworkSyncState; events: SimEvent[] }
  | { type: 'opponent_left'; reason: string }
  | { type: 'error'; message: string };
