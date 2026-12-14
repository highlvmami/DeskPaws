/**
 * Small pure helpers for the "life on the desktop" features: special days, the typing level
 * and the long-work break counter. No I/O, so they are easy to test.
 */

export type SpecialDay =
  | 'newYear'
  | 'valentine'
  | 'children'
  | 'republic'
  | 'halloween'
  | 'ramadan'
  | 'sacrifice'
  | 'birthday';

/** Religious holidays move every year (Diyanet calendar; later years are estimates). */
const FEASTS: Record<number, { ramadan: [number, number]; sacrifice: [number, number] }> = {
  2026: { ramadan: [3, 20], sacrifice: [5, 27] },
  2027: { ramadan: [3, 9], sacrifice: [5, 16] },
  2028: { ramadan: [2, 26], sacrifice: [5, 5] },
  2029: { ramadan: [2, 14], sacrifice: [4, 24] },
  2030: { ramadan: [2, 4], sacrifice: [4, 13] },
};

const md = (d: Date): number => (d.getMonth() + 1) * 100 + d.getDate();

/** `birthday` is "YYYY-MM-DD", "MM-DD" or empty (only month and day matter). */
export function specialDay(d: Date, birthday = ''): SpecialDay | null {
  const k = md(d);
  if (birthday && /^(\d{4}-)?\d{2}-\d{2}$/.test(birthday)) {
    const [m, day] = birthday.slice(-5).split('-').map(Number) as [number, number];
    if (k === m * 100 + day) return 'birthday';
  }
  if (k === 1231 || k === 101) return 'newYear';
  if (k === 214) return 'valentine';
  if (k === 423) return 'children';
  if (k === 1029) return 'republic';
  if (k === 1031) return 'halloween';
  const f = FEASTS[d.getFullYear()];
  if (f) {
    const inFeast = ([m, day]: [number, number], days: number): boolean => {
      const start = new Date(d.getFullYear(), m - 1, day).getTime();
      const t = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
      return t >= start && t < start + days * 86_400_000;
    };
    if (inFeast(f.ramadan, 3)) return 'ramadan';
    if (inFeast(f.sacrifice, 4)) return 'sacrifice';
  }
  return null;
}

/**
 * Typing level from recent keyboard-only input events (timestamps in ms): 0 = not typing,
 * 1 = typing, 2 = typing fast. Only counts are used; no key is ever known.
 */
export function typingLevel(events: readonly number[], now: number, windowMs = 3000): 0 | 1 | 2 {
  const n = events.filter((t) => now - t <= windowMs).length;
  const perSec = n / (windowMs / 1000);
  return perSec >= 5 ? 2 : perSec >= 1.5 ? 1 : 0;
}

/**
 * Minutes of uninterrupted work. A pause of `restMin` minutes or more (no input) resets it.
 * Returns the new count; `remind` is true once when `every` is reached.
 */
export function workMinutes(
  current: number,
  idleSec: number,
  every: number,
  restMin = 5,
): { minutes: number; remind: boolean } {
  if (idleSec >= restMin * 60) return { minutes: 0, remind: false };
  const minutes = current + 1;
  if (every > 0 && minutes >= every) return { minutes: 0, remind: true };
  return { minutes, remind: false };
}
