import type {
  ArenaConfig,
  GameMode,
  GamePhase,
  HudSnapshot,
  PlayerId,
  PlayerInput,
  PowerUpOrb,
  PowerUpType,
  PuckState,
  SimEvent,
  SimInputs,
  SimulationState,
  StrikerState,
} from './types.ts';

export const DEFAULT_ARENA: ArenaConfig = {
  width: 1200,
  height: 680,
  cornerRadius: 96,
  goalHeight: 230,
  strikerRadius: 38,
  puckRadius: 22,
  winScore: 5,
};

const STRIKER_ACCEL = 6400;
const STRIKER_MAX_SPEED = 700;
const STRIKER_FRICTION = 12;
const DASH_DURATION = 0.13;
const DASH_COOLDOWN = 0.9;
const DASH_SPEED = 1480;
const PUCK_FRICTION = 0.42;
const PUCK_MAX_SPEED = 1750;
const PUCK_MIN_REST_SPEED = 4;
const RAIL_RESTITUTION = 0.9;
const STRIKER_PUCK_RESTITUTION = 0.94;
const SUBSTEPS = 4;
const GOAL_PAUSE_DURATION = 0.75;
const ORB_RADIUS = 18;
const ORB_FIRST_SPAWN_DELAY = 3.2;
const ORB_SPAWN_MIN = 5.0;
const ORB_SPAWN_MAX = 8.0;
const ORB_MAX_ACTIVE = 2;
const ORB_TTL = 12.0;
export const SPEED_BOOST_DURATION = 6.5;
export const SIZE_BOOST_DURATION = 7.5;
const SPEED_BOOST_MULTIPLIER = 1.6;
const SIZE_BOOST_MULTIPLIER = 1.47;

function createStriker(id: PlayerId, arena: ArenaConfig): StrikerState {
  const x = id === 1 ? 220 : arena.width - 220;
  const y = arena.height / 2;
  return {
    id,
    x,
    y,
    vx: 0,
    vy: 0,
    radius: arena.strikerRadius,
    baseRadius: arena.strikerRadius,
    dashTimer: 0,
    dashCooldown: 0,
    dashDirX: id === 1 ? 1 : -1,
    dashDirY: 0,
    hitFlash: 0,
    squashX: 1,
    squashY: 1,
    speedBoostTimer: 0,
    sizeBoostTimer: 0,
  };
}

function createPuck(arena: ArenaConfig): PuckState {
  return {
    x: arena.width / 2,
    y: arena.height / 2,
    vx: 0,
    vy: 0,
    radius: arena.puckRadius,
    hitFlash: 0,
    lastTouchedBy: null,
  };
}

export function createInitialState(
  mode: GameMode = '2p',
  phase: GamePhase = 'title',
  arena: ArenaConfig = DEFAULT_ARENA,
): SimulationState {
  return {
    phase,
    mode,
    arena,
    p1: createStriker(1, arena),
    p2: createStriker(2, arena),
    puck: createPuck(arena),
    orbs: [],
    nextOrbId: 1,
    orbSpawnTimer: ORB_FIRST_SPAWN_DELAY,
    scores: { p1: 0, p2: 0 },
    winner: null,
    elapsedSeconds: 0,
    rallyHits: 0,
    bestRally: 0,
    topPuckSpeed: 0,
    goalPauseTimer: 0,
    lastScorer: null,
    hitstopTimer: 0,
  };
}

export function resetPositionsForFaceoff(state: SimulationState): void {
  const { arena } = state;
  state.p1.x = 220;
  state.p1.y = arena.height / 2;
  state.p1.vx = 0;
  state.p1.vy = 0;
  state.p1.dashTimer = 0;
  state.p1.dashCooldown = 0;
  state.p1.squashX = 1;
  state.p1.squashY = 1;

  state.p2.x = arena.width - 220;
  state.p2.y = arena.height / 2;
  state.p2.vx = 0;
  state.p2.vy = 0;
  state.p2.dashTimer = 0;
  state.p2.dashCooldown = 0;
  state.p2.squashX = 1;
  state.p2.squashY = 1;

  state.puck.x = arena.width / 2;
  state.puck.y = arena.height / 2;
  state.puck.vx = 0;
  state.puck.vy = 0;
  state.puck.lastTouchedBy = null;
  state.rallyHits = 0;
}

export function extractHudSnapshot(state: SimulationState): HudSnapshot {
  return {
    phase: state.phase,
    mode: state.mode,
    p1Score: state.scores.p1,
    p2Score: state.scores.p2,
    winScore: state.arena.winScore,
    winner: state.winner,
    elapsedSeconds: state.elapsedSeconds,
    bestRally: state.bestRally,
    topPuckSpeed: Math.round(state.topPuckSpeed),
    lastScorer: state.lastScorer,
    p1SpeedTimer: Math.ceil(state.p1.speedBoostTimer),
    p1SizeTimer: Math.ceil(state.p1.sizeBoostTimer),
    p2SpeedTimer: Math.ceil(state.p2.speedBoostTimer),
    p2SizeTimer: Math.ceil(state.p2.sizeBoostTimer),
    activeOrbCount: state.orbs.length,
    roomCode: null,
    onlineRole: null,
  };
}

function clampToRoundedCorners(
  entity: { x: number; y: number; vx: number; vy: number; radius: number },
  arena: ArenaConfig,
  restitution: number,
): boolean {
  let hitCorner = false;
  const r = arena.cornerRadius;
  const innerLeft = r;
  const innerRight = arena.width - r;
  const innerTop = r;
  const innerBottom = arena.height - r;

  const corners = [
    { cx: innerLeft, cy: innerTop, checkX: entity.x < innerLeft, checkY: entity.y < innerTop },
    { cx: innerRight, cy: innerTop, checkX: entity.x > innerRight, checkY: entity.y < innerTop },
    { cx: innerLeft, cy: innerBottom, checkX: entity.x < innerLeft, checkY: entity.y > innerBottom },
    { cx: innerRight, cy: innerBottom, checkX: entity.x > innerRight, checkY: entity.y > innerBottom },
  ];

  const maxDist = r - entity.radius;
  for (const corner of corners) {
    if (corner.checkX && corner.checkY) {
      const dx = entity.x - corner.cx;
      const dy = entity.y - corner.cy;
      const dist = Math.hypot(dx, dy);
      if (dist > maxDist && dist > 0.0001) {
        const nx = dx / dist;
        const ny = dy / dist;
        entity.x = corner.cx + nx * maxDist;
        entity.y = corner.cy + ny * maxDist;

        const vDotN = entity.vx * nx + entity.vy * ny;
        if (vDotN > 0) {
          entity.vx -= (1 + restitution) * vDotN * nx;
          entity.vy -= (1 + restitution) * vDotN * ny;
          hitCorner = true;
        }
      }
    }
  }
  return hitCorner;
}

function clampStrikerToHalf(striker: StrikerState, arena: ArenaConfig): void {
  const halfGap = 4;
  const minX = striker.id === 1 ? striker.radius : arena.width / 2 + striker.radius + halfGap;
  const maxX = striker.id === 1 ? arena.width / 2 - striker.radius - halfGap : arena.width - striker.radius;
  const minY = striker.radius;
  const maxY = arena.height - striker.radius;

  if (striker.x < minX) {
    striker.x = minX;
    if (striker.vx < 0) striker.vx = 0;
  } else if (striker.x > maxX) {
    striker.x = maxX;
    if (striker.vx > 0) striker.vx = 0;
  }

  if (striker.y < minY) {
    striker.y = minY;
    if (striker.vy < 0) striker.vy = 0;
  } else if (striker.y > maxY) {
    striker.y = maxY;
    if (striker.vy > 0) striker.vy = 0;
  }

  clampToRoundedCorners(striker, arena, 0);
}

export function computeBotInput(state: SimulationState): PlayerInput {
  const { arena, p2, puck } = state;
  const halfX = arena.width / 2;
  const homeX = arena.width - 170;
  const centerY = arena.height / 2;

  let targetX = homeX;
  let targetY = centerY;
  let dashJustPressed = false;

  const puckOnBotSide = puck.x >= halfX - 30;
  const puckHeadingRight = puck.vx > 40;

  if (puckOnBotSide) {
    // Attack / clear puck toward opponent goal
    const goalTargetX = 0;
    const goalTargetY = centerY;
    const toGoalX = goalTargetX - puck.x;
    const toGoalY = goalTargetY - puck.y;
    const toGoalLen = Math.hypot(toGoalX, toGoalY) || 1;
    // Stand slightly behind puck along line from opponent goal
    const approachOffset = puck.radius + p2.radius + 6;
    targetX = puck.x - (toGoalX / toGoalLen) * approachOffset;
    targetY = puck.y - (toGoalY / toGoalLen) * approachOffset;

    // If bot is behind the puck and close, drive straight through
    const distToPuck = Math.hypot(puck.x - p2.x, puck.y - p2.y);
    if (p2.x >= puck.x && distToPuck < 150) {
      targetX = puck.x - 16;
      targetY = puck.y;
      if (distToPuck < 105 && p2.dashCooldown <= 0 && p2.dashTimer <= 0) {
        dashJustPressed = true;
      }
    }
  } else if (puckHeadingRight) {
    // Predict intercept y on defensive crease
    const timeToCrease = Math.max(0, (homeX - puck.x) / Math.max(puck.vx, 80));
    const predictedY = puck.y + puck.vy * Math.min(timeToCrease, 0.7);
    const clampedY = Math.max(140, Math.min(arena.height - 140, predictedY));
    targetX = homeX;
    targetY = clampedY;
  } else {
    // Track gently toward center height & track puck Y partially
    targetX = homeX;
    targetY = centerY + (puck.y - centerY) * 0.45;
  }

  const dx = targetX - p2.x;
  const dy = targetY - p2.y;
  const dist = Math.hypot(dx, dy);

  if (dist < 10) {
    return { moveX: 0, moveY: 0, dashJustPressed };
  }

  const scale = Math.min(1, dist / 45);
  return {
    moveX: (dx / dist) * scale,
    moveY: (dy / dist) * scale,
    dashJustPressed,
  };
}

function updateStriker(
  striker: StrikerState,
  input: PlayerInput,
  arena: ArenaConfig,
  dt: number,
  events: SimEvent[],
): void {
  striker.dashCooldown = Math.max(0, striker.dashCooldown - dt);
  striker.hitFlash = Math.max(0, striker.hitFlash - dt);
  striker.speedBoostTimer = Math.max(0, striker.speedBoostTimer - dt);
  striker.sizeBoostTimer = Math.max(0, striker.sizeBoostTimer - dt);

  // Smoothly interpolate paddle radius between base and boosted size
  const targetRadius =
    striker.sizeBoostTimer > 0
      ? striker.baseRadius * SIZE_BOOST_MULTIPLIER
      : striker.baseRadius;
  const radiusLerp = 1 - Math.exp(-14 * dt);
  striker.radius = striker.radius + (targetRadius - striker.radius) * radiusLerp;
  if (Math.abs(targetRadius - striker.radius) < 0.1) {
    striker.radius = targetRadius;
  }

  // Relax squash & stretch back to (1, 1)
  const squashDecay = Math.exp(-16 * dt);
  striker.squashX = 1 + (striker.squashX - 1) * squashDecay;
  striker.squashY = 1 + (striker.squashY - 1) * squashDecay;

  const hasSpeedBoost = striker.speedBoostTimer > 0;
  const accel = hasSpeedBoost ? STRIKER_ACCEL * SPEED_BOOST_MULTIPLIER : STRIKER_ACCEL;
  const maxSpeed = hasSpeedBoost ? STRIKER_MAX_SPEED * SPEED_BOOST_MULTIPLIER : STRIKER_MAX_SPEED;
  const dashSpeed = hasSpeedBoost ? DASH_SPEED * 1.18 : DASH_SPEED;

  // Normalize keyboard input or compute pointer steering vector
  let moveX = input.moveX;
  let moveY = input.moveY;

  if (input.pointerActive && input.pointerX !== undefined && input.pointerY !== undefined) {
    const dx = input.pointerX - striker.x;
    const dy = input.pointerY - striker.y;
    const dist = Math.hypot(dx, dy);
    if (dist > 4) {
      const gain = Math.min(1, dist / 32);
      moveX = (dx / dist) * gain;
      moveY = (dy / dist) * gain;
    } else {
      moveX = 0;
      moveY = 0;
    }
  } else {
    const mag = Math.hypot(moveX, moveY);
    if (mag > 1) {
      moveX /= mag;
      moveY /= mag;
    }
  }

  // Trigger dash if ready
  if (input.dashJustPressed && striker.dashCooldown <= 0 && striker.dashTimer <= 0) {
    const mag = Math.hypot(moveX, moveY);
    if (mag > 0.15) {
      striker.dashDirX = moveX / mag;
      striker.dashDirY = moveY / mag;
    } else {
      striker.dashDirX = striker.id === 1 ? 1 : -1;
      striker.dashDirY = 0;
    }
    striker.dashTimer = DASH_DURATION;
    striker.dashCooldown = DASH_COOLDOWN;
    striker.vx = striker.dashDirX * dashSpeed;
    striker.vy = striker.dashDirY * dashSpeed;
    striker.squashX = 1.24;
    striker.squashY = 0.78;
    events.push({
      type: 'dash',
      x: striker.x,
      y: striker.y,
      intensity: 0.7,
      playerId: striker.id,
    });
  }

  if (striker.dashTimer > 0) {
    striker.dashTimer = Math.max(0, striker.dashTimer - dt);
    striker.vx = striker.dashDirX * dashSpeed;
    striker.vy = striker.dashDirY * dashSpeed;
  } else {
    striker.vx += moveX * accel * dt;
    striker.vy += moveY * accel * dt;

    const damping = Math.exp(-STRIKER_FRICTION * dt);
    striker.vx *= damping;
    striker.vy *= damping;

    const speed = Math.hypot(striker.vx, striker.vy);
    if (speed > maxSpeed) {
      const scale = maxSpeed / speed;
      striker.vx *= scale;
      striker.vy *= scale;
    }
  }

  striker.x += striker.vx * dt;
  striker.y += striker.vy * dt;
  clampStrikerToHalf(striker, arena);
}

function resolveStrikerPuckCollision(
  striker: StrikerState,
  puck: PuckState,
  state: SimulationState,
  events: SimEvent[],
): void {
  const dx = puck.x - striker.x;
  const dy = puck.y - striker.y;
  const dist = Math.hypot(dx, dy);
  const minDist = striker.radius + puck.radius;

  if (dist >= minDist) {
    return;
  }

  const nx = dist > 0.0001 ? dx / dist : striker.id === 1 ? 1 : -1;
  const ny = dist > 0.0001 ? dy / dist : 0;

  // Separate puck out of striker overlap
  const overlap = minDist - dist;
  puck.x += nx * (overlap + 0.5);
  puck.y += ny * (overlap + 0.5);

  const relVx = puck.vx - striker.vx;
  const relVy = puck.vy - striker.vy;
  const velAlongNormal = relVx * nx + relVy * ny;

  if (velAlongNormal < 0) {
    const strikerMass = 3.2;
    const puckMass = 1.0;
    const impulseMag =
      (-(1 + STRIKER_PUCK_RESTITUTION) * velAlongNormal) /
      (1 / puckMass + 1 / strikerMass);

    puck.vx += (impulseMag / puckMass) * nx;
    puck.vy += (impulseMag / puckMass) * ny;
  }

  // Add striker's directional momentum & extra dash slam impulse
  const isDashing = striker.dashTimer > 0;
  const transfer = isDashing ? 0.65 : 0.25;
  puck.vx += striker.vx * transfer;
  puck.vy += striker.vy * transfer;

  if (isDashing) {
    puck.vx += nx * 360;
    puck.vy += ny * 360;
    state.hitstopTimer = Math.max(state.hitstopTimer, 0.042);
  }

  // Clamp puck speed
  const speed = Math.hypot(puck.vx, puck.vy);
  if (speed > PUCK_MAX_SPEED) {
    const scale = PUCK_MAX_SPEED / speed;
    puck.vx *= scale;
    puck.vy *= scale;
  } else if (speed < 220) {
    // Guarantee lively tactile rebound when touched
    puck.vx += nx * 210;
    puck.vy += ny * 210;
  }

  const finalSpeed = Math.hypot(puck.vx, puck.vy);
  if (finalSpeed > state.topPuckSpeed) {
    state.topPuckSpeed = finalSpeed;
  }

  if (puck.lastTouchedBy !== striker.id) {
    state.rallyHits += 1;
    if (state.rallyHits > state.bestRally) {
      state.bestRally = state.rallyHits;
    }
    puck.lastTouchedBy = striker.id;
  }

  puck.hitFlash = 0.08;
  striker.hitFlash = 0.07;
  striker.squashX = 0.86;
  striker.squashY = 1.16;

  const intensity = Math.min(1, Math.max(0.2, finalSpeed / 1250));
  events.push({
    type: 'puck_hit',
    x: striker.x + nx * striker.radius,
    y: striker.y + ny * striker.radius,
    intensity,
    playerId: striker.id,
  });
}

function checkAndResolveGoal(
  state: SimulationState,
  events: SimEvent[],
): boolean {
  const { arena, puck } = state;
  const goalTop = (arena.height - arena.goalHeight) / 2;
  const goalBottom = (arena.height + arena.goalHeight) / 2;
  const insideGoalMouthY = puck.y > goalTop + puck.radius * 0.35 && puck.y < goalBottom - puck.radius * 0.35;

  if (!insideGoalMouthY) {
    return false;
  }

  if (puck.x < -puck.radius * 0.25) {
    // Player 2 scores in Left goal
    state.scores.p2 += 1;
    state.lastScorer = 2;
    state.hitstopTimer = 0.06;
    events.push({
      type: 'goal',
      x: 10,
      y: puck.y,
      intensity: 1,
      playerId: 2,
    });
    if (state.scores.p2 >= arena.winScore) {
      state.winner = 2;
      state.phase = 'gameover';
      events.push({
        type: 'victory',
        x: arena.width / 2,
        y: arena.height / 2,
        intensity: 1,
        playerId: 2,
      });
    } else {
      state.goalPauseTimer = GOAL_PAUSE_DURATION;
    }
    return true;
  }

  if (puck.x > arena.width + puck.radius * 0.25) {
    // Player 1 scores in Right goal
    state.scores.p1 += 1;
    state.lastScorer = 1;
    state.hitstopTimer = 0.06;
    events.push({
      type: 'goal',
      x: arena.width - 10,
      y: puck.y,
      intensity: 1,
      playerId: 1,
    });
    if (state.scores.p1 >= arena.winScore) {
      state.winner = 1;
      state.phase = 'gameover';
      events.push({
        type: 'victory',
        x: arena.width / 2,
        y: arena.height / 2,
        intensity: 1,
        playerId: 1,
      });
    } else {
      state.goalPauseTimer = GOAL_PAUSE_DURATION;
    }
    return true;
  }

  return false;
}

function resolvePuckWalls(
  puck: PuckState,
  arena: ArenaConfig,
  events: SimEvent[],
): void {
  const goalTop = (arena.height - arena.goalHeight) / 2;
  const goalBottom = (arena.height + arena.goalHeight) / 2;
  const inGoalLane = puck.y > goalTop + puck.radius * 0.35 && puck.y < goalBottom - puck.radius * 0.35;

  // Top and bottom rails
  if (puck.y < puck.radius) {
    puck.y = puck.radius;
    if (puck.vy < 0) {
      puck.vy = -puck.vy * RAIL_RESTITUTION;
      events.push({
        type: 'rail_hit',
        x: puck.x,
        y: 0,
        intensity: Math.min(1, Math.abs(puck.vy) / 900),
      });
    }
  } else if (puck.y > arena.height - puck.radius) {
    puck.y = arena.height - puck.radius;
    if (puck.vy > 0) {
      puck.vy = -puck.vy * RAIL_RESTITUTION;
      events.push({
        type: 'rail_hit',
        x: puck.x,
        y: arena.height,
        intensity: Math.min(1, Math.abs(puck.vy) / 900),
      });
    }
  }

  // Left and right rails (outside goal mouth)
  if (!inGoalLane) {
    if (puck.x < puck.radius) {
      puck.x = puck.radius;
      if (puck.vx < 0) {
        puck.vx = -puck.vx * RAIL_RESTITUTION;
        events.push({
          type: 'rail_hit',
          x: 0,
          y: puck.y,
          intensity: Math.min(1, Math.abs(puck.vx) / 900),
        });
      }
    } else if (puck.x > arena.width - puck.radius) {
      puck.x = arena.width - puck.radius;
      if (puck.vx > 0) {
        puck.vx = -puck.vx * RAIL_RESTITUTION;
        events.push({
          type: 'rail_hit',
          x: arena.width,
          y: puck.y,
          intensity: Math.min(1, Math.abs(puck.vx) / 900),
        });
      }
    }
  }

  // Goal posts (4 rounded post circles at goal mouth edges for crisp post ricochets)
  const posts = [
    { x: 0, y: goalTop },
    { x: 0, y: goalBottom },
    { x: arena.width, y: goalTop },
    { x: arena.width, y: goalBottom },
  ];
  const postRadius = 10;
  for (const post of posts) {
    const dx = puck.x - post.x;
    const dy = puck.y - post.y;
    const dist = Math.hypot(dx, dy);
    const minDist = puck.radius + postRadius;
    if (dist < minDist && dist > 0.0001) {
      const nx = dx / dist;
      const ny = dy / dist;
      puck.x = post.x + nx * minDist;
      puck.y = post.y + ny * minDist;
      const vDotN = puck.vx * nx + puck.vy * ny;
      if (vDotN < 0) {
        puck.vx -= (1 + RAIL_RESTITUTION) * vDotN * nx;
        puck.vy -= (1 + RAIL_RESTITUTION) * vDotN * ny;
        events.push({
          type: 'rail_hit',
          x: post.x,
          y: post.y,
          intensity: Math.min(1, Math.hypot(puck.vx, puck.vy) / 900),
        });
      }
    }
  }

  if (clampToRoundedCorners(puck, arena, RAIL_RESTITUTION)) {
    events.push({
      type: 'rail_hit',
      x: puck.x,
      y: puck.y,
      intensity: Math.min(1, Math.hypot(puck.vx, puck.vy) / 900),
    });
  }
}

export function applyPowerUp(
  striker: StrikerState,
  type: PowerUpType,
): void {
  if (type === 'speed') {
    striker.speedBoostTimer = SPEED_BOOST_DURATION;
  } else {
    striker.sizeBoostTimer = SIZE_BOOST_DURATION;
    striker.squashX = 1.22;
    striker.squashY = 1.22;
  }
}

export function spawnRandomPowerUpOrb(
  state: SimulationState,
  rng: () => number = Math.random,
): PowerUpOrb | null {
  if (state.orbs.length >= ORB_MAX_ACTIVE) {
    return null;
  }
  const { arena } = state;
  const type: PowerUpType = rng() < 0.5 ? 'speed' : 'size';

  // Pick a reachable position inside either P1 or P2's field zone, away from corners & center puck
  const onLeftHalf = rng() < 0.5;
  const minX = onLeftHalf ? 150 : arena.width / 2 + 80;
  const maxX = onLeftHalf ? arena.width / 2 - 80 : arena.width - 150;
  const minY = 105;
  const maxY = arena.height - 105;

  let x = minX + rng() * (maxX - minX);
  let y = minY + rng() * (maxY - minY);

  // Nudge away from strikers if spawning right on top of one
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const d1 = Math.hypot(x - state.p1.x, y - state.p1.y);
    const d2 = Math.hypot(x - state.p2.x, y - state.p2.y);
    if (d1 > state.p1.radius + ORB_RADIUS + 36 && d2 > state.p2.radius + ORB_RADIUS + 36) {
      break;
    }
    x = minX + rng() * (maxX - minX);
    y = minY + rng() * (maxY - minY);
  }

  const orb: PowerUpOrb = {
    id: state.nextOrbId,
    x,
    y,
    radius: ORB_RADIUS,
    type,
    age: 0,
    ttl: ORB_TTL,
  };
  state.nextOrbId += 1;
  state.orbs.push(orb);
  return orb;
}

function updateAndCollectOrbs(
  state: SimulationState,
  dt: number,
  events: SimEvent[],
  rng: () => number,
): void {
  state.orbSpawnTimer -= dt;
  if (state.orbSpawnTimer <= 0) {
    state.orbSpawnTimer = ORB_SPAWN_MIN + rng() * (ORB_SPAWN_MAX - ORB_SPAWN_MIN);
    const spawned = spawnRandomPowerUpOrb(state, rng);
    if (spawned) {
      events.push({
        type: 'powerup_spawn',
        x: spawned.x,
        y: spawned.y,
        intensity: 0.5,
        powerUpType: spawned.type,
      });
    }
  }

  for (let i = state.orbs.length - 1; i >= 0; i -= 1) {
    const orb = state.orbs[i];
    orb.age += dt;
    orb.ttl -= dt;

    if (orb.ttl <= 0) {
      state.orbs.splice(i, 1);
      continue;
    }

    let collector: StrikerState | null = null;
    if (Math.hypot(state.p1.x - orb.x, state.p1.y - orb.y) <= state.p1.radius + orb.radius) {
      collector = state.p1;
    } else if (Math.hypot(state.p2.x - orb.x, state.p2.y - orb.y) <= state.p2.radius + orb.radius) {
      collector = state.p2;
    } else if (
      state.puck.lastTouchedBy !== null &&
      Math.hypot(state.puck.x - orb.x, state.puck.y - orb.y) <= state.puck.radius + orb.radius
    ) {
      collector = state.puck.lastTouchedBy === 1 ? state.p1 : state.p2;
    }

    if (collector) {
      applyPowerUp(collector, orb.type);
      events.push({
        type: 'powerup_collect',
        x: orb.x,
        y: orb.y,
        intensity: 0.9,
        playerId: collector.id,
        powerUpType: orb.type,
      });
      state.orbs.splice(i, 1);
    }
  }
}

export function stepSimulation(
  state: SimulationState,
  rawInputs: SimInputs,
  rawDt: number,
  rng: () => number = Math.random,
): SimEvent[] {
  const dt = Math.min(Math.max(rawDt, 0), 0.05);
  const events: SimEvent[] = [];

  if (state.phase !== 'playing') {
    return events;
  }

  // Hitstop freezes simulation physics briefly on heavy impact while hit flashes tick down
  if (state.hitstopTimer > 0) {
    state.hitstopTimer = Math.max(0, state.hitstopTimer - dt);
    state.puck.hitFlash = Math.max(0, state.puck.hitFlash - dt);
    state.p1.hitFlash = Math.max(0, state.p1.hitFlash - dt);
    state.p2.hitFlash = Math.max(0, state.p2.hitFlash - dt);
    return events;
  }

  state.elapsedSeconds += dt;

  // Goal celebration pause before resetting to faceoff
  if (state.goalPauseTimer > 0) {
    state.goalPauseTimer = Math.max(0, state.goalPauseTimer - dt);
    if (state.goalPauseTimer === 0) {
      resetPositionsForFaceoff(state);
    }
    return events;
  }

  updateAndCollectOrbs(state, dt, events, rng);

  const p2Input = state.mode === '1p_bot' ? computeBotInput(state) : rawInputs.p2;
  const subDt = dt / SUBSTEPS;

  for (let step = 0; step < SUBSTEPS; step += 1) {
    const p1StepInput: PlayerInput =
      step === 0 ? rawInputs.p1 : { ...rawInputs.p1, dashJustPressed: false };
    const p2StepInput: PlayerInput =
      step === 0 ? p2Input : { ...p2Input, dashJustPressed: false };

    updateStriker(state.p1, p1StepInput, state.arena, subDt, events);
    updateStriker(state.p2, p2StepInput, state.arena, subDt, events);

    // Move puck
    state.puck.hitFlash = Math.max(0, state.puck.hitFlash - subDt);
    state.puck.x += state.puck.vx * subDt;
    state.puck.y += state.puck.vy * subDt;

    const puckFriction = Math.exp(-PUCK_FRICTION * subDt);
    state.puck.vx *= puckFriction;
    state.puck.vy *= puckFriction;

    if (Math.hypot(state.puck.vx, state.puck.vy) < PUCK_MIN_REST_SPEED) {
      state.puck.vx = 0;
      state.puck.vy = 0;
    }

    resolveStrikerPuckCollision(state.p1, state.puck, state, events);
    resolveStrikerPuckCollision(state.p2, state.puck, state, events);

    if (checkAndResolveGoal(state, events)) {
      break;
    }

    resolvePuckWalls(state.puck, state.arena, events);
  }

  return events;
}
