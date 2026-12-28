import type { AnimalPack, AnimationName, PackSprites } from './pack';
import { animationFor, frameAt } from './pack';
import type { PixelArt } from './pixelArt';
import { shade } from './care';

/**
 * A variant's palette, optionally with a custom fur colour: every region painted like the
 * variant's fur becomes the new colour, every region painted like its shade a darker tone.
 */
export function variantPalette(
  pack: AnimalPack,
  variantId: string,
  color?: string | null,
): Record<string, string> {
  const variant =
    pack.manifest.variants.find((v) => v.id === variantId) ?? pack.manifest.variants[0]!;
  const pal = variant.palette;
  if (!color || !pal.b) return pal;
  const fur = pal.b.toLowerCase();
  const dark = pal.d?.toLowerCase();
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(pal)) {
    const lv = v.toLowerCase();
    out[k] = lv === fur ? color : dark && lv === dark ? shade(color, 0.78) : v;
  }
  return out;
}

/** One frame of a pack coloured with a variant's palette (and custom colour). */
export function frameArt(
  pack: AnimalPack,
  variantId: string,
  frameId: string,
  color?: string | null,
): PixelArt {
  return {
    palette: variantPalette(pack, variantId, color),
    pixels: pack.sprites.frames[frameId] ?? [],
  };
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

const rotationCache = new WeakMap<PackSprites, boolean>();
/** Built-in animals whose climb frames are a plain side view (turned to face up the wall). */
const TURNED_CLIMBERS = new Set(['ants', 'frog', 'turtle']);
/** These have their own drawing of clinging to a wall. */
const UPRIGHT_CLIMBERS = new Set(['bird', 'chicken', 'duck', 'octopus', 'owl', 'penguin']);

/**
 * True when the climb frames are drawn as a normal side view (wider than tall) and must be
 * turned to face up the wall. Packs that already draw a vertical climbing pose are shown as is.
 */
export function climbNeedsTurn(sprites: PackSprites, packId = ''): boolean {
  if (TURNED_CLIMBERS.has(packId)) return true;
  if (UPRIGHT_CLIMBERS.has(packId)) return false;
  const cached = rotationCache.get(sprites);
  if (cached !== undefined) return cached;
  const rows = sprites.frames[sprites.animations.climb?.frames[0] ?? ''];
  let result = false;
  if (rows) {
    let x0 = Infinity;
    let x1 = -1;
    let y0 = Infinity;
    let y1 = -1;
    rows.forEach((r, y) => {
      for (let x = 0; x < r.length; x++)
        if (r[x] !== '.') {
          x0 = Math.min(x0, x);
          x1 = Math.max(x1, x);
          y0 = Math.min(y0, y);
          y1 = Math.max(y1, y);
        }
    });
    result = x1 >= 0 && x1 - x0 + 1 >= (y1 - y0 + 1) * 1.05;
  }
  rotationCache.set(sprites, result);
  return result;
}

/**
 * How far (in sprite pixels from the middle) the climb frames reach towards the wall, so the
 * paws end exactly on it: neither inside the window nor in the air.
 */
export function climbReach(sprites: PackSprites, packId = ''): number {
  const turned = climbNeedsTurn(sprites, packId);
  let max = 0;
  for (const id of sprites.animations.climb?.frames ?? [])
    sprites.frames[id]?.forEach((row, y) => {
      // Turned to face up, the bottom of the side view is what touches the wall.
      if (turned) max = /[^.]/.test(row) ? Math.max(max, y + 1) : max;
      else max = Math.max(max, row.replace(/\.+$/, '').length);
    });
  // The outermost column is the dark outline: it may overlap the edge.
  return max ? Math.max(2, max - 1 - sprites.size / 2) : sprites.size / 4;
}
