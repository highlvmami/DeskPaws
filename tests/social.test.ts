import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parsePack } from '@core/pack';
import { createRng } from '@core/rng';
import { createPet, stepPet } from '@world/pet';
import { groundPlatform } from '@world/platforms';
import { socialTick } from '@world/social';

const world = { groundY: 1000, left: 0, right: 1600, top: 0, width: 1600, height: 1040 };
const read = (id: string, f: string): unknown =>
  JSON.parse(readFileSync(join(__dirname, '..', 'packs', id, f), 'utf8'));

describe('every built-in pack', () => {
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
  ])('%s validates', (id) => {
    const p = parsePack(read(id, 'manifest.json'), read(id, 'sprites.json'));
    expect(p.manifest.id).toBe(id);
  });
});

describe('social', () => {
  it('a cat near a mouse pounces and the mouse runs away from it', () => {
    const rng = createRng(1);
    const cat = createPet(world, rng, 60);
    const mouse = createPet(world, rng, 30);
    cat.body.x = 700;
    mouse.body.x = 800;
    const ground = [groundPlatform(world)];
    for (let i = 0; i < 10; i++) {
      stepPet(cat, 1 / 60, ground, world, rng);
      stepPet(mouse, 1 / 60, ground, world, rng);
    }
    let ev: ReturnType<typeof socialTick> = [];
    for (let i = 0; i < 40 && !ev.length; i++)
      ev = socialTick(
        [
          { id: 'c', species: 'cat', pet: cat },
          { id: 'm', species: 'mouse', pet: mouse },
        ],
        rng,
      );
    expect(ev[0]?.type).toBe('chase');
    expect(cat.mode).toBe('pounce');
    expect(cat.facing).toBe(1);
    expect(mouse.mode).toBe('run');
    expect(mouse.facing).toBe(1);
  });
});
