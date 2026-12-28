/**
 * Little bits of life on top of the pet state machine: chasing the pointer, species tricks,
 * climbing window sides, peeking from behind a window, emotes, reacting to typing.
 * Everything here only nudges pets through the public pet API.
 */
import type { AnimalSpec } from '@core/ipc';
import type { Prefs } from '@core/prefs';
import type { Rng } from '@core/rng';
import type { Emote } from '@core/careArt';
import type { WorldBounds } from '@world/ground';
import { GROUND_ID, type Platform } from '@world/platforms';
import { command, jump, type Pet } from '@world/pet';
import type { BubbleIcon } from '@core/careArt';

/** The particle effects used here (kept DOM-free so this file can be unit-tested). */
export interface FunFx {
  emit(kind: 'spark', x: number, y: number, vx: number, vy: number, life: number): void;
  fire(x: number, y: number, dir: 1 | -1, rand: () => number): void;
}

export interface FunState {
  /** Seconds left chasing (>0) or fleeing (<0) the pointer. */
  chase: number;
  chaseCool: number;
  trickWait: number;
  /** Penguin belly slide, seconds left. */
  slide: number;
  /** Dragon fire, seconds left. */
  fire: number;
  /** Ghost: drawn opacity, and the vanish phase (0 = visible, 1 = fading out, 2 = in). */
  alpha: number;
  vanish: 0 | 1 | 2;
  /** Climbing: a window side, or the screen edge (platformId 'wall', with seconds to hang on). */
  climb: { platformId: string; top: number; rest?: number } | null;
  /** Seconds until the animal next goes looking for a window side to climb. */
  climbWait: number;
  /** Walking towards a window side to climb it: the side's x and seconds left to get there. */
  seek: { edge: number; left: number; wall?: boolean } | null;
  /** Peeking from behind a window top: how far it sank (0..1) and seconds left. */
  hide: { edge: number; depth: number; left: number } | null;
  pokes: number[];
  emote: { kind: Emote; at: number; until: number } | null;
  /** A reminder sign held for a while. */
  note: { lines: string[]; until: number } | null;
  /** Seconds until the next typing reaction. */
  typingWait: number;
}

export const newFun = (rng: Rng): FunState => ({
  chase: 0,
  chaseCool: rng.range(2, 6),
  trickWait: rng.range(20, 45),
  slide: 0,
  fire: 0,
  alpha: 1,
  vanish: 0,
  climb: null,
  climbWait: rng.range(8, 20),
  seek: null,
  hide: null,
  pokes: [],
  emote: null,
  note: null,
  typingWait: rng.range(1, 5),
});

export interface FunActor {
  spec: AnimalSpec;
  pet: Pet;
  fun: FunState;
  /** How far the paws reach towards a wall while climbing (screen pixels). */
  reach?: number;
}

export interface FunWorld {
  time: number;
  rng: Rng;
  particles: FunFx;
  platforms: readonly Platform[];
  world: WorldBounds;
  prefs: Prefs;
  quiet: boolean;
  paused: boolean;
  pointer: { x: number; y: number; at: number };
  typing: 0 | 1 | 2;
  say(a: FunActor, icon: BubbleIcon, seconds?: number): void;
  /** Counts a fun moment toward quests and achievements. */
  count(kind: 'chase' | 'trick' | 'climb' | 'drop'): void;
  /** Debug line for the log tab (why an animal did or did not do something). */
  note(text: string): void;
}

const CHASERS = new Set(['cat', 'dog', 'fox', 'dragon', 'panda', 'penguin', 'bear', 'raccoon']);
const FLEERS = new Set(['mouse', 'rabbit', 'bird', 'lizard', 'chicken', 'duck', 'frog', 'ants']);
const CALM = new Set(['idle', 'walk', 'sit', 'look', 'run']);

export function emote(a: FunActor, kind: Emote, now: number, seconds = 1.6): void {
  a.fun.emote = { kind, at: now, until: now + seconds };
}

export function funStep(a: FunActor, dt: number, w: FunWorld): void {
  const f = a.fun;
  const p = a.pet;
  const b = p.body;
  if (f.emote && w.time > f.emote.until) f.emote = null;
  if (f.note && w.time > f.note.until) f.note = null;
  ghostStep(a, dt, w);
  if (climbStep(a, dt, w)) return;
  if (hideStep(a, dt, w)) return;
  if (f.slide > 0) {
    f.slide -= dt;
    if (w.rng.chance(dt * 12))
      w.particles.emit('spark', b.x - p.facing * b.width * 0.4, b.y - 2, 0, -10, 0.4);
    if (f.slide <= 0 || p.mode !== 'run') {
      f.slide = 0;
      p.tuning = { ...p.tuning, runSpeed: undefined };
    }
  }
  if (f.fire > 0) {
    f.fire -= dt;
    w.particles.fire(b.x + p.facing * b.width * 0.5, b.y - b.height * 0.62, p.facing, w.rng.next);
  }
  if (w.paused || p.mode === 'held' || p.mode === 'sleep') return;
  chaseStep(a, dt, w);
  if (w.quiet) return;
  trickStep(a, dt, w);
  typingStep(a, dt, w);
  if (!w.prefs.climb || f.chase !== 0) {
    f.seek = null;
    return;
  }
  if (f.seek) seekStep(a, dt, w);
  else if (b.standingOn && CALM.has(p.mode)) {
    f.climbWait -= dt;
    if (f.climbWait <= 0) {
      f.climbWait = w.rng.range(15, 35);
      startSeek(a, w);
    }
  }
  if (b.standingOn && p.mode === 'walk' && !f.seek) {
    if (w.rng.chance(dt * 0.5)) startClimb(a, w);
    else if (b.standingOn !== GROUND_ID && w.rng.chance(dt * 0.05)) startHide(a, w);
  }
}

// ---- Pointer chase / flee ---------------------------------------------------------------------
function chaseStep(a: FunActor, dt: number, w: FunWorld): void {
  const f = a.fun;
  const p = a.pet;
  const b = p.body;
  f.chaseCool -= dt;
  const fresh = w.time - w.pointer.at < 1.2;
  const sp = a.spec.species;
  if (!w.prefs.chase || (!CHASERS.has(sp) && !FLEERS.has(sp))) return;
  const dx = w.pointer.x - b.x;
  const dy = w.pointer.y - (b.y - b.height / 2);
  const dist = Math.hypot(dx, dy);
  if (f.chase === 0) {
    if (!fresh || f.chaseCool > 0 || !b.standingOn || !CALM.has(p.mode)) return;
    if (CHASERS.has(sp) && dist < 260 && !w.quiet) {
      f.chase = w.rng.range(3, 6);
      emote(a, 'exclaim', w.time, 1);
      w.count('chase');
    } else if (FLEERS.has(sp) && dist < 110) {
      f.chase = -1.4;
      emote(a, 'exclaim', w.time, 1);
      w.count('chase');
    } else return;
  }
  if (f.chase < 0) {
    f.chase = Math.min(0, f.chase + dt);
    command(p, 'run', 0.3, b.x - Math.sign(dx || 1) * 100);
    if (f.chase === 0) f.chaseCool = w.rng.range(4, 8);
    return;
  }
  f.chase = Math.max(0, f.chase - dt * (fresh ? 1 : 2.5));
  if (f.chase === 0) {
    f.chaseCool = w.rng.range(8, 16);
    command(p, 'sit', w.rng.range(1, 3));
    return;
  }
  if (!b.standingOn) return;
  if (Math.abs(dx) > 22) command(p, 'run', 0.3, w.pointer.x);
  else if (dy < 0 && -dy < p.tuning.jumpHeight + b.height) {
    if (jump(p, 0, Math.max(30, -dy + 10))) emote(a, 'sparkle', w.time, 0.8);
  } else command(p, 'look', 0.4, w.pointer.x);
}

// ---- Species tricks ---------------------------------------------------------------------------
function trickStep(a: FunActor, dt: number, w: FunWorld): void {
  const f = a.fun;
  const p = a.pet;
  if (!w.prefs.tricks) return;
  f.trickWait -= dt;
  if (f.trickWait > 0 || !p.body.standingOn || !CALM.has(p.mode) || f.chase !== 0) return;
  f.trickWait = w.rng.range(25, 55);
  const sp = a.spec.species;
  if (sp === 'dragon' || sp === 'penguin' || sp === 'ghost') w.count('trick');
  if (sp === 'dragon') {
    if (command(p, 'look', 1.3)) f.fire = 1;
  } else if (sp === 'penguin') {
    f.slide = 1.6;
    p.tuning = { ...p.tuning, runSpeed: 170 };
    command(p, 'run', 1.6);
  } else if (sp === 'ghost') {
    f.vanish = 1;
  }
}

function ghostStep(a: FunActor, dt: number, w: FunWorld): void {
  const f = a.fun;
  const b = a.pet.body;
  if (f.vanish === 1) {
    f.alpha = Math.max(0, f.alpha - dt * 1.8);
    if (f.alpha === 0) {
      // Reappear somewhere else on the floor.
      b.x = w.rng.range(w.world.left + b.width, w.world.right - b.width);
      b.y = w.world.groundY;
      b.vx = 0;
      b.vy = 0;
      b.standingOn = GROUND_ID;
      b.apexY = b.y;
      f.vanish = 2;
    }
  } else if (f.vanish === 2) {
    f.alpha = Math.min(1, f.alpha + dt * 1.2);
    if (f.alpha === 1) f.vanish = 0;
  }
}

// ---- Climbing a window's side ----------------------------------------------------------------
/** A window side the animal could climb from where it stands (its top is high enough above). */
function climbable(q: Platform, p: FunActor['pet']): boolean {
  if (q.kind !== 'window' || q.bottom === undefined || q.ox === undefined || !q.ow) return false;
  const b = p.body;
  const up = b.y - q.y;
  // The side has to come down to about where the animal stands (a short hop is fine).
  return up >= p.tuning.jumpHeight * 0.9 && q.bottom >= b.y - p.tuning.jumpHeight * 0.8;
}

/** Picks a visible window side or a screen edge nearby and walks over to it. */
function startSeek(a: FunActor, w: FunWorld): void {
  const p = a.pet;
  const b = p.body;
  const options: { edge: number; wall: boolean }[] = [];
  const why = { windows: 0, low: 0, short: 0, hidden: 0, near: 0 };
  for (const q of w.platforms) {
    if (q.kind === 'window') why.windows++;
    if (!climbable(q, p)) {
      if (q.kind === 'window' && q.bottom !== undefined) {
        if (b.y - q.y < p.tuning.jumpHeight * 0.9) why.low++;
        else why.short++;
      }
      continue;
    }
    for (const edge of [q.ox!, q.ox! + q.ow!]) {
      const visible = edge === q.ox ? q.x1 <= edge + 2 : q.x2 >= edge - 2;
      const dist = Math.abs(edge - b.x);
      if (!visible) why.hidden++;
      else if (dist <= b.width || dist >= 600) why.near++;
      else options.push({ edge, wall: false });
    }
  }
  // The screen's own left and right edges can always be climbed (also with maximised windows).
  if (b.y >= w.world.groundY - 2)
    for (const edge of [w.world.left, w.world.right])
      if (Math.abs(edge - b.x) > b.width * 1.2) options.push({ edge, wall: true });
  if (!options.length) {
    w.note(
      `climb: nothing to climb (${why.windows} windows: ${why.low} top too low, ${why.short} bottom too high, ${why.hidden} sides hidden, ${why.near} sides too far or too close)`,
    );
    return;
  }
  const pick = options[w.rng.int(0, options.length - 1)]!;
  w.note(
    `climb: walking to ${pick.wall ? 'a screen edge' : 'a window side'} (${options.length} options)`,
  );
  if (command(p, 'walk', 25, pick.edge))
    a.fun.seek = { edge: pick.edge, left: 25, wall: pick.wall };
}

function seekStep(a: FunActor, dt: number, w: FunWorld): void {
  const s = a.fun.seek!;
  const p = a.pet;
  const b = p.body;
  s.left -= dt;
  const gap = (s.edge - b.x) * p.facing;
  if (p.mode !== 'walk' || !b.standingOn || s.left <= 0 || gap < 0) {
    a.fun.seek = null;
    return;
  }
  if (gap < b.width * 0.9) {
    a.fun.seek = null;
    if (s.wall) startWallClimb(a, w, s.edge);
    else startClimb(a, w);
  }
}

/** Climbs the screen's left or right edge, hangs there for a moment, then lets go. */
function startWallClimb(a: FunActor, w: FunWorld, edge: number): void {
  const p = a.pet;
  const b = p.body;
  p.facing = edge < b.x ? -1 : 1;
  if (!command(p, 'climb', 99)) return;
  b.standingOn = null;
  b.vx = 0;
  b.vy = 0;
  b.x = edge - p.facing * (a.reach ?? b.height * 0.45);
  const span = w.world.groundY - w.world.top;
  a.fun.climb = {
    platformId: 'wall',
    top: w.world.top + b.height + w.rng.range(0.05, 0.4) * span,
    rest: w.rng.range(3, 6),
  };
}

function startClimb(a: FunActor, w: FunWorld): void {
  const p = a.pet;
  const b = p.body;
  for (const q of w.platforms) {
    if (!climbable(q, p)) continue;
    const edge = p.facing === 1 ? q.ox! : q.ox! + q.ow!;
    const gap = (edge - b.x) * p.facing;
    if (gap < b.width * 0.05 || gap > b.width * 0.9) continue;
    // The edge must be visible (not under another window).
    if (p.facing === 1 ? q.x1 > edge + 2 : q.x2 < edge - 2) continue;
    if (!command(p, 'climb', 99)) return;
    b.standingOn = null;
    b.vx = 0;
    b.vy = 0;
    b.x = edge - p.facing * (a.reach ?? b.height * 0.45);
    a.fun.climb = { platformId: q.id, top: q.y };
    return;
  }
}

function climbStep(a: FunActor, dt: number, w: FunWorld): boolean {
  const c = a.fun.climb;
  const p = a.pet;
  const b = p.body;
  if (!c) return false;
  if (p.mode !== 'climb') {
    a.fun.climb = null;
    return false;
  }
  if (c.platformId === 'wall') {
    if (b.y > c.top) {
      b.y = Math.max(c.top, b.y - p.tuning.walkSpeed * 0.9 * dt);
      b.apexY = b.y;
      if (b.y === c.top) w.count('climb');
    } else {
      c.rest = (c.rest ?? 0) - dt;
      if ((c.rest ?? 0) <= 0) {
        // Let go: fall back down (a long fall may make it dizzy).
        a.fun.climb = null;
        b.vx = -p.facing * 40;
        b.vy = 0;
        b.apexY = b.y;
        p.mode = 'fall';
        p.modeTime = 0;
        return false;
      }
    }
    return true;
  }
  const q = w.platforms.find((x) => x.id === c.platformId);
  if (!q) {
    // The window moved away: let go.
    a.fun.climb = null;
    p.mode = 'fall';
    p.modeTime = 0;
    return false;
  }
  b.y -= p.tuning.walkSpeed * 0.9 * dt;
  b.apexY = b.y;
  if (b.y <= q.y) {
    b.y = q.y;
    b.x = Math.min(Math.max(b.x + p.facing * b.width * 0.7, q.x1 + 4), q.x2 - 4);
    b.standingOn = q.id;
    b.apexY = b.y;
    a.fun.climb = null;
    w.count('climb');
    p.mode = 'idle';
    p.timer = w.rng.range(0.6, 1.5);
    p.modeTime = 0;
  }
  return true;
}

// ---- Peeking from behind a window -------------------------------------------------------------
function startHide(a: FunActor, w: FunWorld): void {
  const b = a.pet.body;
  const q = w.platforms.find((x) => x.id === b.standingOn);
  if (!q || q.kind !== 'window') return;
  if (command(a.pet, 'look', 99)) a.fun.hide = { edge: q.y, depth: 0, left: w.rng.range(4, 8) };
}

function hideStep(a: FunActor, dt: number, w: FunWorld): boolean {
  const h = a.fun.hide;
  const p = a.pet;
  if (!h) return false;
  const stillOn = w.platforms.some((x) => x.id === p.body.standingOn);
  if (p.mode !== 'look' || !stillOn) {
    a.fun.hide = null;
    return false;
  }
  h.left -= dt;
  h.depth = h.left > 0.6 ? Math.min(0.62, h.depth + dt * 1.5) : Math.max(0, h.depth - dt * 1.5);
  if (w.rng.chance(dt * 0.6)) p.facing = p.facing === 1 ? -1 : 1;
  if (h.left <= 0 && h.depth === 0) {
    a.fun.hide = null;
    command(p, 'idle', 0.5);
  }
  return true;
}

// ---- Typing -----------------------------------------------------------------------------------
function typingStep(a: FunActor, dt: number, w: FunWorld): void {
  const f = a.fun;
  if (!w.typing || !w.prefs.typing) return;
  f.typingWait -= dt;
  if (f.typingWait > 0) return;
  const p = a.pet;
  // The keyboard is "below the middle of the screen".
  const mid = (w.world.left + w.world.right) / 2;
  if (w.typing === 1) {
    f.typingWait = w.rng.range(6, 12);
    if (p.mode === 'idle' || p.mode === 'walk' || p.mode === 'sit') command(p, 'look', 2.5, mid);
  } else {
    f.typingWait = w.rng.range(2.5, 5);
    if (CALM.has(p.mode) && jump(p, 0, p.tuning.jumpHeight * 0.3))
      emote(a, w.rng.chance(0.5) ? 'sparkle' : 'exclaim', w.time, 1.2);
  }
}

/** Clicked many times in a row: grumpy. Returns true when it got annoyed. */
export function notePoke(a: FunActor, now: number): boolean {
  a.fun.pokes = [...a.fun.pokes.filter((t) => now - t < 3), now];
  if (a.fun.pokes.length >= 5) {
    a.fun.pokes = [];
    emote(a, 'angry', now, 2);
    return true;
  }
  emote(a, 'sparkle', now, 1);
  return false;
}
