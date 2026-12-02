// Sunnybrook Garden — tiny WebAudio synth: every sound is an oscillator
// blip with its own pitch envelope. No audio files, nothing to load.

export function createAudio(isMuted) {
  let ctx = null;

  function context() {
    if (isMuted()) return null;
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try {
        ctx = new AC();
      } catch {
        return null;
      }
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  function tone(freq, duration, type = 'sine', volume = 0.15, delay = 0, slideTo = null) {
    const ac = context();
    if (!ac) return;
    const start = ac.currentTime + delay;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), start + duration);
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start(start);
    osc.stop(start + duration + 0.05);
  }

  return {
    unlock() {
      context();
    },
    till() {
      tone(140, 0.15, 'triangle', 0.25, 0, 90);
    },
    plant() {
      tone(300, 0.12, 'sine', 0.15, 0, 380);
    },
    water() {
      tone(800, 0.25, 'sine', 0.12, 0, 400);
    },
    harvest() {
      tone(520, 0.1, 'sine', 0.16);
      tone(780, 0.16, 'sine', 0.16, 0.09);
    },
    weed() {
      tone(200, 0.12, 'square', 0.1, 0, 150);
    },
    coin() {
      tone(900, 0.08, 'sine', 0.16);
      tone(1400, 0.14, 'sine', 0.16, 0.07);
    },
    click() {
      tone(600, 0.03, 'sine', 0.1);
    },
    error() {
      tone(160, 0.2, 'sawtooth', 0.12, 0, 120);
    },
    morning() {
      tone(392, 0.12, 'sine', 0.14);
      tone(523, 0.12, 'sine', 0.14, 0.1);
      tone(659, 0.2, 'sine', 0.14, 0.2);
    },
    fanfare() {
      tone(523, 0.14, 'triangle', 0.18);
      tone(659, 0.14, 'triangle', 0.18, 0.12);
      tone(784, 0.14, 'triangle', 0.18, 0.24);
      tone(1047, 0.3, 'triangle', 0.2, 0.36);
      tone(1319, 0.4, 'sine', 0.12, 0.36);
    },
  };
}
