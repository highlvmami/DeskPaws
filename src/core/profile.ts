import { moodIcon, type BubbleIcon } from './careArt';

/** A little personality for each animal, derived from its id (stable, no storage needed). */
export const TRAITS = [
  'playful',
  'sleepy',
  'curious',
  'brave',
  'shy',
  'cheerful',
  'clever',
  'cuddly',
  'greedy',
  'calm',
] as const;
export type Trait = (typeof TRAITS)[number];

export function traitOf(id: string): Trait {
  let h = 2166136261;
  for (const c of id) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return TRAITS[(h >>> 0) % TRAITS.length]!;
}

export const favouriteFood = (species: string): BubbleIcon => moodIcon('hungry', species) ?? 'fish';

/** Whole days since `at` (0 on the first day). */
export const daysTogether = (at: number | undefined, now = Date.now()): number =>
  at ? Math.max(0, Math.floor((now - at) / 86_400_000)) : 0;
