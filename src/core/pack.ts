/**
 * Animal pack format. A pack is a folder under `packs/<id>/` with:
 *   - manifest.json: name, hitbox, movement tuning, behaviour weights, colour variants
 *   - sprites.json:  frames (palette-indexed pixel rows, "." = transparent) + animations
 * Adding an animal = adding a folder. Everything is validated here before use.
 */
import { z } from 'zod';

const hex = z.string().regex(/^#[0-9a-f]{6}([0-9a-f]{2})?$/i);
const localized = z.object({ tr: z.string().min(1).max(40), en: z.string().min(1).max(40) });
const id = z.string().regex(/^[a-z0-9-]{1,32}$/);

export const ANIMATIONS = [
  'idle',
  'walk',
  'run',
  'sit',
  'sleep',
  'groom',
  'look',
  'jump',
  'fall',
  'land',
  'climb',
  'pounce',
  'stretch',
  'dizzy',
  'held',
  'eat',
] as const;
export type AnimationName = (typeof ANIMATIONS)[number];
/** Animations every pack must provide; the rest fall back to these. */
export const REQUIRED_ANIMATIONS = ['idle', 'walk', 'fall', 'held'] as const;

export const manifestSchema = z.object({
  id,
  version: z.number().int().positive(),
  name: localized,
  sprites: z.string().regex(/^[\w.-]+\.json$/),
  hitbox: z.object({
    width: z.number().int().min(4).max(64),
    height: z.number().int().min(4).max(64),
  }),
  tuning: z.object({
    walkSpeed: z.number().min(1).max(500),
    runSpeed: z.number().min(1).max(1000),
    jumpHeight: z.number().min(1).max(600),
    landsOnFeet: z.boolean(),
  }),
  behaviour: z.object({
    idle: z.record(z.string(), z.number().min(0).max(100)),
  }),
  variants: z
    .array(z.object({ id, name: localized, palette: z.record(z.string().length(1), hex) }))
    .min(1)
    .max(32),
});
export type PackManifest = z.infer<typeof manifestSchema>;

export const spritesSchema = z.object({
  size: z.number().int().min(8).max(64),
  frames: z.record(z.string().max(40), z.array(z.string().max(64)).max(64)),
  animations: z.record(
    z.enum(ANIMATIONS),
    z.object({
      fps: z.number().min(0.5).max(60),
      loop: z.boolean(),
      frames: z.array(z.string()).min(1).max(32),
    }),
  ),
});
export type PackSprites = z.infer<typeof spritesSchema>;

export interface AnimalPack {
  manifest: PackManifest;
  sprites: PackSprites;
  /** Shipped with the app, or added by the user (Animal Packs tab). Set by the loader. */
  source?: 'builtin' | 'user';
}

/** Parses and cross-checks a pack. Throws with a readable message on any problem. */
export function parsePack(manifestRaw: unknown, spritesRaw: unknown): AnimalPack {
  const manifest = manifestSchema.parse(manifestRaw);
  const sprites = spritesSchema.parse(spritesRaw);
  for (const name of REQUIRED_ANIMATIONS)
    if (!sprites.animations[name]) throw new Error(`${manifest.id}: missing animation "${name}"`);
  const used = new Set<string>();
  for (const [frameId, rows] of Object.entries(sprites.frames)) {
    if (rows.length !== sprites.size) throw new Error(`${manifest.id}: frame ${frameId} height`);
    for (const r of rows) {
      if (r.length !== sprites.size) throw new Error(`${manifest.id}: frame ${frameId} width`);
      for (const ch of r) if (ch !== '.') used.add(ch);
    }
  }
  for (const [name, a] of Object.entries(sprites.animations))
    for (const f of a.frames)
      if (!sprites.frames[f]) throw new Error(`${manifest.id}: ${name} uses unknown frame ${f}`);
  for (const v of manifest.variants)
    for (const ch of used)
      if (!v.palette[ch]) throw new Error(`${manifest.id}/${v.id}: palette lacks "${ch}"`);
  return { manifest, sprites };
}

/** Resolves an animation with fallbacks (e.g. a pack without "run" walks faster instead). */
export function animationFor(sprites: PackSprites, name: AnimationName): AnimationName {
  if (sprites.animations[name]) return name;
  const fallback: Partial<Record<AnimationName, AnimationName>> = {
    run: 'walk',
    land: 'idle',
    jump: 'fall',
    climb: 'fall',
    pounce: 'jump',
    sit: 'idle',
    sleep: 'sit',
    groom: 'sit',
    look: 'idle',
    stretch: 'idle',
    dizzy: 'idle',
    eat: 'idle',
  };
  const f = fallback[name];
  return f ? animationFor(sprites, f) : 'idle';
}

/** Frame index for an animation `t` seconds after it started. */
export function frameAt(
  anim: { fps: number; loop: boolean; frames: readonly string[] },
  t: number,
): number {
  const n = anim.frames.length;
  const i = Math.floor(Math.max(0, t) * anim.fps);
  return anim.loop ? i % n : Math.min(i, n - 1);
}

export const PET_SIZES = ['classic', 'mini'] as const;
export type PetSize = (typeof PET_SIZES)[number];
/** Logical pixels per sprite pixel for each size. */
export const PET_SCALE: Record<PetSize, number> = { classic: 3, mini: 2 };
