import { describe, expect, it } from 'vitest';
import {
  classifyFall,
  clampSpeed,
  createBody,
  GRAVITY,
  jumpVelocity,
  launch,
  MAX_THROW_SPEED,
  releaseVelocity,
  stepBody,
  type LandEvent,
} from '@world/physics';
import { groundPlatform, platformBelow, type Platform } from '@world/platforms';
import type { WorldBounds } from '@world/ground';

const world: WorldBounds = {
  groundY: 1000,
  left: 0,
  right: 1600,
  top: 0,
  width: 1600,
  height: 1040,
};
const ground = groundPlatform(world);
const shelf: Platform = { id: 'shelf', kind: 'icon', x1: 400, x2: 600, y: 600 };
const DT = 1 / 60;

function simulate(b: ReturnType<typeof createBody>, platforms: Platform[], seconds: number) {
  const events = [];
  for (let i = 0; i < seconds * 60; i++) events.push(...stepBody(b, DT, platforms, world));
  return events;
}

describe('physics', () => {
  it('falls under gravity and lands on the floor', () => {
    const b = createBody(800, 200, 48, 48);
    const ev = simulate(b, [ground], 3);
    const land = ev.find((e): e is LandEvent => e.type === 'land')!;
    expect(b.y).toBe(1000);
    expect(b.standingOn).toBe('ground');
    expect(land.fallHeight).toBeCloseTo(800, 0);
  });

  it('one-way platforms: lands from above', () => {
    const b = createBody(500, 300, 48, 48);
    simulate(b, [ground, shelf], 2);
    expect(b.standingOn).toBe('shelf');
    expect(b.y).toBe(600);
  });

  it('one-way platforms: passes through from below', () => {
    const b = createBody(500, 1000, 48, 48);
    b.standingOn = 'ground';
    launch(b, 0, jumpVelocity(500)); // apex at y=500, above the shelf at 600
    simulate(b, [ground, shelf], 3);
    // Went up through the shelf, then landed on it on the way down.
    expect(b.standingOn).toBe('shelf');
  });

  it('jumpVelocity reaches the requested height', () => {
    const v = jumpVelocity(120);
    expect((v * v) / (2 * GRAVITY)).toBeCloseTo(120, 5);
    const b = createBody(800, 1000, 48, 48);
    b.standingOn = 'ground';
    launch(b, 0, v);
    let minY = b.y;
    for (let i = 0; i < 120; i++) {
      stepBody(b, DT, [ground], world);
      minY = Math.min(minY, b.y);
    }
    expect(1000 - minY).toBeGreaterThan(110);
    expect(1000 - minY).toBeLessThan(125);
  });

  it('walking off a platform edge starts a fall', () => {
    const b = createBody(590, 600, 48, 48);
    b.standingOn = 'shelf';
    b.vx = 60;
    simulate(b, [ground, shelf], 0.5);
    expect(b.standingOn).toBe(null);
    simulate(b, [ground, shelf], 2);
    expect(b.standingOn).toBe('ground');
  });

  it('a vanished platform (closed window) drops the body', () => {
    const b = createBody(500, 600, 48, 48);
    b.standingOn = 'shelf';
    simulate(b, [ground], 2);
    expect(b.standingOn).toBe('ground');
  });

  it('screen edges are walls without bounce', () => {
    const b = createBody(1500, 900, 48, 48);
    launch(b, 1500, -100);
    const ev = simulate(b, [ground], 2);
    expect(ev.some((e) => e.type === 'wall' && e.side === 'right')).toBe(true);
    expect(b.x).toBe(1600 - 24);
  });

  it('keeps the head below the top of the screen', () => {
    const b = createBody(800, 1000, 48, 48);
    launch(b, 0, -MAX_THROW_SPEED);
    for (let i = 0; i < 30; i++) {
      stepBody(b, DT, [ground], world);
      expect(b.y - b.height).toBeGreaterThanOrEqual(world.top);
    }
  });
});

describe('fall classes', () => {
  it('classifies short / medium / high (≥50% of the screen)', () => {
    expect(classifyFall(20, 1040)).toBe('short');
    expect(classifyFall(200, 1040)).toBe('medium');
    expect(classifyFall(520, 1040)).toBe('high');
    expect(classifyFall(519, 1040)).toBe('medium');
  });
});

describe('throwing', () => {
  it('clamps speed while keeping direction', () => {
    const v = clampSpeed(3000, 4000);
    expect(Math.hypot(v.vx, v.vy)).toBeCloseTo(MAX_THROW_SPEED, 5);
    expect(v.vx / v.vy).toBeCloseTo(0.75, 5);
    expect(clampSpeed(10, 0)).toEqual({ vx: 10, vy: 0 });
  });
  it('estimates release velocity from recent samples only', () => {
    const samples = [
      { x: 0, y: 0, t: 0 },
      { x: 0, y: 0, t: 500 }, // long pause: older motion is ignored
      { x: 30, y: -15, t: 530 },
      { x: 60, y: -30, t: 560 },
    ];
    const v = releaseVelocity(samples);
    expect(v.vx).toBeCloseTo(1000, 0);
    expect(v.vy).toBeCloseTo(-500, 0);
    expect(releaseVelocity([{ x: 0, y: 0, t: 0 }])).toEqual({ vx: 0, vy: 0 });
  });
});

describe('shadow target', () => {
  it('finds the highest platform below a point', () => {
    expect(platformBelow(500, 300, [ground, shelf])?.id).toBe('shelf');
    expect(platformBelow(700, 300, [ground, shelf])?.id).toBe('ground');
    expect(platformBelow(500, 700, [ground, shelf])?.id).toBe('ground');
  });
});
