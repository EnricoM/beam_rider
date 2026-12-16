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

test('skaters appear only from wave two and show a target before switching once', () => {
  const firstWave = quietGame();
  firstWave.spawnIn = 0;
  update(firstWave, .01, () => .5);
  assert.equal(firstWave.entities[0].type, 'enemy');

  const state = quietGame();
  state.wave = 2;
  state.spawnIn = 0;
  const rolls = [.5, .5, .1, .1, .5];
  update(state, .01, () => rolls.shift() ?? .5);
  const skater = state.entities[0];
  assert.equal(skater.type, 'skater');
  assert.equal(skater.lane, 2);
  assert.equal(skater.targetLane, 1);
  skater.z = .54;
  update(state, .05);
  assert.equal(skater.lane, 2);
  update(state, .05);
  assert.equal(skater.lane, 1);
  assert.equal(skater.targetLane, undefined);
  update(state, .1);
  assert.equal(skater.lane, 1);
});

test('shots and collisions use a skater’s current displayed lane', () => {
  const state = quietGame();
  const skater = { type: 'skater', lane: 2, targetLane: 1, z: .6 };
  state.entities.push(skater);
  state.shots.push({ lane: 2, z: .7 });
  update(state, .15);
  assert.equal(skater.lane, 1);
  assert.equal(state.score, 0);
  state.shots.push({ lane: 1, z: .85 });
  assert.ok(update(state, .2).some(event => event.type === 'hit'));
  assert.equal(state.score, 100);

  state.entities.push({ type: 'skater', lane: 2, targetLane: 1, z: .95 });
  state.lane = 2;
  update(state, .2);
  assert.equal(state.lives, 3);
  state.entities.push({ type: 'skater', lane: 2, targetLane: 1, z: .95 });
  state.lane = 1;
  update(state, .2);
  assert.equal(state.lives, 2);
});
