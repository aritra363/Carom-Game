import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createInitialState,
  DEFAULT_ARENA,
  resetPositionsForFaceoff,
  SIZE_BOOST_DURATION,
  spawnRandomPowerUpOrb,
  SPEED_BOOST_DURATION,
  stepSimulation,
} from './engine';
import { SimInputs } from './types';

const IDLE_INPUTS: SimInputs = {
  p1: { moveX: 0, moveY: 0, dashJustPressed: false },
  p2: { moveX: 0, moveY: 0, dashJustPressed: false },
};

test('initial state spawns strikers in separate halves and puck at center', () => {
  const state = createInitialState('2p', 'playing');
  assert.equal(state.scores.p1, 0);
  assert.equal(state.scores.p2, 0);
  assert.equal(state.puck.x, DEFAULT_ARENA.width / 2);
  assert.equal(state.puck.y, DEFAULT_ARENA.height / 2);
  assert.ok(state.p1.x < DEFAULT_ARENA.width / 2);
  assert.ok(state.p2.x > DEFAULT_ARENA.width / 2);
});

test('game survives first few seconds without input safely', () => {
  const state = createInitialState('2p', 'playing');
  for (let i = 0; i < 180; i += 1) {
    const events = stepSimulation(state, IDLE_INPUTS, 1 / 60);
    assert.equal(events.length, 0);
  }
  assert.equal(state.phase, 'playing');
  assert.equal(state.scores.p1, 0);
  assert.equal(state.scores.p2, 0);
});

test('two players move simultaneously in opposite directions and stay clamped to halves', () => {
  const state = createInitialState('2p', 'playing');
  const startP1X = state.p1.x;
  const startP2X = state.p2.x;

  const bothMoveTowardCenter: SimInputs = {
    p1: { moveX: 1, moveY: 0, dashJustPressed: false },
    p2: { moveX: -1, moveY: 0, dashJustPressed: false },
  };

  for (let i = 0; i < 90; i += 1) {
    stepSimulation(state, bothMoveTowardCenter, 1 / 60);
  }

  assert.ok(state.p1.x > startP1X);
  assert.ok(state.p2.x < startP2X);
  assert.ok(state.p1.x <= DEFAULT_ARENA.width / 2 - state.p1.radius);
  assert.ok(state.p2.x >= DEFAULT_ARENA.width / 2 + state.p2.radius);
});

test('dash triggers burst speed, cooldown, and emits dash events for both players', () => {
  const state = createInitialState('2p', 'playing');
  const dashInputs: SimInputs = {
    p1: { moveX: 1, moveY: 0, dashJustPressed: true },
    p2: { moveX: -1, moveY: 0, dashJustPressed: true },
  };

  const events = stepSimulation(state, dashInputs, 1 / 60);
  const dashEvents = events.filter((e) => e.type === 'dash');
  assert.equal(dashEvents.length, 2);
  assert.ok(state.p1.dashCooldown > 0);
  assert.ok(state.p2.dashCooldown > 0);
  assert.ok(state.p1.vx > 1000);
  assert.ok(state.p2.vx < -1000);
});

test('striker-puck collision transfers momentum and emits puck_hit event', () => {
  const state = createInitialState('2p', 'playing');
  state.p1.x = state.puck.x - state.p1.radius - state.puck.radius + 4;
  state.p1.y = state.puck.y;
  state.p1.vx = 500;

  const events = stepSimulation(state, {
    p1: { moveX: 1, moveY: 0, dashJustPressed: false },
    p2: { moveX: 0, moveY: 0, dashJustPressed: false },
  }, 1 / 60);

  assert.ok(events.some((e) => e.type === 'puck_hit'));
  assert.ok(state.puck.vx > 200);
  assert.equal(state.puck.lastTouchedBy, 1);
});

test('scoring in right goal increments P1 score and triggers victory at winScore', () => {
  const state = createInitialState('2p', 'playing');
  state.scores.p1 = state.arena.winScore - 1;
  state.puck.x = state.arena.width + state.puck.radius;
  state.puck.y = state.arena.height / 2;
  state.puck.vx = 400;

  const events = stepSimulation(state, IDLE_INPUTS, 1 / 60);

  assert.equal(state.scores.p1, state.arena.winScore);
  assert.equal(state.winner, 1);
  assert.equal(state.phase, 'gameover');
  assert.ok(events.some((e) => e.type === 'goal'));
  assert.ok(events.some((e) => e.type === 'victory'));
});

test('scoring before winScore pauses briefly then resets to faceoff', () => {
  const state = createInitialState('2p', 'playing');
  state.puck.x = -state.puck.radius;
  state.puck.y = state.arena.height / 2;
  state.puck.vx = -400;

  const goalEvents = stepSimulation(state, IDLE_INPUTS, 1 / 60);
  assert.ok(goalEvents.some((e) => e.type === 'goal'));
  assert.equal(state.scores.p2, 1);
  assert.equal(state.phase, 'playing');
  assert.ok(state.goalPauseTimer > 0);

  // Advance past goal pause
  for (let i = 0; i < 60; i += 1) {
    stepSimulation(state, IDLE_INPUTS, 1 / 60);
  }
  assert.equal(state.goalPauseTimer, 0);
  assert.equal(state.puck.x, DEFAULT_ARENA.width / 2);
  assert.equal(state.puck.y, DEFAULT_ARENA.height / 2);

  // Manual faceoff reset sanity check
  state.puck.x = 100;
  resetPositionsForFaceoff(state);
  assert.equal(state.puck.x, DEFAULT_ARENA.width / 2);
});

test('power-up orb spawns automatically after initial delay and picks speed or size type', () => {
  const state = createInitialState('2p', 'playing');
  state.orbSpawnTimer = 0.02;

  // rng returning 0.2 picks 'speed' (< 0.5) and left half (< 0.5)
  const spawnEvents = stepSimulation(state, IDLE_INPUTS, 1 / 30, () => 0.2);
  assert.equal(state.orbs.length, 1);
  assert.equal(state.orbs[0].type, 'speed');
  assert.ok(spawnEvents.some((e) => e.type === 'powerup_spawn' && e.powerUpType === 'speed'));

  // Spawn second orb with rng returning 0.8 -> 'size' on right half
  const second = spawnRandomPowerUpOrb(state, () => 0.8);
  assert.ok(second !== null);
  assert.equal(second.type, 'size');
  assert.ok(second.x > DEFAULT_ARENA.width / 2);

  // Max 2 active orbs enforced
  const third = spawnRandomPowerUpOrb(state, () => 0.5);
  assert.equal(third, null);
});

test('collecting a speed orb increases striker max speed temporarily and expires cleanly', () => {
  const state = createInitialState('2p', 'playing');
  state.orbs.push({
    id: 99,
    x: state.p1.x + 20,
    y: state.p1.y,
    radius: 18,
    type: 'speed',
    age: 0,
    ttl: 10,
  });

  const collectEvents = stepSimulation(state, IDLE_INPUTS, 1 / 60);
  assert.equal(state.orbs.length, 0);
  assert.ok(state.p1.speedBoostTimer > 0);
  assert.ok(
    collectEvents.some(
      (e) => e.type === 'powerup_collect' && e.playerId === 1 && e.powerUpType === 'speed',
    ),
  );

  // Accelerate upward with speed boost (20 frames keeps striker well inside arena) -> exceeds normal 533 steady-state speed
  for (let i = 0; i < 20; i += 1) {
    stepSimulation(
      state,
      { p1: { moveX: 0, moveY: -1, dashJustPressed: false }, p2: IDLE_INPUTS.p2 },
      1 / 60,
    );
  }
  assert.ok(Math.abs(state.p1.vy) > 740);

  // Advance past SPEED_BOOST_DURATION -> timer expires and speed settles back to normal
  const stepsToExpire = Math.ceil(SPEED_BOOST_DURATION * 60);
  for (let i = 0; i < stepsToExpire; i += 1) {
    stepSimulation(
      state,
      { p1: { moveX: 0, moveY: 1, dashJustPressed: false }, p2: IDLE_INPUTS.p2 },
      1 / 60,
    );
  }
  assert.equal(state.p1.speedBoostTimer, 0);
  // Accelerate again after boost expired -> stays at normal steady-state cap (~533)
  state.p1.y = 340;
  state.p1.vy = 0;
  for (let i = 0; i < 30; i += 1) {
    stepSimulation(
      state,
      { p1: { moveX: 0, moveY: -1, dashJustPressed: false }, p2: IDLE_INPUTS.p2 },
      1 / 60,
    );
  }
  assert.ok(Math.abs(state.p1.vy) < 560);
});

test('collecting a size orb enlarges paddle radius, stays clamped to half, and reverts on expiry', () => {
  const state = createInitialState('2p', 'playing');
  state.p2.x = DEFAULT_ARENA.width / 2 + state.p2.baseRadius + 6;
  state.orbs.push({
    id: 100,
    x: state.p2.x,
    y: state.p2.y,
    radius: 18,
    type: 'size',
    age: 0,
    ttl: 10,
  });

  const collectEvents = stepSimulation(state, IDLE_INPUTS, 1 / 60);
  assert.ok(
    collectEvents.some(
      (e) => e.type === 'powerup_collect' && e.playerId === 2 && e.powerUpType === 'size',
    ),
  );

  // Step 30 frames so radius lerps up toward ~56
  for (let i = 0; i < 30; i += 1) {
    stepSimulation(state, IDLE_INPUTS, 1 / 60);
  }
  assert.ok(state.p2.radius > 50);
  assert.ok(state.p2.x >= DEFAULT_ARENA.width / 2 + state.p2.radius);

  // Advance past SIZE_BOOST_DURATION + settle frames -> reverts back to baseRadius (38)
  const stepsToRevert = Math.ceil((SIZE_BOOST_DURATION + 1.0) * 60);
  for (let i = 0; i < stepsToRevert; i += 1) {
    stepSimulation(state, IDLE_INPUTS, 1 / 60);
  }
  assert.equal(state.p2.sizeBoostTimer, 0);
  assert.equal(state.p2.radius, state.p2.baseRadius);
});

test('puck passing through orb awards power-up to last player who touched the puck', () => {
  const state = createInitialState('2p', 'playing');
  state.puck.lastTouchedBy = 1;
  state.puck.x = 760;
  state.puck.y = 340;
  state.orbs.push({
    id: 101,
    x: 765,
    y: 340,
    radius: 18,
    type: 'size',
    age: 0,
    ttl: 10,
  });

  const events = stepSimulation(state, IDLE_INPUTS, 1 / 60);
  assert.equal(state.orbs.length, 0);
  assert.ok(state.p1.sizeBoostTimer > 0);
  assert.ok(
    events.some(
      (e) => e.type === 'powerup_collect' && e.playerId === 1 && e.powerUpType === 'size',
    ),
  );
});

