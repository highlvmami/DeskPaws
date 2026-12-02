import type { AnimalPack, AnimationName, PackSprites } from './pack';
import { animationFor, frameAt } from './pack';
import type { PixelArt } from './pixelArt';

/** One frame of a pack coloured with a variant's palette. */
export function frameArt(pack: AnimalPack, variantId: string, frameId: string): PixelArt {
  const variant =
    pack.manifest.variants.find((v) => v.id === variantId) ?? pack.manifest.variants[0]!;
  return { palette: variant.palette, pixels: pack.sprites.frames[frameId] ?? [] };
}

/** Pet mode / entity state → animation of the pack (with fallbacks). */
export function animationForState(sprites: PackSprites, state: string): AnimationName {
  const known: Record<string, AnimationName> = {
    idle: 'idle',
    walk: 'walk',
    run: 'run',
    sit: 'sit',
    sleep: 'sleep',
    groom: 'groom',
    look: 'look',
    stretch: 'stretch',
    pounce: 'pounce',
    jump: 'jump',
    fall: 'fall',
    land: 'land',
    dizzy: 'dizzy',
    held: 'held',
    eat: 'eat',
    climb: 'climb',
  };
  return animationFor(sprites, known[state] ?? 'idle');
}

/**
 * Frame id to show for a state `t` seconds after it began. Jumps follow the body instead of
 * the clock: rising frames while going up, apex frames near the top.
 */
export function frameIdFor(sprites: PackSprites, state: string, t: number, vy = 0): string {
  const name = animationForState(sprites, state);
  const anim = sprites.animations[name]!;
  if (name === 'jump' && anim.frames.length >= 6) {
    const pair = vy < -350 ? 2 : 4;
    return anim.frames[pair + (Math.floor(t * anim.fps) % 2)]!;
  }
  if (name === 'pounce' && state === 'pounce') return anim.frames[Math.floor(t * 8) % 2]!;
  return anim.frames[frameAt(anim, t)]!;
}
