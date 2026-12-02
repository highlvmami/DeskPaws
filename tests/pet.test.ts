import { describe, expect, it } from 'vitest';
import { createRng } from '@core/rng';
import { createPet, holdAt, jump, pickUp, release, stepPet, type PetEvent } from '@world/pet';
import { groundPlatform } from '@world/platforms';
import type { WorldBounds } from '@world/ground';

const world: WorldBounds = {
  groundY: 1000,
  left: 0,
  right: 1600,
  top: 0,
  width: 1600,
  height: 1040,
};
const platforms = [groundPlatform(world)];
const DT = 1 / 60;

function run(pet: ReturnType<typeof createPet>, seconds: number, rng = createRng(1)): PetEvent[] {
  const ev: PetEvent[] = [];
  for (let i = 0; i < seconds * 60; i++) ev.push(...stepPet(pet, DT, platforms, world, rng));
  return ev;
}

describe('pet state machine', () => {
  it('settles on the floor and stays inside walls for a long simulation', () => {
    const rng = createRng(42);
    const pet = createPet(world, rng, 48);
    for (let i = 0; i < 60 * 120; i++) {
      stepPet(pet, DT, platforms, world, rng);
      expect(pet.body.x - 24).toBeGreaterThanOrEqual(0);
      expect(pet.body.x + 24).toBeLessThanOrEqual(1600);
      expect(pet.body.y).toBeLessThanOrEqual(1000);
    }
  });

  it('is deterministic with the same seed', () => {
    const sim = () => {
      const rng = createRng(7);
      const p = createPet(world, rng, 48);
      for (let i = 0; i < 1200; i++) stepPet(p, DT, platforms, world, rng);
      return [p.body.x, p.mode, p.facing];
    };
    expect(sim()).toEqual(sim());
  });

  it('a high drop makes a non-cat dizzy, then it recovers', () => {
    const rng = createRng(3);
    const pet = createPet(world, rng, 48);
    run(pet, 0.2, rng);
    pickUp(pet);
    holdAt(pet, 800, 100);
    release(pet, 0, 0);
    const ev = run(pet, 1.5, rng);
    expect(ev).toContainEqual(expect.objectContaining({ type: 'landed', fall: 'high' }));
    expect(pet.mode).toBe('dizzy');
    const later = run(pet, 3, rng);
    expect(later.some((e) => e.type === 'recovered')).toBe(true);
  });

  it('cat-like tuning lands on its feet from high drops', () => {
    const rng = createRng(3);
    const pet = createPet(world, rng, 48, { walkSpeed: 40, jumpHeight: 100, landsOnFeet: true });
    pickUp(pet);
    holdAt(pet, 800, 100);
    release(pet, 0, 0);
    run(pet, 1.5, rng);
    expect(pet.mode).not.toBe('dizzy');
  });

  it('held pets ignore physics until released, then fly with the throw velocity', () => {
    const rng = createRng(9);
    const pet = createPet(world, rng, 48);
    run(pet, 0.2, rng);
    pickUp(pet);
    holdAt(pet, 300, 400);
    run(pet, 1, rng);
    expect(pet.mode).toBe('held');
    expect(pet.body.x).toBe(300);
    release(pet, 900, -300);
    expect(pet.facing).toBe(1);
    run(pet, 0.1, rng);
    expect(pet.body.x).toBeGreaterThan(330);
  });

  it('can only jump while standing', () => {
    const rng = createRng(2);
    const pet = createPet(world, rng, 48);
    run(pet, 0.2, rng);
    expect(jump(pet)).toBe(true);
    expect(jump(pet)).toBe(false);
  });
});
