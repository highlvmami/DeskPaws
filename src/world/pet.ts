import type { Rng } from '@core/rng';
import type { WorldBounds } from './ground';
import type { Platform } from './platforms';
import {
  classifyFall,
  createBody,
  jumpVelocity,
  launch,
  stepBody,
  type Body,
  type FallClass,
  type PhysicsEvent,
} from './physics';

/**
 * Stage-2 pet controller: physics body + a small state machine. Pure and seedable so it can
 * be unit-tested; the overlay only feeds it input and draws the result. Stage 3 swaps the
 * hard-coded tuning for values from the animal pack manifest.
 */
export type PetMode = 'idle' | 'walk' | 'jump' | 'fall' | 'land' | 'dizzy' | 'held';

export interface PetTuning {
  walkSpeed: number;
  /** Maximum jump height in DIP. */
  jumpHeight: number;
  /** Cat-like animals right themselves in the air. */
  landsOnFeet: boolean;
}

export const DEFAULT_TUNING: PetTuning = { walkSpeed: 42, jumpHeight: 90, landsOnFeet: false };

export interface Pet {
  body: Body;
  mode: PetMode;
  facing: 1 | -1;
  timer: number;
  /** Squash amount for drawing: 0 = none, 1 = full squash. Decays over time. */
  squash: number;
  lastFall: FallClass | null;
  tuning: PetTuning;
}

export type PetEvent =
  | { type: 'landed'; fall: FallClass; x: number; y: number }
  | { type: 'jumped' }
  | { type: 'recovered' };

export function createPet(
  world: WorldBounds,
  rng: Rng,
  size: number,
  tuning = DEFAULT_TUNING,
): Pet {
  const x = rng.range(world.left + size, world.right - size);
  const body = createBody(x, world.groundY, size, size);
  body.standingOn = null; // first frame snaps onto the floor
  return {
    body,
    mode: 'idle',
    facing: rng.chance(0.5) ? 1 : -1,
    timer: rng.range(0.5, 1.5),
    squash: 0,
    lastFall: null,
    tuning,
  };
}

function setMode(p: Pet, mode: PetMode, timer: number): void {
  p.mode = mode;
  p.timer = timer;
}

/** Starts a jump straight up (or slightly forward) if standing. */
export function jump(p: Pet, forward = 0): boolean {
  if (!p.body.standingOn || p.mode === 'held' || p.mode === 'dizzy') return false;
  launch(p.body, forward * p.facing, jumpVelocity(p.tuning.jumpHeight));
  setMode(p, 'jump', 0);
  return true;
}

export function pickUp(p: Pet): void {
  p.body.standingOn = null;
  p.body.vx = 0;
  p.body.vy = 0;
  setMode(p, 'held', 0);
}

/** Moves a held pet so its body hangs below the cursor. */
export function holdAt(p: Pet, x: number, y: number): void {
  if (p.mode !== 'held') return;
  p.body.x = x;
  p.body.y = y + p.body.height * 0.75;
  p.body.apexY = p.body.y;
}

/** Releases a held pet with the pointer's velocity (clamped). */
export function release(p: Pet, vx: number, vy: number): void {
  if (p.mode !== 'held') return;
  launch(p.body, vx, vy);
  if (Math.abs(vx) > 30) p.facing = vx > 0 ? 1 : -1;
  setMode(p, 'fall', 0);
}

export function stepPet(
  p: Pet,
  dt: number,
  platforms: readonly Platform[],
  world: WorldBounds,
  rng: Rng,
): PetEvent[] {
  const out: PetEvent[] = [];
  p.squash = Math.max(0, p.squash - dt * 6);
  if (p.mode === 'held') return out;

  // Behaviour while standing
  if (p.body.standingOn) {
    p.timer -= dt;
    if (p.mode === 'idle' && p.timer <= 0) {
      const next = rng.weighted({ walk: 6, jump: 1, idle: 2 });
      if (next === 'walk') {
        if (rng.chance(0.4)) p.facing = p.facing === 1 ? -1 : 1;
        setMode(p, 'walk', rng.range(2, 6));
      } else if (next === 'jump') {
        if (jump(p, rng.range(0, 80))) out.push({ type: 'jumped' });
      } else setMode(p, 'idle', rng.range(1, 3));
    } else if (p.mode === 'walk' && p.timer <= 0) {
      setMode(p, 'idle', rng.range(1, 3));
    } else if ((p.mode === 'land' || p.mode === 'dizzy') && p.timer <= 0) {
      if (p.mode === 'dizzy') out.push({ type: 'recovered' });
      setMode(p, 'idle', rng.range(0.5, 1.5));
    }
    p.body.vx = p.mode === 'walk' ? p.tuning.walkSpeed * p.facing : 0;
  }

  const events: PhysicsEvent[] = stepBody(p.body, dt, platforms, world);

  if (!p.body.standingOn && p.mode !== 'jump' && p.mode !== 'fall') setMode(p, 'fall', 0);
  if (p.mode === 'jump' && p.body.vy > 0) p.mode = 'fall';

  for (const e of events) {
    if (e.type === 'wall') {
      if (p.mode === 'walk') p.facing = e.side === 'left' ? 1 : -1;
    } else {
      const fall = classifyFall(e.fallHeight, world.height);
      p.lastFall = fall;
      if (fall === 'short') {
        p.squash = 0.35;
        setMode(p, 'land', 0.15);
      } else if (fall === 'medium') {
        p.squash = 1;
        setMode(p, 'land', 0.45);
      } else {
        p.squash = 1;
        // Cat-likes land on their feet; others get the dizzy stars for a moment.
        setMode(p, p.tuning.landsOnFeet ? 'land' : 'dizzy', p.tuning.landsOnFeet ? 0.6 : 2.2);
      }
      out.push({ type: 'landed', fall, x: p.body.x, y: p.body.y });
    }
  }
  return out;
}

export function petHitbox(p: Pet): { x: number; y: number; width: number; height: number } {
  const b = p.body;
  return { x: b.x - b.width / 2, y: b.y - b.height, width: b.width, height: b.height };
}
