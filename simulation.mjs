export const LANES = 5;
export const MAX_LIVES = 3;
const WAVE_DURATION = 22;

export function newGame() {
  return {
    lane: 2, lives: MAX_LIVES, score: 0, wave: 1, beacons: 0,
    elapsed: 0, waveElapsed: 0, spawnIn: 1.4, beaconIn: 8,
    shotCooldown: 0, invulnerable: 0, entities: [], shots: [],
    over: false,
  };
}

export function move(state, direction) {
  if (!state.over) state.lane = Math.max(0, Math.min(LANES - 1, state.lane + direction));
}

export function shoot(state) {
  if (state.over || state.shotCooldown > 0) return false;
  state.shots.push({ lane: state.lane, z: 0.94 });
  state.shotCooldown = 0.23;
  return true;
}

export function update(state, dt, random = Math.random) {
  const events = [];
  if (state.over || dt <= 0) return events;
  state.elapsed += dt;
  state.waveElapsed += dt;
  state.spawnIn -= dt;
  state.beaconIn -= dt;
  state.shotCooldown = Math.max(0, state.shotCooldown - dt);
  state.invulnerable = Math.max(0, state.invulnerable - dt);

  if (state.waveElapsed >= WAVE_DURATION) {
    state.waveElapsed -= WAVE_DURATION;
    state.wave += 1;
    events.push({ type: 'wave', wave: state.wave });
  }
  if (state.spawnIn <= 0) {
    const type = random() < 0.27 ? 'hazard' : 'enemy';
    state.entities.push({ type, lane: Math.floor(random() * LANES), z: 0 });
    state.spawnIn += Math.max(0.55, 1.45 - (state.wave - 1) * 0.09) * (0.8 + random() * 0.4);
  }
  if (state.beaconIn <= 0) {
    state.entities.push({ type: 'beacon', lane: Math.floor(random() * LANES), z: 0 });
    state.beaconIn += 9 + random() * 4;
  }

  const speed = Math.min(0.25, 0.115 + (state.wave - 1) * 0.009);
  for (const entity of state.entities) {
    entity.previousZ = entity.z;
    entity.z += speed * dt * (entity.type === 'hazard' ? 0.82 : 1);
  }
  for (const shot of state.shots) {
    const previousZ = shot.z;
    shot.z -= 1.05 * dt;
    const target = state.entities
      .filter(entity => entity.type === 'enemy' && !entity.removed && entity.lane === shot.lane &&
        previousZ >= entity.previousZ && shot.z <= entity.z)
      .sort((a, b) => b.z - a.z)[0];
    if (target) {
      target.removed = true;
      shot.removed = true;
      state.score += 100;
      events.push({ type: 'hit' });
    }
  }
  for (const entity of state.entities) {
    if (entity.removed || entity.z < 0.96) continue;
    entity.removed = true;
    if (entity.lane !== state.lane) continue;
    if (entity.type === 'beacon') {
      state.beacons += 1;
      state.score += 250;
      events.push({ type: 'beacon' });
    } else if (state.invulnerable <= 0) {
      state.lives -= 1;
      state.invulnerable = 1.4;
      events.push({ type: 'damage', lives: state.lives });
      if (state.lives <= 0) {
        state.over = true;
        events.push({ type: 'gameover' });
      }
    }
  }
  state.entities = state.entities.filter(entity => !entity.removed);
  state.shots = state.shots.filter(shot => !shot.removed && shot.z > 0);
  return events;
}
