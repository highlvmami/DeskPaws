import type { Accessory } from './accessories';
import {
  countQuest,
  dayKey,
  EMPTY_GIFT,
  QUEST_KINDS,
  type Daily,
  type Gift,
  type Quest,
  type QuestKind,
} from './daily';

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
  photos: number;
  /** Daily gifts opened, and the longest run of days in a row. */
  gifts: number;
  bestStreak: number;
  quests: number;
  chases: number;
  tricks: number;
  climbs: number;
  todos: number;
  reminders: number;
  /** Minutes the animals danced to music. */
  dances: number;
  /** Files dropped on an animal. */
  drops: number;
  bought: number;
  /** Points ever earned. */
  earned: number;
}

export interface Progress {
  stats: Stats;
  points: number;
  /** Achievement id → unlock time (ms). */
  unlocked: Record<string, number>;
  owned: Accessory[];
  daily: Daily | null;
  gift: Gift;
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
  photos: 0,
  gifts: 0,
  bestStreak: 0,
  quests: 0,
  chases: 0,
  tricks: 0,
  climbs: 0,
  todos: 0,
  reminders: 0,
  dances: 0,
  drops: 0,
  bought: 0,
  earned: 0,
};
/** Free from the start. */
export const STARTER_ITEMS: Accessory[] = ['bow', 'flower'];
export const EMPTY_PROGRESS: Progress = {
  stats: EMPTY_STATS,
  points: 0,
  unlocked: {},
  owned: STARTER_ITEMS,
  daily: null,
  gift: EMPTY_GIFT,
};

/** Shop prices (points). Seasonal items are free in their season. */
export const SHOP: { item: Exclude<Accessory, 'none'>; price: number; season?: number[] }[] = [
  { item: 'bow', price: 0 },
  { item: 'flower', price: 0 },
  { item: 'hat', price: 60 },
  { item: 'glasses', price: 90 },
  { item: 'crown', price: 250 },
  { item: 'santa', price: 40, season: [11, 0] },
  { item: 'party', price: 80 },
  { item: 'cap', price: 70 },
  { item: 'bowtie', price: 100 },
  { item: 'scarf', price: 120 },
  { item: 'headphones', price: 150 },
  { item: 'pirate', price: 200 },
  { item: 'witch', price: 60, season: [9] },
  { item: 'halo', price: 400 },
];

export function priceOf(item: Accessory, month = new Date().getMonth()): number {
  const s = SHOP.find((x) => x.item === item);
  if (!s) return Infinity;
  return s.season?.includes(month) ? 0 : s.price;
}

/** Little things the overlay notices (counted for quests and achievements). */
export const FUN_EVENTS = ['chase', 'trick', 'climb', 'drop', 'dance'] as const;
export type FunEvent = (typeof FUN_EVENTS)[number];

export type ProgressEvent =
  | { type: 'feed' | 'play' | 'pet' | 'focus' | 'water' | 'customize' }
  | { type: 'photo' | 'todo' | 'reminder' | 'buy' }
  | { type: FunEvent }
  | { type: 'gift'; points: number; streak: number }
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
  photo: 5,
  todo: 5,
  reminder: 2,
  buy: 0,
  chase: 1,
  trick: 1,
  climb: 2,
  drop: 1,
  dance: 0,
  gift: 0,
};
const ACHIEVEMENT_POINTS = 50;

export interface Achievement {
  id: string;
  icon: string;
  target: number;
  value: (s: Stats) => number;
}

const tiers = (
  icon: string,
  value: (s: Stats) => number,
  list: [string, number][],
): Achievement[] => list.map(([id, target]) => ({ id, icon, target, value }));

/** Built-in species count (for "meet everyone"). */
export const SPECIES_TOTAL = 19;

export const ACHIEVEMENTS: Achievement[] = [
  ...tiers('🐾', (s) => s.adopted, [
    ['firstFriend', 1],
    ['adopter', 10],
    ['adopter2', 25],
  ]),
  ...tiers('🏠', (s) => s.maxAnimals, [
    ['pair', 2],
    ['fullHouse', 6],
  ]),
  ...tiers('🦁', (s) => s.species.length, [
    ['zoo', 5],
    ['collector', 10],
    ['allSpecies', SPECIES_TOTAL],
  ]),
  ...tiers('🍳', (s) => s.feeds, [
    ['snack', 10],
    ['chef', 50],
    ['gourmet', 200],
    ['feast', 1000],
  ]),
  ...tiers('💗', (s) => s.pets, [
    ['gentle', 10],
    ['bestFriend', 100],
    ['cuddler', 500],
    ['loveMachine', 2000],
  ]),
  ...tiers('🎾', (s) => s.plays, [
    ['playtime', 10],
    ['playful', 30],
    ['gamer', 150],
    ['champion', 500],
  ]),
  ...tiers('🎯', (s) => s.focusRounds, [
    ['focused', 1],
    ['focus5', 5],
    ['deepFocus', 20],
    ['focus100', 100],
  ]),
  ...tiers('⏰', (s) => s.minutes, [
    ['firstHour', 60],
    ['tenHours', 600],
    ['longFriends', 1200],
    ['hundredHours', 6000],
  ]),
  ...tiers('💧', (s) => s.water, [
    ['hydrated', 10],
    ['hydrated2', 50],
    ['hydrated3', 200],
  ]),
  ...tiers('🎀', (s) => s.customized, [
    ['stylist', 5],
    ['stylist2', 20],
  ]),
  ...tiers('📸', (s) => s.photos, [
    ['photographer', 1],
    ['photographer2', 10],
    ['photographer3', 50],
  ]),
  ...tiers('🎁', (s) => s.bestStreak, [
    ['streak3', 3],
    ['streak7', 7],
    ['streak30', 30],
    ['streak100', 100],
  ]),
  ...tiers('🎀', (s) => s.gifts, [
    ['gifts7', 7],
    ['gifts30', 30],
  ]),
  ...tiers('📜', (s) => s.quests, [
    ['quest1', 1],
    ['quest10', 10],
    ['quest50', 50],
    ['quest200', 200],
  ]),
  ...tiers('🖱️', (s) => s.chases, [
    ['chaser', 10],
    ['chaser2', 100],
  ]),
  ...tiers('✨', (s) => s.tricks, [
    ['tricks', 5],
    ['tricks2', 50],
  ]),
  ...tiers('🧗', (s) => s.climbs, [
    ['climber', 1],
    ['climber2', 25],
  ]),
  ...tiers('✅', (s) => s.todos, [
    ['todo1', 1],
    ['todo25', 25],
    ['todo100', 100],
  ]),
  ...tiers('🔔', (s) => s.reminders, [
    ['reminder1', 1],
    ['reminder20', 20],
  ]),
  ...tiers('🎵', (s) => s.dances, [
    ['dancer', 10],
    ['dancer2', 120],
  ]),
  ...tiers('📄', (s) => s.drops, [
    ['drop1', 1],
    ['drop25', 25],
  ]),
  ...tiers('🛍️', (s) => s.bought, [
    ['shopper', 1],
    ['shopper2', 5],
  ]),
  ...tiers('💰', (s) => s.earned, [
    ['rich', 1000],
    ['rich2', 5000],
    ['rich3', 20000],
  ]),
];

export function record(
  p: Progress,
  e: ProgressEvent,
  now = Date.now(),
): { progress: Progress; unlocked: Achievement[]; quests: Quest[] } {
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
    case 'photo':
      s.photos++;
      break;
    case 'todo':
      s.todos++;
      break;
    case 'reminder':
      s.reminders++;
      break;
    case 'buy':
      s.bought++;
      break;
    case 'chase':
      s.chases++;
      break;
    case 'trick':
      s.tricks++;
      break;
    case 'climb':
      s.climbs++;
      break;
    case 'drop':
      s.drops++;
      break;
    case 'dance':
      s.dances++;
      break;
    case 'gift':
      s.gifts++;
      s.bestStreak = Math.max(s.bestStreak, e.streak);
      break;
  }
  // Daily quests
  let daily = p.daily;
  let questPoints = 0;
  let quests: Quest[] = [];
  if ((QUEST_KINDS as readonly string[]).includes(e.type)) {
    const r = countQuest(p.daily, e.type as QuestKind, dayKey(new Date(now)));
    daily = r.daily;
    questPoints = r.points;
    quests = r.completed;
    s.quests += r.completed.length;
  }
  const unlocked: Achievement[] = [];
  let gained = POINTS[e.type] + (e.type === 'gift' ? e.points : 0) + questPoints;
  // Unlocking can earn points that unlock "rich" tiers, so loop until stable.
  for (;;) {
    s.earned = p.stats.earned + gained;
    const more = ACHIEVEMENTS.filter(
      (a) => !p.unlocked[a.id] && !unlocked.includes(a) && a.value(s) >= a.target,
    );
    if (!more.length) break;
    unlocked.push(...more);
    gained += more.length * ACHIEVEMENT_POINTS;
  }
  const progress: Progress = {
    ...p,
    stats: s,
    daily,
    points: p.points + gained,
    unlocked: { ...p.unlocked, ...Object.fromEntries(unlocked.map((a) => [a.id, now])) },
  };
  return { progress, unlocked, quests };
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
  return {
    stats,
    points: num(r.points),
    unlocked,
    owned: owned as Accessory[],
    daily: parseDaily(r.daily),
    gift: parseGift(r.gift),
  };
}

function parseDaily(raw: unknown): Daily | null {
  const d = raw as Partial<Daily> | null;
  if (!d || typeof d.date !== 'string' || !Array.isArray(d.quests)) return null;
  const quests = d.quests.filter(
    (q): q is Quest =>
      !!q &&
      (QUEST_KINDS as readonly string[]).includes(q.kind) &&
      typeof q.target === 'number' &&
      typeof q.reward === 'number' &&
      typeof q.done === 'boolean',
  );
  if (quests.length !== 3) return null;
  const counts = Object.fromEntries(
    Object.entries(d.counts ?? {}).filter(
      ([k, v]) => (QUEST_KINDS as readonly string[]).includes(k) && typeof v === 'number',
    ),
  );
  return { date: d.date, quests, counts, bonus: d.bonus === true };
}

function parseGift(raw: unknown): Gift {
  const g = raw as Partial<Gift> | null;
  if (!g || typeof g.last !== 'string' || typeof g.streak !== 'number') return EMPTY_GIFT;
  return { last: g.last, streak: Math.max(0, Math.floor(g.streak)) };
}
