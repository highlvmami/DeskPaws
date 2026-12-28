import { describe, expect, it } from 'vitest';
import { createRng, type Rng } from '@core/rng';
import { DEFAULT_PREFS } from '@core/prefs';
import { createPet, stepPet } from '@world/pet';
import { groundPlatform, type Platform } from '@world/platforms';
import { funStep, newFun, type FunActor, type FunWorld } from '../src/overlay/fun';

const world = { left: 0, top: 0, right: 1200, groundY: 700, width: 1200, height: 700 };

function setup(species: string, rng: Rng, extra: Platform[] = []) {
  const pet = createPet(world, rng, 40, { walkSpeed: 42, jumpHeight: 90, landsOnFeet: true }, 40);
  pet.body.y = world.groundY;
  pet.body.standingOn = 'ground';
  const a: FunActor = {
    spec: { id: 'aaaa1111', species, variant: 'x' },
    pet,
    fun: { ...newFun(rng), chaseCool: 0, trickWait: 999 },
  };
  const platforms = [groundPlatform(world), ...extra];
  const w: FunWorld = {
    time: 0,
    rng,
    particles: { emit: () => undefined, fire: () => undefined },
    platforms,
    world,
    prefs: DEFAULT_PREFS,
    quiet: false,
    paused: false,
    pointer: { x: -999, y: -999, at: -99 },
    typing: 0,
    say: () => undefined,
    count: () => undefined,
    note: () => undefined,
  };
  const step = (n: number): void => {
    for (let i = 0; i < n; i++) {
      w.time += 1 / 60;
      funStep(a, 1 / 60, w);
      stepPet(a.pet, 1 / 60, platforms, world, rng);
    }
  };
  return { a, w, step };
}

describe('fun behaviours', () => {
  it('a cat runs toward the moving pointer', () => {
    const { a, w, step } = setup('cat', createRng(1));
    a.pet.body.x = 300;
    for (let i = 0; i < 60; i++) {
      w.pointer.x = 480;
      w.pointer.y = 690;
      w.pointer.at = w.time;
      step(2);
    }
    expect(a.pet.body.x).toBeGreaterThan(400);
  });

  it('a mouse runs away from the pointer', () => {
    const { a, w, step } = setup('mouse', createRng(2));
    a.pet.body.x = 600;
    w.pointer.x = 560;
    w.pointer.y = 690;
    w.pointer.at = 0;
    step(30);
    expect(a.pet.body.x).toBeGreaterThan(610);
  });

  it('climbs up the side of a window that is too high to jump onto', () => {
    const win: Platform = {
      id: 'w1.0',
      kind: 'window',
      x1: 500,
      x2: 900,
      y: 400,
      owner: '1',
      ox: 500,
      ow: 400,
      bottom: 700,
    };
    const rng = createRng(3);
    rng.chance = () => true;
    const { a, step } = setup('cat', rng, [win]);
    a.pet.body.x = 475;
    a.pet.facing = 1;
    a.pet.mode = 'walk';
    a.pet.timer = 5;
    step(1);
    expect(a.pet.mode).toBe('climb');
    let reached = false;
    for (let i = 0; i < 60 * 10 && !reached; i++) {
      step(1);
      reached = a.pet.body.standingOn === 'w1.0' && a.pet.body.y === 400;
    }
    expect(reached).toBe(true);
  });
  it('walks to a screen edge, climbs it, hangs there and lets go', () => {
    const rng = createRng(5);
    const { a, w, step } = setup('cat', rng, []);
    a.pet.body.x = 300;
    a.pet.mode = 'walk';
    a.pet.timer = 30;
    a.fun.climbWait = 0;
    const mode = (): string => a.pet.mode;
    let climbed = false;
    let top = Infinity;
    for (let i = 0; i < 60 * 60 && !(climbed && mode() === 'fall'); i++) {
      step(1);
      if (mode() === 'climb') {
        climbed = true;
        top = Math.min(top, a.pet.body.y);
        const edgeDist = Math.min(a.pet.body.x - w.world.left, w.world.right - a.pet.body.x);
        expect(edgeDist).toBeLessThan(a.pet.body.height);
      }
    }
    expect(climbed).toBe(true);
    expect(top).toBeLessThan(w.world.groundY - 100);
    expect(a.pet.mode).toBe('fall');
  });
});
