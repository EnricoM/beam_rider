import test from 'node:test';
import assert from 'node:assert/strict';
import { createSound } from '../sound.mjs';

function setup() {
  const storage = new Map();
  const contexts = [];
  globalThis.localStorage = {
    getItem: key => storage.get(key) ?? null,
    setItem: (key, value) => storage.set(key, value),
  };
  class FakeContext {
    constructor() { this.state = 'suspended'; this.currentTime = 1; this.nodes = []; contexts.push(this); }
    resume() { this.state = 'running'; return Promise.resolve(); }
    createOscillator() {
      const node = {
        frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {} },
        connect() {}, disconnect() {}, addEventListener() {},
        start() { this.started = true; },
        stop() { this.stops = (this.stops || 0) + 1; },
      };
      this.nodes.push(node);
      return node;
    }
    createGain() {
      return { gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {}, disconnect() {} };
    }
  }
  globalThis.window = { AudioContext: FakeContext };
  return { contexts, storage };
}

test('audio initializes on activation and mute stops playing and queued tones', async () => {
  const { contexts, storage } = setup();
  const sound = createSound();
  sound.play('launch');
  assert.equal(contexts.length, 0);
  assert.equal(await sound.activate(), true);
  sound.play('launch');
  assert.equal(contexts[0].nodes.length, 2);
  assert.ok(contexts[0].nodes.every(node => node.started));
  sound.setEnabled(false);
  assert.ok(contexts[0].nodes.every(node => node.stops === 2));
  assert.equal(storage.get('signal-drift-sound'), 'off');
  sound.play('shot');
  assert.equal(contexts[0].nodes.length, 2);
  assert.equal(await sound.activate(), false);
  assert.equal(createSound().enabled, false);
});

test('shots are rate limited and stop silences active tones', async () => {
  const { contexts } = setup();
  const sound = createSound();
  await sound.activate();
  sound.play('shot');
  sound.play('shot');
  assert.equal(contexts[0].nodes.length, 1);
  contexts[0].currentTime += .31;
  sound.play('shot');
  assert.equal(contexts[0].nodes.length, 2);
  sound.stop();
  assert.ok(contexts[0].nodes.every(node => node.stops === 2));
});

test('unsupported audio leaves the game silent without constructing a context', async () => {
  setup();
  globalThis.window = {};
  const sound = createSound();
  assert.equal(sound.unavailable, true);
  assert.equal(await sound.activate(), false);
  assert.doesNotThrow(() => sound.play('shot'));
});

test('storage denial does not prevent sound or toggling', async () => {
  setup();
  globalThis.localStorage = {
    getItem() { throw new Error('Storage blocked'); },
    setItem() { throw new Error('Storage blocked'); },
  };
  const warn = console.warn;
  console.warn = () => {};
  try {
    const sound = createSound();
    assert.equal(await sound.activate(), true);
    sound.setEnabled(false);
    assert.equal(sound.enabled, false);
  } finally {
    console.warn = warn;
  }
});

test('audio activation failures are reported without breaking play', async () => {
  setup();
  window.AudioContext = class {
    resume() { return Promise.reject(new Error('Audio blocked')); }
  };
  let reported = false;
  const warn = console.warn;
  console.warn = () => {};
  try {
    const sound = createSound(() => { reported = true; });
    assert.equal(await sound.activate(), false);
    assert.equal(sound.unavailable, true);
    assert.equal(reported, true);
    assert.doesNotThrow(() => sound.play('shot'));
  } finally {
    console.warn = warn;
  }
});
