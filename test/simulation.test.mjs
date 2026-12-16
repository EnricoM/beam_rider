import test from 'node:test';
import assert from 'node:assert/strict';
import { LANES, newGame, move, shoot, update } from '../simulation.mjs';

function quietGame() {
  const state = newGame();
  state.spawnIn = 100;
  state.beaconIn = 100;
  return state;
}

test('movement stays within the corridor and stops after game over', () => {
  const state = quietGame();
  for (let i = 0; i < 10; i++) move(state, -1);
  assert.equal(state.lane, 0);
  for (let i = 0; i < 10; i++) move(state, 1);
  assert.equal(state.lane, LANES - 1);
  state.over = true;
  move(state, -1);
  assert.equal(state.lane, LANES - 1);
});

test('shots respect cooldown and hit the nearest enemy in their lane', () => {
  const state = quietGame();
  state.entities = [
    { type: 'enemy', lane: 2, z: 0.6 },
    { type: 'enemy', lane: 2, z: 0.8 },
    { type: 'enemy', lane: 1, z: 0.8 },
  ];
  assert.equal(shoot(state), true);
  assert.equal(shoot(state), false);
  assert.deepEqual(update(state, 0.2).map(event => event.type), ['hit']);
  assert.equal(state.score, 100);
  assert.equal(state.entities.length, 2);
  assert.ok(state.entities.some(entity => entity.lane === 2 && entity.z < 0.7));
});

test('beacons score, hazards damage, and invulnerability prevents repeated damage', () => {
  const state = quietGame();
  state.entities = [
    { type: 'beacon', lane: 2, z: 0.95 },
    { type: 'hazard', lane: 2, z: 0.95 },
    { type: 'enemy', lane: 2, z: 0.95 },
    { type: 'hazard', lane: 1, z: 0.95 },
  ];
  const events = update(state, 0.2);
  assert.deepEqual(events.map(event => event.type), ['beacon', 'damage']);
  assert.equal(state.score, 250);
  assert.equal(state.beacons, 1);
  assert.equal(state.lives, 2);
});

test('waves progress and lethal contact ends the run', () => {
  const state = quietGame();
  state.waveElapsed = 21.9;
  assert.deepEqual(update(state, 0.2).map(event => event.type), ['wave']);
  assert.equal(state.wave, 2);
  state.lives = 1;
  state.entities.push({ type: 'enemy', lane: state.lane, z: 0.95 });
  assert.deepEqual(update(state, 0.2).map(event => event.type), ['damage', 'gameover']);
  assert.equal(state.over, true);
  assert.equal(shoot(state), false);
  const elapsed = state.elapsed;
  update(state, 1);
  assert.equal(state.elapsed, elapsed);
});

test('spawns use supplied randomness and new games reset all progress', () => {
  const state = newGame();
  state.spawnIn = 0;
  state.beaconIn = 0;
  update(state, 0.01, () => 0);
  assert.deepEqual(state.entities.map(({ type, lane }) => [type, lane]), [['hazard', 0], ['beacon', 0]]);
  state.score = 500;
  state.lives = 1;
  assert.equal(newGame().score, 0);
  assert.equal(newGame().lives, 3);
});
