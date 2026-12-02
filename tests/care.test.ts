import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { applyAction, decay, FULL_NEEDS, moodOf } from '@core/care';
import { headAnchors } from '@core/accessories';
import { parsePack } from '@core/pack';
import { variantPalette } from '@core/packArt';

const read = (id: string, f: string): unknown =>
  JSON.parse(readFileSync(`packs/${id}/${f}`, 'utf8'));

describe('care', () => {
  it('needs drop over time and stay in range', () => {
    const n = decay(FULL_NEEDS, 100);
    expect(n).toEqual({ hunger: 0, happiness: 0, energy: 0 });
    expect(moodOf(n)).toBe('hungry');
  });
  it('sleeping restores energy', () => {
    expect(decay({ ...FULL_NEEDS, energy: 10 }, 1, true).energy).toBeGreaterThan(40);
  });
  it('feeding fills hunger, capped at 100', () => {
    expect(applyAction({ ...FULL_NEEDS, hunger: 90 }, 'feed').hunger).toBe(100);
    expect(moodOf(applyAction({ hunger: 10, happiness: 80, energy: 80 }, 'feed'))).toBeNull();
  });
  it('custom colour replaces fur and its shade only', () => {
    const pack = parsePack(read('cat', 'manifest.json'), read('cat', 'sprites.json'));
    const v = pack.manifest.variants[0]!;
    const pal = variantPalette(pack, v.id, '#336699');
    expect(pal.b).toBe('#336699');
    expect(pal.o).toBe(v.palette.o);
    expect(pal.e).toBe(v.palette.e);
  });
  it.each([
    'cat',
    'dog',
    'mouse',
    'bird',
    'snake',
    'rabbit',
    'fox',
    'panda',
    'ghost',
    'turtle',
    'penguin',
    'lizard',
    'dragon',
  ])('%s has a head anchor in every idle frame', (id) => {
    const pack = parsePack(read(id, 'manifest.json'), read(id, 'sprites.json'));
    const a = headAnchors(pack.sprites);
    for (const f of pack.sprites.animations.idle!.frames) expect(a.has(f)).toBe(true);
  });
});

describe('care art', () => {
  it('every icon and accessory has a complete palette', async () => {
    const { ICONS } = await import('@core/careArt');
    const { ACCESSORY_ART } = await import('@core/accessories');
    const { rasterize } = await import('@core/pixelArt');
    for (const art of [...Object.values(ICONS), ...Object.values(ACCESSORY_ART)])
      expect(() => rasterize(art)).not.toThrow();
  });
});
