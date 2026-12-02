// Sunnybrook Garden — audio.js
// All sound is synthesized with the Web Audio API — no audio files.
// Short blips for each garden action, plus a soft morning chord when a
// new day begins. Created lazily on the first user gesture so browsers
// allow it; silent when muted.

/** Create the sound board. `muted` is read live from the game state. */
export function createAudio(getMuted) {
  let context = null;

  function ensureContext() {
    if (context) return context;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return null;
      context = new AudioContext();
    } catch {
      return null;
    }
    return context;
  }

  /** One short tone: frequency, seconds, shape and volume. */
  function tone(freq, seconds, type, volume, when = 0) {
    if (getMuted()) return;
    const ctx = ensureContext();
    if (!ctx) return;
    try {
      if (ctx.state === 'suspended') void ctx.resume();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(volume, ctx.currentTime + when);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + when + seconds);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + when);
      osc.stop(ctx.currentTime + when + seconds + 0.02);
    } catch {
      // Audio is decoration: a failure never breaks the game.
    }
  }

  /** A soft filtered noise burst, for digging and splashing. */
  function noise(seconds, volume, lowFreq) {
    if (getMuted()) return;
    const ctx = ensureContext();
    if (!ctx) return;
    try {
      if (ctx.state === 'suspended') void ctx.resume();
      const length = Math.floor(ctx.sampleRate * seconds);
      const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = lowFreq;
      const gain = ctx.createGain();
      gain.gain.value = volume;
      source.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      source.start();
    } catch {
      // Ignore audio failures.
    }
  }

  return {
    /** Unlock audio on the first click or keypress. */
    unlock() {
      ensureContext();
    },
    till() { noise(0.12, 0.25, 500); tone(140, 0.08, 'triangle', 0.12); },
    plant() { tone(520, 0.09, 'sine', 0.16); tone(780, 0.12, 'sine', 0.12, 0.07); },
    water() { noise(0.35, 0.2, 1400); tone(660, 0.1, 'sine', 0.08, 0.05); },
    harvest() { tone(880, 0.1, 'triangle', 0.16); tone(1174, 0.16, 'triangle', 0.14, 0.08); },
    weed() { noise(0.1, 0.2, 900); tone(300, 0.08, 'square', 0.06); },
    coin() { tone(1320, 0.09, 'sine', 0.14); tone(1760, 0.18, 'sine', 0.12, 0.07); },
    error() { tone(180, 0.14, 'square', 0.07); },
    click() { tone(700, 0.05, 'sine', 0.1); },
    /** Three-note morning chord when a new day begins. */
    morning() {
      tone(523, 0.25, 'sine', 0.1);
      tone(659, 0.25, 'sine', 0.1, 0.1);
      tone(784, 0.35, 'sine', 0.1, 0.2);
    },
    /** Little fanfare when the festival goal is reached. */
    fanfare() {
      [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.3, 'triangle', 0.14, i * 0.11));
    },
  };
}
