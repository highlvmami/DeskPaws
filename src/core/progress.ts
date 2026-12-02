import type { Accessory } from './accessories';

/**
 * Points, statistics and achievements. Everything stays on this computer (settings.json).
 * Pure: the main process feeds events in and persists the result.
 */
export interface Stats {
  feeds: number;
  plays: number;
  pets: number;
  focusRounds: number;
  /** Minutes spent with at least one animal on the desktop. */
  minutes: number;
  adopted: number;
  /** Distinct species ever adopted. */
  species: string[];
  /** Most animals at once. */
  maxAnimals: number;
  water: number;
  customized: number;
}

export interface Progress {
  stats: Stats;
  points: number;
  /** Achievement id → unlock time (ms). */
  unlocked: Record<string, number>;
  owned: Accessory[];
}

export const EMPTY_STATS: Stats = {
  feeds: 0,
  plays: 0,
  pets: 0,
  focusRounds: 0,
  minutes: 0,
  adopted: 0,
  species: [],
  maxAnimals: 0,
  water: 0,
  customized: 0,
};
/** Free from the start. */
export const STARTER_ITEMS: Accessory[] = ['bow', 'flower'];
export const EMPTY_PROGRESS: Progress = {
  stats: EMPTY_STATS,
  points: 0,
  unlocked: {},
  owned: STARTER_ITEMS,
};

/** Shop prices (points). Seasonal items are free in their season. */
export const SHOP: { item: Exclude<Accessory, 'none'>; price: number; season?: number[] }[] = [
  { item: 'bow', price: 0 },
  { item: 'flower', price: 0 },
  { item: 'hat', price: 60 },
  { item: 'glasses', price: 90 },
  { item: 'crown', price: 250 },
  { item: 'santa', price: 40, season: [11, 0] },
];

export function priceOf(item: Accessory, month = new Date().getMonth()): number {
  const s = SHOP.find((x) => x.item === item);
  if (!s) return Infinity;
  return s.season?.includes(month) ? 0 : s.price;
}

export type ProgressEvent =
  | { type: 'feed' | 'play' | 'pet' | 'focus' | 'water' | 'customize' }
  | { type: 'minute'; animals: number }
  | { type: 'adopt'; species: string; animals: number };

const POINTS: Record<ProgressEvent['type'], number> = {
  feed: 2,
  play: 3,
  pet: 1,
  focus: 25,
  water: 2,
  customize: 0,
  minute: 0,
  adopt: 10,
};
const ACHIEVEMENT_POINTS = 50;

export interface Achievement {
  id: string;
  icon: string;
  target: number;
  value: (s: Stats) => number;
}

export const ACHIEVEMENTS: Achievement[] = [
  { id: 'firstFriend', icon: '🐾', target: 1, value: (s) => s.adopted },
  { id: 'fullHouse', icon: '🏠', target: 6, value: (s) => s.maxAnimals },
  { id: 'zoo', icon: '🦁', target: 5, value: (s) => s.species.length },
  { id: 'collector', icon: '📚', target: 10, value: (s) => s.species.length },
  { id: 'chef', icon: '🍳', target: 50, value: (s) => s.feeds },
  { id: 'bestFriend', icon: '💗', target: 100, value: (s) => s.pets },
  { id: 'playful', icon: '🎾', target: 30, value: (s) => s.plays },
  { id: 'focused', icon: '🎯', target: 1, value: (s) => s.focusRounds },
  { id: 'deepFocus', icon: '🧘', target: 20, value: (s) => s.focusRounds },
  { id: 'hydrated', icon: '💧', target: 10, value: (s) => s.water },
  { id: 'stylist', icon: '🎀', target: 5, value: (s) => s.customized },
  { id: 'firstHour', icon: '⏰', target: 60, value: (s) => s.minutes },
  { id: 'longFriends', icon: '🏅', target: 1200, value: (s) => s.minutes },
];

export function record(
  p: Progress,
  e: ProgressEvent,
  now = Date.now(),
): { progress: Progress; unlocked: Achievement[] } {
  const s: Stats = { ...p.stats };
  switch (e.type) {
    case 'feed':
      s.feeds++;
      break;
    case 'play':
      s.plays++;
      break;
    case 'pet':
      s.pets++;
      break;
    case 'focus':
      s.focusRounds++;
      break;
    case 'water':
      s.water++;
      break;
    case 'customize':
      s.customized++;
      break;
    case 'minute':
      if (e.animals > 0) s.minutes++;
      s.maxAnimals = Math.max(s.maxAnimals, e.animals);
      break;
    case 'adopt':
      s.adopted++;
      if (!s.species.includes(e.species)) s.species = [...s.species, e.species];
      s.maxAnimals = Math.max(s.maxAnimals, e.animals);
      break;
  }
  const unlocked = ACHIEVEMENTS.filter((a) => !p.unlocked[a.id] && a.value(s) >= a.target);
  const progress: Progress = {
    ...p,
    stats: s,
    points: p.points + POINTS[e.type] + unlocked.length * ACHIEVEMENT_POINTS,
    unlocked: { ...p.unlocked, ...Object.fromEntries(unlocked.map((a) => [a.id, now])) },
  };
  return { progress, unlocked };
}

export function buy(
  p: Progress,
  item: Accessory,
  month?: number,
): { ok: true; progress: Progress } | { ok: false; reason: 'owned' | 'points' | 'unknown' } {
  if (p.owned.includes(item)) return { ok: false, reason: 'owned' };
  const price = priceOf(item, month);
  if (!Number.isFinite(price)) return { ok: false, reason: 'unknown' };
  if (p.points < price) return { ok: false, reason: 'points' };
  return { ok: true, progress: { ...p, points: p.points - price, owned: [...p.owned, item] } };
}

/** Accepts whatever is stored; unknown or broken parts reset to empty. */
export function parseProgress(raw: unknown): Progress {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<Progress>;
  const st = (r.stats && typeof r.stats === 'object' ? r.stats : {}) as Partial<Stats>;
  const num = (v: unknown): number =>
    typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : 0;
  const stats = Object.fromEntries(
    Object.entries(EMPTY_STATS).map(([k, v]) => [
      k,
      Array.isArray(v)
        ? Array.isArray(st[k as keyof Stats])
          ? (st[k as keyof Stats] as unknown[]).filter((x) => typeof x === 'string')
          : []
        : num(st[k as keyof Stats]),
    ]),
  ) as unknown as Stats;
  const unlocked =
    r.unlocked && typeof r.unlocked === 'object'
      ? Object.fromEntries(Object.entries(r.unlocked).filter(([, v]) => typeof v === 'number'))
      : {};
  const owned = Array.isArray(r.owned)
    ? [...new Set([...STARTER_ITEMS, ...r.owned.filter((x) => SHOP.some((s) => s.item === x))])]
    : STARTER_ITEMS;
  return { stats, points: num(r.points), unlocked, owned: owned as Accessory[] };
}
