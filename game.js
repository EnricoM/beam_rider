import { LANES, MAX_LIVES, newGame, move, shoot, update } from './simulation.mjs';
import { createSound } from './sound.mjs';

const canvas = document.querySelector('#game');
const ctx = canvas.getContext('2d');
const elements = Object.fromEntries(
  ['overlay', 'overlay-kicker', 'overlay-title', 'overlay-text', 'start', 'pause', 'restart',
    'score', 'wave', 'lives', 'beacons', 'meter', 'sector', 'status', 'left', 'right', 'fire',
    'mobile-score', 'mobile-wave', 'mobile-lives', 'mobile-pause', 'sound']
    .map(id => [id, document.getElementById(id)])
);
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
let state = newGame();
let mode = 'ready';
let frame = 0;
let lastTime = 0;
let held = new Set();
let moveCooldown = 0;
let audioGeneration = 0;
const sound = createSound(() => {
  syncSound();
  say('Sound unavailable. You can continue playing.');
});

function say(message) {
  elements.status.textContent = message;
}

function syncSound() {
  elements.sound.setAttribute('aria-pressed', String(sound.enabled && !sound.unavailable));
  elements.sound.disabled = sound.unavailable;
  elements.sound.querySelector('span').textContent = sound.unavailable ? 'Unavailable' : sound.enabled ? 'On' : 'Off';
}

function activateSound(effect) {
  const generation = ++audioGeneration;
  sound.activate().then(ready => {
    if (ready && generation === audioGeneration && mode === 'playing' && !document.hidden) sound.play(effect);
  });
}

function fire() {
  if (shoot(state)) sound.play('shot');
}

function sync() {
  elements.score.textContent = String(state.score).padStart(6, '0');
  elements.wave.textContent = String(state.wave).padStart(2, '0');
  elements.sector.textContent = String(state.wave).padStart(2, '0');
  elements.lives.textContent = `${state.lives} / ${MAX_LIVES}`;
  elements['mobile-score'].textContent = elements.score.textContent;
  elements['mobile-wave'].textContent = elements.wave.textContent;
  elements['mobile-lives'].textContent = state.lives;
  elements.beacons.textContent = state.beacons;
  elements.meter.style.width = `${Math.min(100, state.beacons * 10)}%`;
  elements.pause.disabled = mode !== 'playing' && mode !== 'paused';
  elements['mobile-pause'].disabled = elements.pause.disabled;
  elements.restart.disabled = mode === 'ready';
  elements.pause.textContent = mode === 'paused' ? 'Resume ▶' : 'Pause Ⅱ';
  elements['mobile-pause'].textContent = mode === 'paused' ? 'Resume' : 'Pause';
}

function showOverlay(kicker, title, text, button) {
  elements['overlay-kicker'].textContent = kicker;
  elements['overlay-title'].textContent = title;
  elements['overlay-text'].textContent = text;
  elements.start.firstChild.textContent = `${button} `;
  elements.overlay.hidden = false;
}

function start() {
  sound.stop();
  if (mode === 'ready' || mode === 'over') state = newGame();
  mode = 'playing';
  held.clear();
  moveCooldown = 0;
  lastTime = 0;
  elements.overlay.hidden = true;
  sync();
  say(`Wave ${state.wave}. Run started.`);
  activateSound('launch');
  cancelAnimationFrame(frame);
  frame = requestAnimationFrame(loop);
}

function pause() {
  if (mode !== 'playing') return;
  audioGeneration++;
  sound.stop();
  mode = 'paused';
  held.clear();
  cancelAnimationFrame(frame);
  showOverlay('Transmission held', 'Paused', 'Take your time. The channel will be here when you return.', 'Resume run');
  sync();
  draw();
  say('Game paused.');
}

function restart() {
  cancelAnimationFrame(frame);
  state = newGame();
  mode = 'ready';
  start();
}

function loop(time) {
  if (mode !== 'playing') return;
  const dt = lastTime ? Math.min((time - lastTime) / 1000, 0.05) : 0;
  lastTime = time;
  moveCooldown -= dt;
  if (moveCooldown <= 0 && (held.has('left') || held.has('right'))) {
    const direction = Number(held.has('right')) - Number(held.has('left'));
    if (direction) {
      move(state, direction);
      moveCooldown = 0.17;
    }
  }
  if (held.has('fire')) fire();
  for (const event of update(state, dt)) {
    if (event.type === 'hit') sound.play('hit');
    if (event.type === 'wave') { sound.play('wave'); say(`Wave ${event.wave}.`); }
    if (event.type === 'beacon') { sound.play('beacon'); say(`Beacon recovered. Score ${state.score}.`); }
    if (event.type === 'damage') { sound.play('damage'); say(`Hull hit. ${event.lives} lives remaining.`); }
    if (event.type === 'gameover') {
      mode = 'over';
      audioGeneration++;
      sound.stop();
      sound.play('gameover');
      held.clear();
      showOverlay('Transmission ended', 'Run complete', `You scored ${state.score} points and recovered ${state.beacons} beacons.`, 'Play again');
      say(`Run complete. Score ${state.score}. Wave ${state.wave}.`);
    }
  }
  sync();
  draw();
  if (mode === 'playing') frame = requestAnimationFrame(loop);
}

function point(lane, z) {
  const depth = Math.max(0, Math.min(1, z));
  const perspective = 0.10 + depth * 0.9;
  return {
    x: 360 + (lane - 2) * 134 * perspective,
    y: 170 + Math.pow(depth, 1.36) * 515,
    scale: perspective,
  };
}

function line(x1, y1, x2, y2, color, width = 1) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

function polygon(points, fill, stroke, width = 2) {
  ctx.beginPath();
  ctx.moveTo(points[0][0], points[0][1]);
  for (const p of points.slice(1)) ctx.lineTo(p[0], p[1]);
  ctx.closePath();
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = width; ctx.stroke(); }
}

function drawBeacon(x, y, size, alpha = 1) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(x, y);
  polygon([[0, -size], [size * .72, 0], [0, size], [-size * .72, 0]], '#423e34', '#e3c88a', 2);
  line(-size * 1.2, 0, size * 1.2, 0, '#e3c88a', 1.5);
  line(0, -size * 1.25, 0, size * 1.25, '#e3c88a', 1.5);
  ctx.restore();
}

function draw() {
  const w = canvas.width, h = canvas.height;
  const gradient = ctx.createLinearGradient(0, 0, 0, h);
  gradient.addColorStop(0, '#0b3441');
  gradient.addColorStop(.42, '#092a36');
  gradient.addColorStop(1, '#061923');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#b2dddd';
  for (let i = 0; i < 35; i++) {
    const x = (i * 197 + 41) % w;
    const y = (i * 71 + 17) % 210;
    ctx.globalAlpha = .15 + (i % 3) * .1;
    ctx.fillRect(x, y, i % 7 === 0 ? 2 : 1, i % 7 === 0 ? 2 : 1);
  }
  ctx.globalAlpha = 1;
  const drift = reducedMotion.matches ? 0 : state.elapsed;
  ctx.strokeStyle = '#759c9a';
  ctx.globalAlpha = .25;
  ctx.lineWidth = 1;
  for (const radius of [28, 48, 69]) {
    ctx.beginPath(); ctx.arc(360, 165, radius, Math.PI * 1.05, Math.PI * 1.95); ctx.stroke();
  }
  ctx.globalAlpha = 1;
  drawBeacon(360, 165, 12, .95);
  line(0, 206, 720, 206, '#60878a55');
  polygon([[0, 225], [95, 205], [171, 224], [224, 214], [300, 228], [420, 228], [488, 211], [548, 220], [622, 204], [720, 225], [720, 292], [0, 292]], '#123b46', null);
  polygon([[0, 267], [98, 239], [159, 251], [235, 232], [297, 248], [360, 230], [426, 250], [486, 232], [557, 252], [623, 238], [720, 265], [720, 315], [0, 315]], '#0b2f3b', null);
  polygon([[331, 181], [389, 181], [720, 760], [0, 760]], '#0b3541', '#456f77', 2);
  for (let i = -0.5; i <= 4.5; i++) {
    const a = point(i, 0), b = point(i, 1.13);
    line(a.x, a.y, b.x, 760, i === -.5 || i === 4.5 ? '#91c4c0aa' : '#7fbfc05e', i === -.5 || i === 4.5 ? 2 : 1);
  }
  for (let i = 0; i < 9; i++) {
    const z = ((i / 9 + drift * .045) % 1);
    const left = point(-.5, z), right = point(4.5, z);
    line(left.x, left.y, right.x, right.y, '#7bc5c42c', 1);
  }
  const objects = [...state.entities].sort((a, b) => a.z - b.z);
  for (const entity of objects) {
    const p = point(entity.lane, entity.z);
    const s = 8 + p.scale * 21;
    ctx.save(); ctx.translate(p.x, p.y);
    if (entity.type === 'enemy') {
      polygon([[0, -s], [s * .9, -s * .2], [s * .7, s * .55], [0, s], [-s * .7, s * .55], [-s * .9, -s * .2]], '#652f32', '#ef9782', 2);
      line(-s * .5, 0, s * .5, 0, '#ffd1ae', 2);
    } else if (entity.type === 'skater') {
      polygon([[0, -s], [s * 1.15, 0], [s * .5, s * .25], [0, s], [-s * .5, s * .25], [-s * 1.15, 0]], '#653a38', '#ffe1b9', 2);
      line(-s * .35, -s * .2, s * .35, s * .2, '#ffe1b9', 2);
      line(-s * .35, s * .2, s * .35, -s * .2, '#ffe1b9', 2);
      if (entity.targetLane !== undefined) {
        const direction = entity.targetLane - entity.lane;
        const y = -s * 1.4;
        line(-direction * s * .5, y, direction * s * .8, y, '#ffe1b9', 2);
        line(direction * s * .8, y, direction * s * .35, y - s * .35, '#ffe1b9', 2);
        line(direction * s * .8, y, direction * s * .35, y + s * .35, '#ffe1b9', 2);
      }
    } else if (entity.type === 'hazard') {
      polygon([[0, -s], [s * .8, s * .65], [s * .28, s], [-s * .85, s * .6]], '#2b5961', '#b9e8e1', 2);
      line(0, -s, -s * .15, s * .65, '#b9e8e1', 1);
    }
    ctx.restore();
    if (entity.type === 'beacon') drawBeacon(p.x, p.y, s * .8);
  }
  for (const shot of state.shots) {
    const p = point(shot.lane, shot.z);
    line(p.x, p.y - 7 - 14 * p.scale, p.x, p.y + 7 + 14 * p.scale, '#e2f9e9', 2 + p.scale * 3);
  }
  const player = point(state.lane, 1);
  ctx.save(); ctx.translate(player.x, player.y);
  if (state.invulnerable > 0) {
    ctx.strokeStyle = '#e3c88a'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(0, 0, 34, 0, Math.PI * 2); ctx.stroke();
  }
  polygon([[0, -27], [24, 19], [9, 14], [0, 23], [-9, 14], [-24, 19]], '#b6e4da', '#e4fff5', 2);
  polygon([[0, -18], [6, 8], [0, 12], [-6, 8]], '#1a5961', null);
  line(-15, 23, -8, 28, '#d7a975', 2);
  line(15, 23, 8, 28, '#d7a975', 2);
  ctx.restore();
  ctx.fillStyle = '#a1cdca';
  ctx.font = '10px monospace';
  ctx.fillText('N', 25, 32);
  ctx.fillText('◦  74° 18′', 42, 32);
  ctx.textAlign = 'right';
  ctx.fillText('SIGNAL / ACTIVE', 695, 32);
  ctx.textAlign = 'left';
}

elements.start.addEventListener('click', start);
elements.pause.addEventListener('click', () => mode === 'playing' ? pause() : start());
elements['mobile-pause'].addEventListener('click', () => mode === 'playing' ? pause() : start());
elements.restart.addEventListener('click', restart);
elements.sound.addEventListener('click', () => {
  sound.setEnabled(!sound.enabled);
  audioGeneration++;
  syncSound();
  if (sound.enabled && mode === 'playing') activateSound('beacon');
});

const keyActions = { ArrowLeft: 'left', a: 'left', A: 'left', ArrowRight: 'right', d: 'right', D: 'right', ' ': 'fire' };
window.addEventListener('keydown', event => {
  if (event.key === ' ' && event.target instanceof HTMLElement && event.target.closest('button')) return;
  if ((event.key === 'p' || event.key === 'P') && !event.repeat) {
    if (mode === 'playing') pause();
    else if (mode === 'paused') start();
    return;
  }
  const action = keyActions[event.key];
  if (!action || mode !== 'playing') return;
  event.preventDefault();
  held.add(action);
});
window.addEventListener('keyup', event => {
  const action = keyActions[event.key];
  if (action) held.delete(action);
});
window.addEventListener('blur', () => { held.clear(); });
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    audioGeneration++;
    sound.stop();
    pause();
  }
});

for (const action of ['left', 'right', 'fire']) {
  const button = elements[action];
  button.addEventListener('pointerdown', event => {
    if (mode !== 'playing') return;
    event.preventDefault();
    button.setPointerCapture(event.pointerId);
    held.add(action);
  });
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    button.addEventListener(name, () => held.delete(action));
  }
  button.addEventListener('click', event => {
    if (event.detail !== 0 || mode !== 'playing') return;
    if (action === 'fire') fire();
    else move(state, action === 'left' ? -1 : 1);
    draw();
  });
}
reducedMotion.addEventListener('change', draw);
sync();
syncSound();
draw();
