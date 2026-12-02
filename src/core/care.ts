/**
 * Care: each animal has three needs, 0..100 (100 = all good).
 *   hunger    fullness, drops over time, feeding fills it
 *   happiness drops slowly, petting and playing raise it; drops faster when hungry
 *   energy    drops while awake, sleeping restores it
 * Pure functions; the main process ticks them and persists the result.
 */
export interface Needs {
  hunger: number;
  happiness: number;
  energy: number;
}

export const FULL_NEEDS: Needs = { hunger: 80, happiness: 80, energy: 90 };

/** Points per hour. */
const RATE = { hunger: -10, happiness: -6, energy: -9, sleep: 40 };
/** Offline time counts at most this much, so a pet left for a week is not miserable. */
export const MAX_OFFLINE_H = 6;

export const CARE_ACTIONS = ['feed', 'play', 'pet'] as const;
export type CareAction = (typeof CARE_ACTIONS)[number];

const clamp = (v: number): number => Math.max(0, Math.min(100, v));
const round = (n: Needs): Needs => ({
  hunger: Math.round(clamp(n.hunger) * 10) / 10,
  happiness: Math.round(clamp(n.happiness) * 10) / 10,
  energy: Math.round(clamp(n.energy) * 10) / 10,
});

/** Needs after `hours` have passed; `sleeping` restores energy instead of draining it. */
export function decay(n: Needs, hours: number, sleeping = false): Needs {
  const h = Math.max(0, hours);
  const hungry = n.hunger < 25 ? 2 : 1;
  return round({
    hunger: n.hunger + RATE.hunger * h,
    happiness: n.happiness + RATE.happiness * hungry * h,
    energy: n.energy + (sleeping ? RATE.sleep : RATE.energy) * h,
  });
}

export function applyAction(n: Needs, action: CareAction): Needs {
  switch (action) {
    case 'feed':
      return round({ ...n, hunger: n.hunger + 35, happiness: n.happiness + 4 });
    case 'play':
      return round({
        ...n,
        happiness: n.happiness + 18,
        energy: n.energy - 8,
        hunger: n.hunger - 3,
      });
    case 'pet':
      return round({ ...n, happiness: n.happiness + 4 });
  }
}

/** What the animal "says" in its speech bubble, most urgent first; null when content. */
export type Mood = 'hungry' | 'tired' | 'sad' | null;
export function moodOf(n: Needs): Mood {
  if (n.hunger < 25) return 'hungry';
  if (n.energy < 20) return 'tired';
  if (n.happiness < 25) return 'sad';
  return null;
}

/** Darker shade of a #rrggbb colour (used for custom colours: fur → fur shade). */
export function shade(hex: string, k: number): string {
  const n = parseInt(hex.slice(1, 7), 16);
  const f = (c: number): string =>
    Math.max(0, Math.min(255, Math.round(c * k)))
      .toString(16)
      .padStart(2, '0');
  return `#${f((n >> 16) & 255)}${f((n >> 8) & 255)}${f(n & 255)}`;
}
