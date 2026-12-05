import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isValidRoomCode,
  normalizeRoomCode,
  sanitizePlayerInput,
} from './protocol.ts';
import { RoomManager } from './rooms.ts';

test('invite code normalization and validation accept 6-char codes and reject invalid inputs', () => {
  assert.equal(normalizeRoomCode(' k7m-9p2 '), 'K7M9P2');
  assert.equal(isValidRoomCode('K7M9P2'), true);
  assert.equal(isValidRoomCode('SHORT'), false);
  assert.equal(isValidRoomCode('0O1IL2'), false);
});

test('creating and joining a room transitions state to playing and rejects third player', () => {
  const manager = new RoomManager();
  const created = manager.createRoom(1000);
  assert.equal(created.ok, true);
  if (!created.ok) return;

  assert.equal(created.playerId, 1);
  assert.equal(isValidRoomCode(created.room.code), true);
  assert.equal(created.room.sim.phase, 'title');

  // Joining with lowercase + spaces works
  const joined = manager.joinRoom(` ${created.room.code.toLowerCase()} `, 1050);
  assert.equal(joined.ok, true);
  if (!joined.ok) return;

  assert.equal(joined.playerId, 2);
  assert.equal(joined.room.sim.phase, 'playing');

  // Third player rejected cleanly
  const third = manager.joinRoom(created.room.code, 1100);
  assert.equal(third.ok, false);
  if (!third.ok) {
    assert.match(third.error, /full/i);
  }
});

test('authoritative room simulation moves both online players simultaneously and sanitizes inputs', () => {
  const manager = new RoomManager();
  const created = manager.createRoom(1000);
  assert.equal(created.ok, true);
  if (!created.ok) return;

  const code = created.room.code;
  const joined = manager.joinRoom(code, 1020);
  assert.equal(joined.ok, true);

  const startP1X = created.room.sim.p1.x;
  const startP2X = created.room.sim.p2.x;

  // Send out-of-range inputs; server clamps to [-1, 1]
  manager.setPlayerInput(code, 1, { moveX: 99, moveY: 0, dashJustPressed: true }, 1030);
  manager.setPlayerInput(code, 2, { moveX: -99, moveY: 0, dashJustPressed: true }, 1030);

  const sanitized = sanitizePlayerInput({ moveX: 50, moveY: -50, dashJustPressed: 'yes' });
  assert.equal(sanitized.moveX, 1);
  assert.equal(sanitized.moveY, -1);
  assert.equal(sanitized.dashJustPressed, false);

  const updates = manager.stepActiveRooms(1 / 60, 1046);
  assert.equal(updates.length, 1);
  assert.ok(updates[0].state.p1.x > startP1X);
  assert.ok(updates[0].state.p2.x < startP2X);
  assert.equal(updates[0].events.filter((e) => e.type === 'dash').length, 2);
});

test('rematch resets scores and leaveRoom removes room cleanly', () => {
  const manager = new RoomManager();
  const created = manager.createRoom(1000);
  assert.equal(created.ok, true);
  if (!created.ok) return;
  const code = created.room.code;
  manager.joinRoom(code, 1010);

  created.room.sim.scores.p1 = 5;
  created.room.sim.phase = 'gameover';

  const rematch = manager.rematchRoom(code, 1020);
  assert.equal(rematch.ok, true);
  if (!rematch.ok) return;
  assert.equal(rematch.room.sim.scores.p1, 0);
  assert.equal(rematch.room.sim.phase, 'playing');

  const leave = manager.leaveRoom(code, 2);
  assert.equal(leave.remainingConnected, true);
  assert.equal(manager.getRoomCount(), 0);
});
