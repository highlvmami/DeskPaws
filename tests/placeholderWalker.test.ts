import { describe, expect, it } from 'vitest';
import { createRng } from '@core/rng';
import { createWalker, hop, stepWalker } from '@world/placeholderWalker';
import type { WorldBounds } from '@world/ground';

const world: WorldBounds = { groundY: 1000, left: 0, right: 800, top: 0, width: 800, height: 1040 };

describe('placeholder walker', () => {
  it('never leaves the walls or sinks below the floor (60s simulation)', () => {
    const rng = createRng(123);
    const w = createWalker(world, rng, 48);
    for (let i = 0; i < 60 * 60; i++) {
      if (i % 400 === 0) hop(w);
      stepWalker(w, 1 / 60, world, rng);
      expect(w.x - w.width / 2).toBeGreaterThanOrEqual(world.left);
      expect(w.x + w.width / 2).toBeLessThanOrEqual(world.right);
      expect(w.y).toBeLessThanOrEqual(world.groundY);
    }
  });
  it('lands back on the floor after a hop', () => {
    const rng = createRng(5);
    const w = createWalker(world, rng, 48);
    hop(w);
    stepWalker(w, 1 / 60, world, rng);
    expect(w.y).toBeLessThan(world.groundY);
    for (let i = 0; i < 120; i++) stepWalker(w, 1 / 60, world, rng);
    expect(w.y).toBe(world.groundY);
    expect(w.mode).not.toBe('jump');
  });
  it('is deterministic with the same seed', () => {
    const run = () => {
      const rng = createRng(99);
      const w = createWalker(world, rng, 48);
      for (let i = 0; i < 600; i++) stepWalker(w, 1 / 60, world, rng);
      return { x: w.x, mode: w.mode, facing: w.facing };
    };
    expect(run()).toEqual(run());
  });
  it('follows the floor when the taskbar moves', () => {
    const rng = createRng(1);
    const w = createWalker(world, rng, 48);
    stepWalker(w, 1 / 60, { ...world, groundY: 900 }, rng);
    expect(w.y).toBe(900);
  });
});
