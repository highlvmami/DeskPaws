import type { Rng } from '@core/rng';
import type { WorldBounds } from './ground';

/**
 * Stage-1 stand-in for a real animal: walks along the floor, turns at walls, idles now and
 * then and can hop. Stage 2 replaces this with the generic physics + behaviour modules,
 * but keeps the same "pure update(state, dt, world, rng)" shape so it stays unit-testable.
 */
export interface WalkerState {
  x: number; // centre x (DIP, overlay-local)
  y: number; // feet y
  vx: number;
  vy: number;
  facing: 1 | -1;
  mode: 'walk' | 'idle' | 'jump';
  modeTimer: number; // seconds left in current mode
  width: number;
  height: number;
}

export const WALK_SPEED = 40; // DIP/s
export const GRAVITY = 1800; // DIP/s²
export const HOP_VELOCITY = -520;

export function createWalker(world: WorldBounds, rng: Rng, size: number): WalkerState {
  return {
    x: rng.range(world.left + size, world.right - size),
    y: world.groundY,
    vx: 0,
    vy: 0,
    facing: rng.chance(0.5) ? 1 : -1,
    mode: 'idle',
    modeTimer: rng.range(0.5, 1.5),
    width: size,
    height: size,
  };
}

export function hop(s: WalkerState): void {
  if (s.mode === 'jump') return;
  s.mode = 'jump';
  s.vy = HOP_VELOCITY;
}

export function stepWalker(s: WalkerState, dt: number, world: WorldBounds, rng: Rng): void {
  const half = s.width / 2;

  if (s.mode === 'jump') {
    s.vy += GRAVITY * dt;
    s.y += s.vy * dt;
    s.x += s.vx * dt;
    if (s.y >= world.groundY) {
      s.y = world.groundY;
      s.vy = 0;
      s.mode = 'idle';
      s.modeTimer = rng.range(0.4, 1.2);
    }
  } else {
    // Keep glued to the floor even if the taskbar moved.
    s.y = world.groundY;
    s.modeTimer -= dt;
    if (s.modeTimer <= 0) {
      if (s.mode === 'idle') {
        s.mode = 'walk';
        if (rng.chance(0.35)) s.facing = s.facing === 1 ? -1 : 1;
        s.modeTimer = rng.range(2, 6);
      } else {
        s.mode = 'idle';
        s.modeTimer = rng.range(1, 3);
      }
    }
    s.vx = s.mode === 'walk' ? WALK_SPEED * s.facing : 0;
    s.x += s.vx * dt;
  }

  // Walls
  if (s.x - half < world.left) {
    s.x = world.left + half;
    s.facing = 1;
  } else if (s.x + half > world.right) {
    s.x = world.right - half;
    s.facing = -1;
  }
}

export function walkerHitbox(s: WalkerState): {
  x: number;
  y: number;
  width: number;
  height: number;
} {
  return { x: s.x - s.width / 2, y: s.y - s.height, width: s.width, height: s.height };
}
