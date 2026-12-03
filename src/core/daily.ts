/**
 * Daily quests and the daily gift. Pure: dates are local "YYYY-MM-DD" strings passed in.
 */
export const QUEST_KINDS = [
  'feed',
  'play',
  'pet',
  'photo',
  'focus',
  'water',
  'chase',
  'customize',
  'todo',
] as const;
export type QuestKind = (typeof QUEST_KINDS)[number];

export interface Quest {
  kind: QuestKind;
  target: number;
  reward: number;
  done: boolean;
}

export interface Daily {
  date: string;
  counts: Partial<Record<QuestKind, number>>;
  quests: Quest[];
  /** All three done: bonus paid. */
  bonus: boolean;
}

export interface Gift {
  /** Last day the gift was opened. */
  last: string;
  /** Days in a row (resets when a day is skipped). */
  streak: number;
}

export const QUEST_BONUS = 50;
export const EMPTY_GIFT: Gift = { last: '', streak: 0 };

const POOL: Record<QuestKind, { targets: number[]; reward: number }> = {
  feed: { targets: [3, 5], reward: 25 },
  play: { targets: [2, 4], reward: 25 },
  pet: { targets: [5, 10], reward: 20 },
  photo: { targets: [1], reward: 30 },
  focus: { targets: [1], reward: 40 },
  water: { targets: [2, 3], reward: 25 },
  chase: { targets: [2, 4], reward: 25 },
  customize: { targets: [1], reward: 20 },
  todo: { targets: [1, 2], reward: 30 },
};

export const dayKey = (d: Date): string =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Tiny seeded generator so everyone gets the same quests on the same day. */
function seeded(seed: string): () => number {
  let h = 2166136261;
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
}

export function makeDaily(date: string): Daily {
  const rand = seeded(date);
  const kinds = [...QUEST_KINDS];
  const quests: Quest[] = [];
  while (quests.length < 3) {
    const kind = kinds.splice(Math.floor(rand() * kinds.length), 1)[0]!;
    const { targets, reward } = POOL[kind];
    const target = targets[Math.floor(rand() * targets.length)]!;
    quests.push({ kind, target, reward, done: false });
  }
  return { date, counts: {}, quests, bonus: false };
}

/** Counts one action toward today's quests. Returns the points earned now. */
export function countQuest(
  daily: Daily | null,
  kind: QuestKind,
  date: string,
): { daily: Daily; completed: Quest[]; points: number; bonus: boolean } {
  const d = daily && daily.date === date ? daily : makeDaily(date);
  const counts = { ...d.counts, [kind]: (d.counts[kind] ?? 0) + 1 };
  const completed: Quest[] = [];
  const quests = d.quests.map((q) => {
    if (q.done || q.kind !== kind || counts[kind]! < q.target) return q;
    const done = { ...q, done: true };
    completed.push(done);
    return done;
  });
  const allDone = quests.every((q) => q.done);
  const bonus = allDone && !d.bonus;
  const points = completed.reduce((s, q) => s + q.reward, 0) + (bonus ? QUEST_BONUS : 0);
  return { daily: { date, counts, quests, bonus: d.bonus || bonus }, completed, points, bonus };
}

/** Today's quests (fresh ones when the stored day is over). */
export const todayDaily = (daily: Daily | null, date: string): Daily =>
  daily && daily.date === date ? daily : makeDaily(date);

export function giftReady(g: Gift, today: string): boolean {
  return g.last !== today;
}

/** Opens today's gift: 10 points, +5 per day in a row (up to 40), 100 extra every 7th day. */
export function openGift(
  g: Gift,
  today: string,
  yesterday: string,
): { gift: Gift; points: number } | null {
  if (!giftReady(g, today)) return null;
  const streak = g.last === yesterday ? g.streak + 1 : 1;
  const points = 10 + 5 * Math.min(streak - 1, 6) + (streak % 7 === 0 ? 100 : 0);
  return { gift: { last: today, streak }, points };
}
