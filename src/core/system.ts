import type { RealWeather } from './realWeather';

/**
 * What the computer is doing, as far as the animals care, plus the focus (Pomodoro) timer.
 * Computed in the main process, mirrored in AppState.
 */
export interface SystemStatus {
  /** Running on battery (laptop unplugged). */
  onBattery: boolean;
  /** CPU has been very busy for a while (games, builds…): animals keep quiet. */
  busy: boolean;
  /** Night hours (23:00–07:00 local): animals get sleepy. */
  night: boolean;
  /** Sound is playing on the speakers (only the level is read, nothing is recorded). */
  music: boolean;
  /** The Windows session is locked (or the PC is going to sleep): everything rests. */
  locked: boolean;
  /** Real weather in the chosen city (null = off or unknown). */
  weather: RealWeather | null;
}
export const IDLE_SYSTEM: SystemStatus = {
  onBattery: false,
  busy: false,
  night: false,
  music: false,
  locked: false,
  weather: null,
};

export interface FocusState {
  phase: 'off' | 'focus' | 'break';
  /** ms timestamp when the current phase ends (null when off). */
  endsAt: number | null;
  /** Completed focus rounds today (this session). */
  rounds: number;
}
export const FOCUS_OFF: FocusState = { phase: 'off', endsAt: null, rounds: 0 };

export function isNight(d: Date, from = 23, to = 7): boolean {
  const h = d.getHours();
  if (from === to) return false;
  return from > to ? h >= from || h < to : h >= from && h < to;
}

/** Busy detection with hysteresis: on after `n` hot samples, off after `n` cool ones. */
export function nextBusy(busy: boolean, recent: readonly number[], n = 3): boolean {
  const last = recent.slice(-n);
  if (last.length < n) return busy;
  if (!busy && last.every((u) => u >= 0.85)) return true;
  if (busy && last.every((u) => u < 0.6)) return false;
  return busy;
}

/** "24:05" for the time left until `endsAt`. */
export function clock(endsAt: number, now = Date.now()): string {
  const s = Math.max(0, Math.round((endsAt - now) / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/**
 * Music detection from speaker peak levels sampled every 250 ms: on once most of the last two
 * seconds were audible (a single beep does not count), off after three quiet seconds.
 */
export function nextPlaying(playing: boolean, peaks: readonly number[]): boolean {
  if (!playing) {
    const last = peaks.slice(-8);
    return last.length === 8 && last.filter((p) => p > 0.02).length >= 6;
  }
  const last = peaks.slice(-12);
  return !(last.length === 12 && last.every((p) => p < 0.01));
}
