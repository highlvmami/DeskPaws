import type { WorldBounds } from './ground';
import type { Platform } from './platforms';

/** All units are DIP and seconds. */
export const GRAVITY = 2200;
export const MAX_FALL_SPEED = 2600;
/** Upper bound for a throw so a flick can't launch an animal into orbit. */
export const MAX_THROW_SPEED = 2000;
/** Light air drag applied to horizontal speed while airborne (per second, multiplicative). */
export const AIR_DRAG = 0.6;

export interface Body {
  /** Feet centre. */
  x: number;
  y: number;
  vx: number;
  vy: number;
  width: number;
  height: number;
  /** Platform the body stands on, or null while airborne. */
  standingOn: string | null;
  /** y where the current airborne phase reached its highest point (for fall height). */
  apexY: number;
}

export function createBody(x: number, y: number, width: number, height: number): Body {
  return { x, y, vx: 0, vy: 0, width, height, standingOn: null, apexY: y };
}

export interface LandEvent {
  type: 'land';
  platform: Platform;
  /** Distance from the highest point of the flight to the landing surface. */
  fallHeight: number;
  impactSpeed: number;
}
export interface WallEvent {
  type: 'wall';
  side: 'left' | 'right';
}
export type PhysicsEvent = LandEvent | WallEvent;

/** Velocity needed to reach `height` with our gravity. */
export function jumpVelocity(height: number): number {
  return -Math.sqrt(2 * GRAVITY * Math.max(0, height));
}

export function clampSpeed(
  vx: number,
  vy: number,
  max = MAX_THROW_SPEED,
): { vx: number; vy: number } {
  const s = Math.hypot(vx, vy);
  if (s <= max || s === 0) return { vx, vy };
  const k = max / s;
  return { vx: vx * k, vy: vy * k };
}

export function launch(b: Body, vx: number, vy: number): void {
  const v = clampSpeed(vx, vy);
  b.vx = v.vx;
  b.vy = v.vy;
  b.standingOn = null;
  b.apexY = b.y;
}

/**
 * Advances a body one step. Grounded bodies follow their platform (it may have moved) and
 * walk with vx; airborne bodies fall and land on one-way platforms only when crossing them
 * from above. Screen edges are walls (no bounce). Returns what happened for the behaviour layer.
 */
export function stepBody(
  b: Body,
  dt: number,
  platforms: readonly Platform[],
  world: WorldBounds,
): PhysicsEvent[] {
  const events: PhysicsEvent[] = [];
  const half = b.width / 2;

  if (b.standingOn) {
    const p = platforms.find((q) => q.id === b.standingOn);
    b.x += b.vx * dt;
    if (!p) {
      // Platform vanished (window closed / icon removed) → start falling.
      b.standingOn = null;
      b.apexY = b.y;
    } else if (b.x < p.x1 || b.x > p.x2) {
      // Walked off the edge.
      b.standingOn = null;
      b.apexY = b.y;
      b.vy = 0;
    } else {
      b.y = p.y;
      b.vy = 0;
    }
  }

  if (!b.standingOn) {
    const prevY = b.y;
    b.vy = Math.min(MAX_FALL_SPEED, b.vy + GRAVITY * dt);
    b.vx *= Math.pow(AIR_DRAG, dt);
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    if (b.y < b.apexY) b.apexY = b.y;

    // Ceiling: keep the head on screen.
    if (b.y - b.height < world.top) {
      b.y = world.top + b.height;
      if (b.vy < 0) b.vy = 0;
    }

    if (b.vy >= 0) {
      // Highest platform crossed this step (from above).
      let hit: Platform | null = null;
      for (const p of platforms) {
        if (b.x < p.x1 || b.x > p.x2) continue;
        if (prevY <= p.y + 0.01 && b.y >= p.y && (!hit || p.y < hit.y)) hit = p;
      }
      if (hit) {
        events.push({
          type: 'land',
          platform: hit,
          fallHeight: Math.max(0, hit.y - b.apexY),
          impactSpeed: b.vy,
        });
        b.y = hit.y;
        b.vy = 0;
        b.vx = 0;
        b.standingOn = hit.id;
        b.apexY = b.y;
      }
    }
    // Safety net: never fall through the floor even if platforms are stale.
    if (b.y > world.groundY) {
      b.y = world.groundY;
      b.vy = 0;
    }
  }

  if (b.x - half < world.left) {
    b.x = world.left + half;
    if (b.vx < 0) b.vx = 0;
    events.push({ type: 'wall', side: 'left' });
  } else if (b.x + half > world.right) {
    b.x = world.right - half;
    if (b.vx > 0) b.vx = 0;
    events.push({ type: 'wall', side: 'right' });
  }
  return events;
}

export type FallClass = 'short' | 'medium' | 'high';

/** Short hop-down, medium (squash + dust) or high (≥ ~50% of screen height: dizzy). */
export function classifyFall(fallHeight: number, screenHeight: number): FallClass {
  if (fallHeight >= screenHeight * 0.5) return 'high';
  if (fallHeight >= Math.max(80, screenHeight * 0.12)) return 'medium';
  return 'short';
}

/**
 * Estimates release velocity from recent pointer samples (last `windowMs`).
 * Used for throwing: the faster the flick, the further the animal flies.
 */
export interface PointerSample {
  x: number;
  y: number;
  t: number; // ms
}
export function releaseVelocity(
  samples: readonly PointerSample[],
  windowMs = 90,
): { vx: number; vy: number } {
  if (samples.length < 2) return { vx: 0, vy: 0 };
  const last = samples[samples.length - 1]!;
  let first = last;
  for (let i = samples.length - 1; i >= 0; i--) {
    const s = samples[i]!;
    if (last.t - s.t > windowMs) break;
    first = s;
  }
  const dt = (last.t - first.t) / 1000;
  if (dt <= 0.004) return { vx: 0, vy: 0 };
  return clampSpeed((last.x - first.x) / dt, (last.y - first.y) / dt);
}
