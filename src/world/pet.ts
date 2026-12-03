import type { Rng } from '@core/rng';
import type { WorldBounds } from './ground';
import type { Platform } from './platforms';
import {
  AIR_DRAG,
  GRAVITY,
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
 * Pet controller: physics body + a seedable state machine. Pure so it can be unit-tested;
 * the overlay only feeds it input and draws the animation that matches `mode`.
 * Tuning and behaviour weights come from the animal pack manifest.
 */
export type PetMode =
  | 'idle'
  | 'walk'
  | 'run'
  | 'sit'
  | 'sleep'
  | 'groom'
  | 'look'
  | 'stretch'
  | 'pounce'
  | 'jump'
  | 'fall'
  | 'land'
  | 'dizzy'
  | 'held'
  | 'eat'
  /** Climbing a window's side: driven by the overlay, no physics. */
  | 'climb';

export interface PetTuning {
  walkSpeed: number;
  /** Speed of the occasional dash; defaults to 3x walk. */
  runSpeed?: number;
  /** Maximum jump height in DIP. */
  jumpHeight: number;
  /** Cat-like animals right themselves in the air. */
  landsOnFeet: boolean;
}

export const DEFAULT_TUNING: PetTuning = { walkSpeed: 42, jumpHeight: 90, landsOnFeet: false };

/** What a standing, idle pet picks next (pack manifest `behaviour.idle`). */
export type IdleWeights = Partial<Record<string, number>>;
export const DEFAULT_IDLE: IdleWeights = { walk: 6, jump: 1, idle: 2 };

export interface Pet {
  body: Body;
  mode: PetMode;
  facing: 1 | -1;
  /** Seconds left in the current mode (for timed modes). */
  timer: number;
  /** Seconds since the current mode started (drives the animation). */
  modeTime: number;
  /** Squash amount for drawing: 0 = none, 1 = full squash. Decays over time. */
  squash: number;
  lastFall: FallClass | null;
  tuning: PetTuning;
  idle: IdleWeights;
}

export type PetEvent =
  | { type: 'landed'; fall: FallClass; x: number; y: number }
  | { type: 'jumped' }
  | { type: 'recovered' }
  | { type: 'mode'; mode: PetMode };

export function createPet(
  world: WorldBounds,
  rng: Rng,
  width: number,
  tuning = DEFAULT_TUNING,
  height = width,
  idle: IdleWeights = DEFAULT_IDLE,
): Pet {
  const x = rng.range(world.left + width, world.right - width);
  const body = createBody(x, world.groundY, width, height);
  body.standingOn = null; // first frame snaps onto the floor
  return {
    body,
    mode: 'idle',
    facing: rng.chance(0.5) ? 1 : -1,
    timer: rng.range(0.5, 1.5),
    modeTime: 0,
    squash: 0,
    lastFall: null,
    tuning,
    idle,
  };
}

/** Changes the hitbox (e.g. classic ↔ mini size) keeping the feet where they are. */
export function resizePet(p: Pet, width: number, height: number): void {
  p.body.width = width;
  p.body.height = height;
}

function setMode(p: Pet, mode: PetMode, timer: number): void {
  if (p.mode !== mode) p.modeTime = 0;
  p.mode = mode;
  p.timer = timer;
}

const RESTING: readonly PetMode[] = ['idle', 'sit', 'sleep', 'groom', 'look', 'stretch', 'eat'];

/** Starts a jump straight up (or slightly forward) if standing. */
export function jump(p: Pet, forward = 0, height = p.tuning.jumpHeight): boolean {
  if (!p.body.standingOn || p.mode === 'held' || p.mode === 'dizzy') return false;
  launch(p.body, forward * p.facing, jumpVelocity(height));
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

/**
 * A click. Sleeping pets wake up with a stretch; others hop. Returns false when the pet
 * cannot react right now (in the air, held).
 */
export function poke(p: Pet): boolean {
  if (!p.body.standingOn) return false;
  if (p.mode === 'sleep') {
    setMode(p, 'stretch', 1.2);
    return true;
  }
  return jump(p, 0, p.tuning.jumpHeight * 0.45);
}

/**
 * A platform above that the animal can reach with one jump (icon tops, window edges), and the
 * launch velocity that lands it there. Null when nothing is in reach.
 */
export function jumpTarget(
  p: Pet,
  platforms: readonly Platform[],
  rng: Rng,
): { platform: Platform; vx: number; vy: number } | null {
  const b = p.body;
  const maxUp = p.tuning.jumpHeight * 0.95;
  const options: { platform: Platform; tx: number }[] = [];
  for (const q of platforms) {
    const up = b.y - q.y;
    if (q.id === b.standingOn || up < 16 || up > maxUp) continue;
    const margin = Math.min(b.width * 0.5, (q.x2 - q.x1) / 2);
    const tx = Math.min(Math.max(b.x, q.x1 + margin), q.x2 - margin);
    if (Math.abs(tx - b.x) > 320) continue;
    options.push({ platform: q, tx });
  }
  if (!options.length) return null;
  const pick = options[Math.floor(rng.next() * options.length)]!;
  const clearance = 18;
  const h = b.y - pick.platform.y + clearance;
  const vy = -Math.sqrt(2 * GRAVITY * h);
  const t = -vy / GRAVITY + Math.sqrt((2 * clearance) / GRAVITY);
  // Undo the light air drag so the arc ends where we aimed.
  const drag = (1 - Math.pow(AIR_DRAG, t)) / (-Math.log(AIR_DRAG) * t);
  const vx = (pick.tx - b.x) / t / drag;
  return { platform: pick.platform, vx, vy };
}

/** Jumps onto a reachable platform; false if none is in reach. */
export function jumpUp(p: Pet, platforms: readonly Platform[], rng: Rng): boolean {
  if (!p.body.standingOn || p.mode === 'held' || p.mode === 'dizzy') return false;
  const t = jumpTarget(p, platforms, rng);
  if (!t) return false;
  if (Math.abs(t.vx) > 5) p.facing = t.vx > 0 ? 1 : -1;
  launch(p.body, t.vx, t.vy);
  setMode(p, 'jump', 0);
  return true;
}

function pickNext(p: Pet, rng: Rng, platforms: readonly Platform[] = []): void {
  const weights: Record<string, number> = {};
  for (const [k, v] of Object.entries(p.idle)) if (v && v > 0) weights[k] = v;
  // Sleeping/grooming happen from a sit, so a standing pet sits down first.
  const next = Object.keys(weights).length ? rng.weighted(weights) : 'idle';
  switch (next) {
    case 'walk':
      if (rng.chance(0.4)) p.facing = p.facing === 1 ? -1 : 1;
      setMode(p, 'walk', rng.range(2, 6));
      break;
    case 'run':
      if (rng.chance(0.5)) p.facing = p.facing === 1 ? -1 : 1;
      setMode(p, 'run', rng.range(0.8, 2));
      break;
    case 'sit':
      setMode(p, 'sit', rng.range(3, 8));
      break;
    case 'sleep':
      setMode(p, 'sleep', rng.range(12, 30));
      break;
    case 'groom':
      setMode(p, 'groom', rng.range(2, 4));
      break;
    case 'look':
      setMode(p, 'look', 2);
      break;
    case 'stretch':
      setMode(p, 'stretch', 1.2);
      break;
    case 'pounce':
      setMode(p, 'pounce', 0.6);
      break;
    case 'jump':
      // Prefer hopping up onto an icon or a window; otherwise a playful jump in place.
      if (!jumpUp(p, platforms, rng)) jump(p, rng.range(0, 80));
      break;
    default:
      setMode(p, 'idle', rng.range(1, 3));
  }
}

export function stepPet(
  p: Pet,
  dt: number,
  platforms: readonly Platform[],
  world: WorldBounds,
  rng: Rng,
): PetEvent[] {
  const out: PetEvent[] = [];
  const before = p.mode;
  p.squash = Math.max(0, p.squash - dt * 6);
  p.modeTime += dt;
  if (p.mode === 'held' || p.mode === 'climb') return out;

  // Behaviour while standing
  if (p.body.standingOn) {
    p.timer -= dt;
    if (p.timer <= 0) {
      if (p.mode === 'idle') pickNext(p, rng, platforms);
      else if (p.mode === 'pounce') {
        launch(p.body, 240 * p.facing, jumpVelocity(p.tuning.jumpHeight * 0.35));
        setMode(p, 'jump', 0);
        out.push({ type: 'jumped' });
      } else if (p.mode === 'sit') {
        // From a sit: groom, look around, doze off or get up.
        const n = rng.weighted({ groom: 2, look: 2, sleep: p.idle.sleep ? 2 : 0, up: 3 });
        if (n === 'up') setMode(p, 'idle', rng.range(0.5, 1.5));
        else if (n === 'sleep') setMode(p, 'sleep', rng.range(12, 30));
        else setMode(p, n, n === 'look' ? 2 : rng.range(2, 4));
      } else if (p.mode === 'groom' || p.mode === 'look') setMode(p, 'sit', rng.range(2, 5));
      else if (p.mode === 'sleep') setMode(p, 'stretch', 1.2);
      else {
        if (p.mode === 'dizzy') out.push({ type: 'recovered' });
        setMode(p, 'idle', rng.range(0.5, 1.5));
      }
      if (p.mode === 'jump') out.push({ type: 'jumped' });
    }
    if (p.body.standingOn) {
      const speed =
        p.mode === 'walk'
          ? p.tuning.walkSpeed
          : p.mode === 'run'
            ? (p.tuning.runSpeed ?? p.tuning.walkSpeed * 3)
            : 0;
      if (p.mode !== 'jump') p.body.vx = speed * p.facing;
    }
  }

  const events: PhysicsEvent[] = stepBody(p.body, dt, platforms, world);

  if (!p.body.standingOn && p.mode !== 'jump' && p.mode !== 'fall') setMode(p, 'fall', 0);
  if (p.mode === 'jump' && p.body.vy > 0 && p.body.y - p.body.apexY > 40) setMode(p, 'fall', 0);

  for (const e of events) {
    if (e.type === 'wall') {
      if (p.mode === 'walk' || p.mode === 'run') p.facing = e.side === 'left' ? 1 : -1;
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
  if (p.mode !== before) out.push({ type: 'mode', mode: p.mode });
  return out;
}

/**
 * Makes a standing pet do something for a while, facing a point (social reactions).
 * Ignored while the pet is airborne, held or dizzy.
 */
export function command(p: Pet, mode: PetMode, seconds: number, faceX?: number): boolean {
  if (!p.body.standingOn || p.mode === 'held' || p.mode === 'dizzy' || p.mode === 'jump')
    return false;
  if (faceX !== undefined && Math.abs(faceX - p.body.x) > 2) p.facing = faceX > p.body.x ? 1 : -1;
  setMode(p, mode, seconds);
  return true;
}

/** True while the pet is calm enough that a click should not startle it into a jump. */
export function isResting(p: Pet): boolean {
  return RESTING.includes(p.mode);
}

export function petHitbox(p: Pet): { x: number; y: number; width: number; height: number } {
  const b = p.body;
  return { x: b.x - b.width / 2, y: b.y - b.height, width: b.width, height: b.height };
}
