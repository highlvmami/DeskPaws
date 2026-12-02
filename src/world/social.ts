import type { Rng } from '@core/rng';
import { command, jumpUp, type Pet } from './pet';
import type { Platform } from './platforms';

/**
 * Small interactions between animals that meet on the same surface:
 *   cat → mouse (fox → rabbit, cat → bird): stalks and pounces, the prey runs away
 *   dog → cat:   the dog chases, the cat escapes upwards if it can, otherwise runs
 *   same kind:   they stop, face each other and share hearts
 * Pure and seedable; the overlay calls it twice a second.
 */
export interface SocialActor {
  id: string;
  species: string;
  pet: Pet;
}

export type SocialEvent =
  { type: 'hearts'; x: number; y: number; text: string } | { type: 'chase'; text: string };

const RANGE = 170;
const COOLDOWN = 18;
const cooldowns = new Map<string, number>();
let clock = 0;

const awake = (p: Pet): boolean => p.mode !== 'sleep' && p.mode !== 'held' && !!p.body.standingOn;
const key = (a: string, b: string): string => (a < b ? `${a}|${b}` : `${b}|${a}`);

export function socialTick(
  actors: readonly SocialActor[],
  rng: Rng,
  platforms: readonly Platform[] = [],
  dt = 0.5,
): SocialEvent[] {
  clock += dt;
  const out: SocialEvent[] = [];
  for (let i = 0; i < actors.length; i++)
    for (let j = i + 1; j < actors.length; j++) {
      const A = actors[i]!;
      const B = actors[j]!;
      const a = A.pet;
      const b = B.pet;
      if (!awake(a) || !awake(b) || a.body.standingOn !== b.body.standingOn) continue;
      if (Math.abs(a.body.x - b.body.x) > RANGE) continue;
      const k = key(A.id, B.id);
      if ((cooldowns.get(k) ?? -Infinity) > clock || !rng.chance(0.2)) continue;
      cooldowns.set(k, clock + COOLDOWN);

      const pair = (x: string, y: string): [SocialActor, SocialActor] | null =>
        A.species === x && B.species === y
          ? [A, B]
          : B.species === x && A.species === y
            ? [B, A]
            : null;
      const catMouse = pair('cat', 'mouse') ?? pair('fox', 'rabbit') ?? pair('cat', 'bird');
      const dogCat = pair('dog', 'cat');
      if (catMouse) {
        const [cat, mouse] = catMouse;
        command(cat.pet, 'pounce', 0.6, mouse.pet.body.x);
        command(mouse.pet, 'run', 1.6, mouse.pet.body.x * 2 - cat.pet.body.x);
        out.push({ type: 'chase', text: `The ${cat.species} pounces at the ${mouse.species}` });
      } else if (dogCat) {
        const [dog, cat] = dogCat;
        command(dog.pet, 'run', 1.2, cat.pet.body.x);
        if (!jumpUp(cat.pet, platforms, rng))
          command(cat.pet, 'run', 1.4, cat.pet.body.x * 2 - dog.pet.body.x);
        out.push({ type: 'chase', text: 'The dog chases the cat' });
      } else if (A.species === B.species) {
        command(a, 'sit', 3, b.body.x);
        command(b, 'sit', 3, a.body.x);
        out.push({
          type: 'hearts',
          x: (a.body.x + b.body.x) / 2,
          y: Math.min(a.body.y - a.body.height, b.body.y - b.body.height) - 6,
          text: `Two ${A.species}s say hello`,
        });
      } else {
        // Different kinds without a special rule just look at each other for a moment.
        command(a, 'look', 2, b.body.x);
        command(b, 'look', 2, a.body.x);
      }
    }
  return out;
}
