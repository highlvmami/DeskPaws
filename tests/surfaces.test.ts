import { describe, expect, it } from 'vitest';
import { createRng } from '@core/rng';
import { createPet, jumpUp, stepPet } from '@world/pet';
import { groundPlatform, type Platform } from '@world/platforms';
import { platformShift, surfacesToPlatforms, toLocal } from '@world/surfaces';

const r = (x: number, y: number, width: number, height: number) => ({ x, y, width, height });

describe('surfaces → platforms', () => {
  it('cuts a window top where a window above covers it', () => {
    const ps = surfacesToPlatforms({
      windows: [
        { id: 'top', rect: r(300, 100, 200, 300) },
        { id: 'back', rect: r(100, 200, 600, 400) },
      ],
      icons: [],
    });
    const back = ps.filter((p) => p.owner === 'back').map((p) => [p.x1, p.x2]);
    expect(back).toEqual([
      [100, 300],
      [500, 700],
    ]);
    expect(ps.find((p) => p.owner === 'top')).toMatchObject({ x1: 300, x2: 500, y: 100 });
  });

  it('hides icons under windows and keeps uncovered ones', () => {
    const ps = surfacesToPlatforms({
      windows: [{ id: 'w', rect: r(0, 0, 400, 400) }],
      icons: [
        { id: '0', rect: r(20, 20, 48, 48) },
        { id: '1', rect: r(600, 20, 48, 48) },
      ],
    });
    expect(ps.filter((p) => p.kind === 'icon').map((p) => p.owner)).toEqual(['1']);
  });

  it('maps to a display and follows a dragged window', () => {
    const before = toLocal(
      surfacesToPlatforms({ windows: [{ id: 'w', rect: r(2000, 300, 400, 300) }], icons: [] }),
      r(1920, 0, 1920, 1080),
    );
    expect(before[0]).toMatchObject({ x1: 80, x2: 480, y: 300 });
    const after = toLocal(
      surfacesToPlatforms({ windows: [{ id: 'w', rect: r(2100, 300, 400, 300) }], icons: [] }),
      r(1920, 0, 1920, 1080),
    );
    expect(platformShift(before, after, before[0]!.id, 200)).toEqual({ id: after[0]!.id, dx: 100 });
  });
});

describe('jumping onto platforms', () => {
  it('a cat hops onto a nearby window edge and stands on it', () => {
    const world = { groundY: 1000, left: 0, right: 1600, top: 0, width: 1600, height: 1040 };
    const rng = createRng(5);
    const pet = createPet(
      world,
      rng,
      60,
      { walkSpeed: 40, jumpHeight: 140, landsOnFeet: true },
      50,
      {
        idle: 1,
      },
    );
    const shelf: Platform = { id: 'w1.0', kind: 'window', x1: 0, x2: 1600, y: 880 };
    const platforms = [groundPlatform(world), shelf];
    for (let i = 0; i < 30; i++) stepPet(pet, 1 / 60, platforms, world, rng);
    expect(pet.body.standingOn).toBe('ground');
    expect(jumpUp(pet, platforms, rng)).toBe(true);
    for (let i = 0; i < 90; i++) stepPet(pet, 1 / 60, platforms, world, rng);
    expect(pet.body.standingOn).toBe('w1.0');
    expect(pet.body.y).toBe(880);
  });

  it('does not try platforms out of reach', () => {
    const world = { groundY: 1000, left: 0, right: 1600, top: 0, width: 1600, height: 1040 };
    const rng = createRng(5);
    const pet = createPet(world, rng, 60, { walkSpeed: 40, jumpHeight: 100, landsOnFeet: true });
    const high: Platform = { id: 'w', kind: 'window', x1: 0, x2: 1600, y: 600 };
    for (let i = 0; i < 30; i++) stepPet(pet, 1 / 60, [groundPlatform(world)], world, rng);
    expect(jumpUp(pet, [groundPlatform(world), high], rng)).toBe(false);
  });
});
