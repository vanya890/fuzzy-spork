const DEFAULT_AUDIO_CONTEXT = globalThis.AudioContext ?? globalThis.webkitAudioContext;

const PRESETS = Object.freeze({
  laser: Object.freeze([
    Object.freeze({ type: "square", start: 760, end: 240, duration: 0.095, volume: 0.16, delay: 0 }),
  ]),
  explosion: Object.freeze([
    Object.freeze({ type: "sawtooth", start: 155, end: 42, duration: 0.26, volume: 0.2, delay: 0 }),
    Object.freeze({ type: "triangle", start: 410, end: 95, duration: 0.17, volume: 0.09, delay: 0.025 }),
  ]),
  damage: Object.freeze([
    Object.freeze({ type: "triangle", start: 270, end: 82, duration: 0.19, volume: 0.17, delay: 0 }),
  ]),
  gameOver: Object.freeze([
    Object.freeze({ type: "triangle", start: 392, end: 260, duration: 0.24, volume: 0.12, delay: 0 }),
    Object.freeze({ type: "triangle", start: 294, end: 174, duration: 0.28, volume: 0.12, delay: 0.22 }),
    Object.freeze({ type: "triangle", start: 196, end: 66, duration: 0.42, volume: 0.14, delay: 0.48 }),
  ]),
});

/**
 * Creates a tiny, asset-free sound bus for arcade game events.
 *
 * Call unlock() from the first user gesture before playing sounds. Browsers
 * commonly suspend AudioContext creation until a gesture has occurred.
 * When Web Audio is unavailable or blocked, every effect safely becomes a
 * no-op and gameplay can continue.
 *
 * @param {{ AudioContextCtor?: typeof AudioContext | null, muted?: boolean, masterVolume?: number }} options
 */
export function createAudioBus({
  AudioContextCtor = DEFAULT_AUDIO_CONTEXT,
  muted = false,
  masterVolume = 0.28,
} = {}) {
  const volume = Number.isFinite(masterVolume)
    ? Math.min(1, Math.max(0, masterVolume))
    : 0.28;

  let context = null;
  let masterGain = null;
  let isMuted = Boolean(muted);
  let isUnlocked = false;
  let disposed = false;

  function ensureContext() {
    if (disposed || typeof AudioContextCtor !== "function") {
      return null;
    }

    if (context) {
      return context;
    }

    try {
      context = new AudioContextCtor();
      masterGain = context.createGain();
      masterGain.gain.value = isMuted ? 0 : volume;
      masterGain.connect(context.destination);
      return context;
    } catch {
      context = null;
      masterGain = null;
      return null;
    }
  }

  async function unlock() {
    const audioContext = ensureContext();
    if (!audioContext) {
      return false;
    }

    try {
      if (audioContext.state === "suspended") {
        await audioContext.resume();
      }

      isUnlocked = audioContext.state === "running";
      return isUnlocked;
    } catch {
      isUnlocked = false;
      return false;
    }
  }

  function playPreset(name) {
    if (disposed || isMuted || !isUnlocked || !context || !masterGain) {
      return false;
    }

    const notes = PRESETS[name];
    if (!notes) {
      return false;
    }

    try {
      const now = context.currentTime;
      for (const note of notes) {
        const startAt = now + note.delay;
        const endAt = startAt + note.duration;
        const oscillator = context.createOscillator();
        const envelope = context.createGain();

        oscillator.type = note.type;
        oscillator.frequency.setValueAtTime(note.start, startAt);
        oscillator.frequency.exponentialRampToValueAtTime(note.end, endAt);

        envelope.gain.setValueAtTime(0.0001, startAt);
        envelope.gain.linearRampToValueAtTime(
          note.volume,
          startAt + Math.min(0.012, note.duration / 4),
        );
        envelope.gain.exponentialRampToValueAtTime(0.0001, endAt);

        oscillator.connect(envelope);
        envelope.connect(masterGain);
        oscillator.onended = () => {
          oscillator.disconnect();
          envelope.disconnect();
        };
        oscillator.start(startAt);
        oscillator.stop(endAt + 0.02);
      }

      return true;
    } catch {
      return false;
    }
  }

  function setMuted(nextMuted) {
    isMuted = Boolean(nextMuted);

    if (masterGain && context) {
      const nextVolume = isMuted ? 0 : volume;
      if (typeof masterGain.gain.setTargetAtTime === "function") {
        masterGain.gain.setTargetAtTime(nextVolume, context.currentTime, 0.015);
      } else {
        masterGain.gain.value = nextVolume;
      }
    }

    return isMuted;
  }

  async function dispose() {
    if (disposed) {
      return;
    }

    disposed = true;
    isUnlocked = false;

    const closingContext = context;
    context = null;
    masterGain = null;

    if (closingContext && typeof closingContext.close === "function") {
      try {
        await closingContext.close();
      } catch {
        // Audio cleanup must never interrupt the game lifecycle.
      }
    }
  }

  return Object.freeze({
    unlock,
    laser: () => playPreset("laser"),
    explosion: () => playPreset("explosion"),
    damage: () => playPreset("damage"),
    gameOver: () => playPreset("gameOver"),
    setMuted,
    isMuted: () => isMuted,
    dispose,
  });
}
