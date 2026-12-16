const STORAGE_KEY = 'signal-drift-sound';

const effects = {
  launch: [[330, 660, .16, 0, 'triangle'], [660, 880, .13, .12, 'square']],
  shot: [[760, 420, .075, 0, 'square']],
  hit: [[310, 110, .13, 0, 'square']],
  beacon: [[480, 720, .13, 0, 'triangle'], [720, 1050, .17, .11, 'triangle']],
  damage: [[170, 55, .28, 0, 'sawtooth']],
  wave: [[260, 390, .14, 0, 'triangle'], [390, 590, .21, .13, 'triangle']],
  gameover: [[290, 180, .2, 0, 'triangle'], [180, 90, .32, .2, 'triangle']],
};

export function createSound(onUnavailable = () => {}) {
  let enabled = true;
  try {
    enabled = localStorage.getItem(STORAGE_KEY) !== 'off';
  } catch (error) {
    console.warn('Sound preference could not be read:', error);
  }
  const AudioContext = window.AudioContext || window.webkitAudioContext;
  let context;
  let unavailable = !AudioContext;
  const active = new Set();
  let lastShot = -Infinity;

  function stop() {
    for (const oscillator of active) oscillator.stop();
    active.clear();
  }

  function setEnabled(value) {
    enabled = value;
    if (!enabled) stop();
    try {
      localStorage.setItem(STORAGE_KEY, enabled ? 'on' : 'off');
    } catch (error) {
      console.warn('Sound preference could not be saved:', error);
    }
  }

  function activate() {
    if (!enabled || unavailable) return Promise.resolve(false);
    try {
      if (!context) context = new AudioContext();
      return context.resume().then(() => context.state === 'running').catch(error => {
        console.warn('Audio could not be started:', error);
        unavailable = true;
        onUnavailable();
        return false;
      });
    } catch (error) {
      console.warn('Audio is unavailable:', error);
      unavailable = true;
      onUnavailable();
      return Promise.resolve(false);
    }
  }

  function play(name) {
    if (!enabled || unavailable || !context || context.state !== 'running') return;
    if (name === 'shot' && context.currentTime - lastShot < .3) return;
    if (name === 'shot') lastShot = context.currentTime;
    for (const [from, to, duration, delay, wave] of effects[name]) {
      const start = context.currentTime + delay;
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = wave;
      oscillator.frequency.setValueAtTime(from, start);
      oscillator.frequency.exponentialRampToValueAtTime(to, start + duration);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(name === 'shot' ? .025 : .045, start + .008);
      gain.gain.exponentialRampToValueAtTime(.0001, start + duration);
      oscillator.connect(gain);
      gain.connect(context.destination);
      active.add(oscillator);
      oscillator.addEventListener('ended', () => {
        active.delete(oscillator);
        oscillator.disconnect();
        gain.disconnect();
      }, { once: true });
      oscillator.start(start);
      oscillator.stop(start + duration + .01);
    }
  }

  return {
    get enabled() { return enabled; },
    get unavailable() { return unavailable; },
    activate, play, setEnabled, stop,
  };
}
