/**
 * Tiny synthesized sound effects (Web Audio, no audio files, nothing recorded or sent anywhere).
 * Off by default (`prefs.sounds`); every sound is short and quiet.
 */
export type SoundKind = 'pet' | 'jump' | 'eat' | 'bell';

interface Voice {
  /** Base pitch in Hz. */
  f: number;
  wave: OscillatorType;
}

const VOICES: Record<string, Voice> = {
  cat: { f: 760, wave: 'triangle' },
  dog: { f: 330, wave: 'sawtooth' },
  mouse: { f: 1500, wave: 'sine' },
  bird: { f: 2000, wave: 'sine' },
  owl: { f: 520, wave: 'sine' },
  duck: { f: 450, wave: 'square' },
  chicken: { f: 900, wave: 'square' },
  frog: { f: 260, wave: 'square' },
  dragon: { f: 150, wave: 'sawtooth' },
  bear: { f: 200, wave: 'sawtooth' },
  horse: { f: 420, wave: 'sawtooth' },
  penguin: { f: 560, wave: 'square' },
};
const DEFAULT_VOICE: Voice = { f: 640, wave: 'triangle' };
const GAIN = 0.07;

let ctx: AudioContext | null = null;
const lastAt = new Map<SoundKind, number>();

function context(): AudioContext | null {
  try {
    ctx ??= new AudioContext();
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

function tone(
  c: AudioContext,
  wave: OscillatorType,
  from: number,
  to: number,
  start: number,
  length: number,
  gain = GAIN,
): void {
  const osc = c.createOscillator();
  const amp = c.createGain();
  const filter = c.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 4200;
  osc.type = wave;
  osc.frequency.setValueAtTime(from, start);
  osc.frequency.exponentialRampToValueAtTime(Math.max(to, 20), start + length);
  amp.gain.setValueAtTime(0.0001, start);
  amp.gain.exponentialRampToValueAtTime(gain, start + 0.012);
  amp.gain.exponentialRampToValueAtTime(0.0001, start + length);
  osc.connect(filter).connect(amp).connect(c.destination);
  osc.start(start);
  osc.stop(start + length + 0.02);
}

/** Plays one sound for an animal of `species`. Quick repeats of the same sound are skipped. */
export function playSound(kind: SoundKind, species: string): void {
  const now = performance.now();
  if (now - (lastAt.get(kind) ?? -1e9) < 180) return;
  lastAt.set(kind, now);
  const c = context();
  if (!c) return;
  const v = VOICES[species] ?? DEFAULT_VOICE;
  const t = c.currentTime + 0.01;
  switch (kind) {
    case 'pet':
      tone(c, v.wave, v.f, v.f * 1.5, t, 0.11);
      tone(c, v.wave, v.f * 1.25, v.f * 1.9, t + 0.13, 0.15);
      break;
    case 'jump':
      tone(c, v.wave, v.f * 0.7, v.f * 1.4, t, 0.14, GAIN * 0.8);
      break;
    case 'eat':
      for (let i = 0; i < 3; i++) tone(c, 'square', 220, 90, t + i * 0.2, 0.09, GAIN * 0.9);
      break;
    case 'bell':
      tone(c, 'sine', 880, 880, t, 0.6, GAIN * 1.2);
      tone(c, 'sine', 1320, 1320, t, 0.45, GAIN * 0.7);
      break;
  }
}
