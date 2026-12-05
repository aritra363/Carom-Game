export type GameMode = 'online' | '2p' | '1p_bot';

export type GamePhase = 'title' | 'playing' | 'paused' | 'gameover';

export type PlayerId = 1 | 2;

export type PowerUpType = 'speed' | 'size';

export interface Vector2 {
  x: number;
  y: number;
}

export interface ArenaConfig {
  width: number;
  height: number;
  cornerRadius: number;
  goalHeight: number;
  strikerRadius: number;
  puckRadius: number;
  winScore: number;
}

export interface StrikerState {
  id: PlayerId;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  baseRadius: number;
  dashTimer: number;
  dashCooldown: number;
  dashDirX: number;
  dashDirY: number;
  hitFlash: number;
  squashX: number;
  squashY: number;
  speedBoostTimer: number;
  sizeBoostTimer: number;
}

export interface PuckState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  hitFlash: number;
  lastTouchedBy: PlayerId | null;
}

export interface PowerUpOrb {
  id: number;
  x: number;
  y: number;
  radius: number;
  type: PowerUpType;
  age: number;
  ttl: number;
}

export interface PlayerInput {
  moveX: number;
  moveY: number;
  dashJustPressed: boolean;
  pointerActive?: boolean;
  pointerX?: number;
  pointerY?: number;
}

export interface SimInputs {
  p1: PlayerInput;
  p2: PlayerInput;
}

export type SimEventType =
  | 'puck_hit'
  | 'rail_hit'
  | 'dash'
  | 'goal'
  | 'victory'
  | 'powerup_spawn'
  | 'powerup_collect';

export interface SimEvent {
  type: SimEventType;
  x: number;
  y: number;
  intensity: number;
  playerId?: PlayerId;
  powerUpType?: PowerUpType;
}

export interface SimulationState {
  phase: GamePhase;
  mode: GameMode;
  arena: ArenaConfig;
  p1: StrikerState;
  p2: StrikerState;
  puck: PuckState;
  orbs: PowerUpOrb[];
  nextOrbId: number;
  orbSpawnTimer: number;
  scores: {
    p1: number;
    p2: number;
  };
  winner: PlayerId | null;
  elapsedSeconds: number;
  rallyHits: number;
  bestRally: number;
  topPuckSpeed: number;
  goalPauseTimer: number;
  lastScorer: PlayerId | null;
  hitstopTimer: number;
}

export interface HudSnapshot {
  phase: GamePhase;
  mode: GameMode;
  p1Score: number;
  p2Score: number;
  winScore: number;
  winner: PlayerId | null;
  elapsedSeconds: number;
  bestRally: number;
  topPuckSpeed: number;
  lastScorer: PlayerId | null;
  p1SpeedTimer: number;
  p1SizeTimer: number;
  p2SpeedTimer: number;
  p2SizeTimer: number;
  activeOrbCount: number;
  roomCode: string | null;
  onlineRole: PlayerId | null;
}
