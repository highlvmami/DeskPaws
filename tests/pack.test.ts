import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ANIMATIONS, parsePack } from '@core/pack';
import { frameIdFor } from '@core/packArt';
import { createRng } from '@core/rng';
import { createPet, stepPet, type PetMode } from '@world/pet';
import { groundPlatform } from '@world/platforms';

const dir = join(__dirname, '..', 'packs', 'cat');
const read = (f: string): unknown => JSON.parse(readFileSync(join(dir, f), 'utf8'));

describe('cat pack', () => {
  const pack = parsePack(read('manifest.json'), read('sprites.json'));

  it('validates and has every animation and 5 colours', () => {
    for (const a of ANIMATIONS) expect(pack.sprites.animations[a]).toBeDefined();
    expect(pack.manifest.variants.map((v) => v.id)).toEqual([
      'orange-tabby',
      'black',
      'tuxedo',
      'gray',
      'calico',
    ]);
  });

  it('rejects a variant whose palette misses a colour', () => {
    const m = read('manifest.json') as { variants: { palette: Record<string, string> }[] };
    delete m.variants[0]!.palette.e;
    expect(() => parsePack(m, read('sprites.json'))).toThrow(/palette lacks "e"/);
  });

  it('every pet mode maps to a real frame', () => {
    const modes: PetMode[] = [
      'idle',
      'walk',
      'run',
      'sit',
      'sleep',
      'groom',
      'look',
      'stretch',
      'pounce',
      'jump',
      'fall',
      'land',
      'dizzy',
      'held',
    ];
    for (const m of modes)
      for (const t of [0, 0.3, 1.7, 9])
        expect(pack.sprites.frames[frameIdFor(pack.sprites, m, t, -500)]).toBeDefined();
  });

  it('a cat with pack behaviour visits many states and stays on screen', () => {
    const world = { groundY: 1000, left: 0, right: 1600, top: 0, width: 1600, height: 1040 };
    const rng = createRng(11);
    const m = pack.manifest;
    const pet = createPet(world, rng, 66, m.tuning, 54, m.behaviour.idle);
    const seen = new Set<string>();
    for (let i = 0; i < 60 * 600; i++) {
      stepPet(pet, 1 / 60, [groundPlatform(world)], world, rng);
      seen.add(pet.mode);
      expect(pet.body.x).toBeGreaterThanOrEqual(0);
      expect(pet.body.x).toBeLessThanOrEqual(1600);
    }
    for (const s of ['walk', 'run', 'sit', 'sleep', 'groom', 'look', 'jump'])
      expect(seen).toContain(s);
  });
});
