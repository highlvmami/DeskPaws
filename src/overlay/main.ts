import type { OverlayDisplay } from '@core/geometry';
import type { AnimalSpec, AppState } from '@core/ipc';
import { socialTick } from '@world/social';
import { createRng } from '@core/rng';
import { computeWorldBounds, type WorldBounds } from '@world/ground';
import { GROUND_ID, groundPlatform, platformBelow, type Platform } from '@world/platforms';
import { platformShift } from '@world/surfaces';
import { releaseVelocity, type PointerSample } from '@world/physics';
import {
  command,
  createPet,
  jump,
  holdAt,
  petHitbox,
  pickUp,
  poke,
  release,
  resizePet,
  stepPet,
  type Pet,
} from '@world/pet';
import { PET_SCALE, type AnimalPack, type PetSize } from '@core/pack';
import { accessoryPos, ACCESSORY_ART, headAnchors, type HeadAnchor } from '@core/accessories';
import { FULL_NEEDS, moodOf } from '@core/care';
import { activityWeights, DEFAULT_PREFS, type Prefs } from '@core/prefs';
import { FOCUS_OFF, IDLE_SYSTEM, type FocusState, type SystemStatus } from '@core/system';
import { accessories, bakeCareArt, drawBubble, icons, moodIcon, type BubbleIcon } from './care';
import { frameIdFor } from '@core/packArt';
import { bakePack } from './art';
import { bridge, log } from './bridge';
import { GameLoop } from './loop';
import { Particles } from './particles';
import { seasonalWeather, Weather } from './weather';

/** Logical pixels per sprite pixel: classic 3, mini 2 (Settings → Animal size). */
let scale = PET_SCALE.classic;

const canvas = document.getElementById('world') as HTMLCanvasElement;
const ctx = canvas.getContext('2d', { alpha: true })!;

let display: OverlayDisplay;
let world: WorldBounds;
let platforms: Platform[] = [];

/** One animal on this monitor. */
interface Actor {
  spec: AnimalSpec;
  pack: AnimalPack;
  pet: Pet;
  prev: { x: number; y: number };
  frames: Map<string, ImageBitmap>;
  anchors: Map<string, HeadAnchor>;
  /** Last head anchor drawn (frames without one reuse it). */
  anchor: HeadAnchor | null;
  bubble: { icon: BubbleIcon; at: number; until: number } | null;
  /** Seconds until the animal may mention its mood again. */
  moodWait: number;
  quietWait: number;
  /** Seconds until the next dance hop while music plays. */
  danceWait: number;
}
let actors: Actor[] = [];
let packs: AnimalPack[] = [];
/** The actor under the pointer / being dragged. */
let grabbed: Actor | null = null;
let animTime = 0;
let interactive = false;
let paused = false;
const particles = new Particles();
const weather = new Weather();
const rng = createRng((Date.now() ^ 0x5eed) >>> 0);

// Drag state
let dragging = false;
let dragMoved = false;
let samples: PointerSample[] = [];

/** Icon tops and window edges on this monitor (from the Win32 worker via main). */
let surfaces: Platform[] = [];
let prefs: Prefs = DEFAULT_PREFS;
let system: SystemStatus = IDLE_SYSTEM;
let focus: FocusState = FOCUS_OFF;

/** Activity level after battery / night / busy adjustments. */
function effectiveActivity(): Prefs['activity'] {
  if (focus.phase === 'break') return 'lively';
  if ((prefs.nightMode && system.night) || (prefs.batterySaver && system.onBattery)) return 'calm';
  return prefs.activity;
}
/** Animals keep still: focus running or a busy computer. */
const quiet = (): boolean => focus.phase === 'focus' || (prefs.quietWhenBusy && system.busy);

function rebuildWorld(): void {
  world = computeWorldBounds(display);
  const climbable = prefs.climb ? surfaces : [];
  const next = [groundPlatform(world), ...climbable.filter((p) => p.y < world.groundY - 4)];
  // A dragged window carries the animals standing on it.
  for (const a of actors) {
    const b = a.pet.body;
    if (!b.standingOn || b.standingOn === GROUND_ID) continue;
    const shift = platformShift(platforms, next, b.standingOn, b.x);
    if (shift) {
      b.x += shift.dx;
      a.prev.x += shift.dx;
      b.standingOn = shift.id;
    }
  }
  platforms = next;
}

function resize(): void {
  const dpr = window.devicePixelRatio || 1;
  canvas.width = Math.round(window.innerWidth * dpr);
  canvas.height = Math.round(window.innerHeight * dpr);
  ctx.imageSmoothingEnabled = false;
}

let socialTimer = 0;

function update(dt: number): void {
  particles.update(dt);
  flash = Math.max(0, flash - dt * 4);
  weather.update(dt, window.innerWidth, window.innerHeight, rng.next);
  animTime += dt;
  socialTimer -= dt;
  if (socialTimer <= 0 && actors.length > 1 && prefs.social && !quiet()) {
    socialTimer = 0.5;
    for (const ev of socialTick(
      actors.map((a) => ({ id: a.spec.id, species: a.spec.species, pet: a.pet })),
      rng,
      platforms,
    )) {
      if (ev.type === 'hearts') particles.heart(ev.x, ev.y);
      log('debug', 'social', ev.text);
    }
  }
  for (const a of actors) {
    careStep(a, dt);
    danceStep(a, dt);
    a.prev = { x: a.pet.body.x, y: a.pet.body.y };
    for (const e of stepPet(a.pet, dt, platforms, world, rng)) {
      if (e.type === 'landed' && e.fall !== 'short') {
        particles.dust(e.x, e.y, e.fall === 'high' ? 1 : 0.5, rng.next);
        log('debug', 'physics', `${a.spec.species} landed (${e.fall} fall)`);
      }
    }
  }
}

function say(a: Actor, icon: BubbleIcon, seconds = 3.5): void {
  a.bubble = { icon, at: animTime, until: animTime + seconds };
}

/** Music playing: little hops on the beat-ish, with notes. Sleepers keep sleeping. */
function danceStep(a: Actor, dt: number): void {
  if (!prefs.music || !system.music || quiet() || paused) return;
  a.danceWait -= dt;
  if (a.danceWait > 0) return;
  a.danceWait = rng.range(0.8, 1.6);
  const p = a.pet;
  if (p.mode !== 'idle' && p.mode !== 'sit' && p.mode !== 'walk') return;
  if (rng.chance(0.25)) p.facing = p.facing === 1 ? -1 : 1;
  if (jump(p, 0, p.tuning.jumpHeight * 0.25) && rng.chance(0.6))
    particles.note(p.body.x, p.body.y - p.body.height - 4, rng.next);
}

/** A Windows notification popped up: the animal nearest the corner turns and looks. */
function noticeReact(): void {
  if (!display.primary || paused || !actors.length) return;
  const a = actors.reduce((best, x) => (x.pet.body.x > best.pet.body.x ? x : best));
  const p = a.pet;
  if (p.mode === 'held') return;
  if (p.mode === 'sleep') poke(p);
  p.facing = 1;
  jump(p, 0, p.tuning.jumpHeight * 0.3);
  if (prefs.bubbles) say(a, 'bell', 3);
}

/** Needs show up as behaviour: a tired animal naps, a needy one says so now and then. */
function careStep(a: Actor, dt: number): void {
  if (a.bubble && animTime > a.bubble.until) a.bubble = null;
  a.quietWait -= dt;
  if (quiet() && a.quietWait <= 0) {
    a.quietWait = rng.range(3, 6);
    const p = a.pet;
    if (p.mode === 'walk' || p.mode === 'run' || p.mode === 'idle' || p.mode === 'sit')
      command(p, 'sleep', rng.range(40, 90));
  }
  a.moodWait -= dt;
  if (a.moodWait > 0) return;
  a.moodWait = rng.range(25, 50);
  const needs = a.spec.needs ?? FULL_NEEDS;
  const mood = moodOf(needs);
  const p = a.pet;
  if (mood === 'tired' && (p.mode === 'idle' || p.mode === 'sit' || p.mode === 'walk')) {
    command(p, 'sleep', rng.range(25, 45));
    return;
  }
  const icon = moodIcon(mood, a.spec.species);
  if (icon && p.mode !== 'sleep' && prefs.bubbles && !quiet()) say(a, icon);
}

/** Reacts to care given from the control window (needs went up since the last state). */
function careReact(a: Actor, before: AnimalSpec['needs'], after: AnimalSpec['needs']): void {
  if (!before || !after) return;
  const p = a.pet;
  if (after.hunger - before.hunger > 10) {
    command(p, 'eat', 2.4);
    say(a, 'heart', 2.5);
    particles.heart(p.body.x, p.body.y - p.body.height - 6);
  } else if (after.happiness - before.happiness > 10) {
    if (p.mode === 'sleep') poke(p);
    else jump(p, 0, p.tuning.jumpHeight * 0.6);
    say(a, 'heart', 2.5);
    particles.heart(p.body.x, p.body.y - p.body.height - 6);
  }
}

function drawShadow(x: number, y: number, size: number, dpr: number, px: number): void {
  const below = platformBelow(x, y, platforms);
  if (!below) return;
  const dist = Math.max(0, below.y - y);
  const k = Math.min(dist / 420, 0.7);
  const w = Math.round((size * 0.75 * (1 - k)) / px) * px;
  const alpha = 0.32 * (1 - Math.min(dist / 520, 0.75));
  const sx = Math.round(x * dpr - w / 2);
  const sy = Math.round(below.y * dpr - px);
  ctx.fillStyle = `rgba(20, 10, 30, ${alpha})`;
  // Pixel ellipse: a wide middle row with shorter rows above/below.
  ctx.fillRect(sx + px, sy - px, Math.max(0, w - 2 * px), px);
  ctx.fillRect(sx, sy, w, px);
}

function drawDizzyStars(cx: number, top: number, dpr: number, px: number): void {
  ctx.fillStyle = '#ffd65c';
  for (let i = 0; i < 3; i++) {
    const a = animTime * 5 + (i * Math.PI * 2) / 3;
    const x = Math.round(cx * dpr + Math.cos(a) * 9 * px);
    const y = Math.round(top * dpr - 3 * px + Math.sin(a) * 2 * px);
    ctx.fillRect(x - px, y, px * 3, px);
    ctx.fillRect(x, y - px, px, px * 3);
  }
}

/** Little pixel "Z"s drifting up from a sleeping animal. */
function drawZzz(cx: number, top: number, dpr: number, px: number): void {
  const p = Math.max(1, Math.round(px * 0.67));
  for (let i = 0; i < 3; i++) {
    const t = (animTime * 0.45 + i / 3) % 1;
    const s = (i === 1 ? 4 : 3) * p;
    const x = Math.round(cx * dpr + (t * 10 + Math.sin(t * 6) * 3) * px);
    const y = Math.round(top * dpr - t * 22 * px);
    ctx.globalAlpha = t < 0.15 ? t / 0.15 : 1 - (t - 0.15) / 0.85;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(x, y, s, p);
    ctx.fillRect(x, y + s - p, s, p);
    for (let k = 1; k < s / p - 1; k++) ctx.fillRect(x + s - p - k * p, y + k * p, p, p);
  }
  ctx.globalAlpha = 1;
}

function render(alpha: number): void {
  const dpr = window.devicePixelRatio || 1;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingEnabled = false;
  // Integer device-pixel scale keeps pixels square at 125%/150%/175% DPI too.
  const px = Math.max(1, Math.round(scale * dpr));
  for (const actor of actors) {
    const { pet, pack, prev, frames } = actor;
    const size = pack.sprites.size * px;
    const x = pet.mode === 'held' ? pet.body.x : prev.x + (pet.body.x - prev.x) * alpha;
    const y = pet.mode === 'held' ? pet.body.y : prev.y + (pet.body.y - prev.y) * alpha;
    if (pet.mode !== 'held') drawShadow(x, y, pet.body.width * dpr * 1.1, dpr, px);

    // Light squash on hard landings (the land animation does the rest).
    const sq = pet.squash * 0.12;
    const w = Math.round((size * (1 + sq)) / px) * px;
    const h = Math.round((size * (1 - sq)) / px) * px;
    const dx = Math.round(x * dpr - w / 2);
    // The held sprite hangs from the scruff: its top sits at the cursor.
    const dy =
      pet.mode === 'held'
        ? Math.round((y - pet.body.height * 0.75) * dpr - 4 * px)
        : Math.round(y * dpr - h);
    const frameId = frameIdFor(pack.sprites, pet.mode, pet.modeTime, pet.body.vy);
    const frame = frames.get(frameId);
    const acc = actor.spec.accessory;
    const accBmp = acc && acc !== 'none' ? accessories.get(acc) : undefined;
    const anchor = actor.anchors.get(frameId) ?? actor.anchor;
    actor.anchor = anchor;

    if (frame) {
      ctx.save();
      if (pet.mode === 'held') {
        // Dangling sway around the grab point.
        const sway = Math.sin(animTime * 5) * 0.1;
        const gx = Math.round(x * dpr);
        ctx.translate(gx, dy);
        ctx.rotate(sway);
        ctx.translate(-gx, -dy);
      }
      if (pet.facing === -1) {
        ctx.translate(dx + w, dy);
        ctx.scale(-1, 1);
        ctx.drawImage(frame, 0, 0, w, h);
        if (accBmp && anchor)
          drawAccessory(
            accBmp,
            acc as Exclude<typeof acc, 'none' | undefined>,
            anchor,
            0,
            0,
            w / size,
            px,
          );
      } else {
        ctx.drawImage(frame, dx, dy, w, h);
        if (accBmp && anchor)
          drawAccessory(
            accBmp,
            acc as Exclude<typeof acc, 'none' | undefined>,
            anchor,
            dx,
            dy,
            w / size,
            px,
          );
      }
      ctx.restore();
    }
    if (actor.bubble && pet.mode !== 'held') {
      const icon = icons.get(actor.bubble.icon);
      const top = anchor ? dy + (anchor.top - (accBmp ? 4 : 0)) * px : dy;
      const bx = anchor
        ? dx + (pet.facing === 1 ? anchor.x : pack.sprites.size - 1 - anchor.x) * px
        : x * dpr;
      if (icon) drawBubble(ctx, icon, bx, top, px, (animTime - actor.bubble.at) / 3);
    }
    const headY = y - pet.body.height;
    if (pet.mode === 'dizzy') drawDizzyStars(x, headY, dpr, px);
    if (pet.mode === 'sleep') drawZzz(x + (pet.facing * pet.body.width) / 3, headY, dpr, px);
  }
  particles.draw(ctx, dpr, px);
  weather.draw(ctx, dpr, px);
  if (flash > 0) {
    ctx.fillStyle = `rgba(255, 255, 255, ${flash * 0.35})`;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
}

function drawAccessory(
  bmp: ImageBitmap,
  acc: Exclude<NonNullable<AnimalSpec['accessory']>, 'none'>,
  anchor: HeadAnchor,
  ox: number,
  oy: number,
  stretch: number,
  px: number,
): void {
  const pos = accessoryPos(ACCESSORY_ART[acc], anchor);
  ctx.drawImage(
    bmp,
    Math.round(ox + pos.x * px * stretch),
    Math.round(oy + pos.y * px),
    bmp.width * px,
    bmp.height * px,
  );
}

/** Camera flash after a photo (1 → 0). */
let flash = 0;

/**
 * Photo of the animals on a small backdrop: crops the overlay canvas around them. Only the
 * animals are in it, never the user's desktop.
 */
function snapshot(): string | null {
  const dpr = window.devicePixelRatio || 1;
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const { pet } of actors) {
    const hb = petHitbox(pet);
    x0 = Math.min(x0, hb.x);
    y0 = Math.min(y0, hb.y - hb.height * 0.8);
    x1 = Math.max(x1, hb.x + hb.width);
    y1 = Math.max(y1, hb.y + hb.height);
  }
  const pad = 36;
  x0 = Math.max(0, x0 - pad);
  y0 = Math.max(0, y0 - pad);
  x1 = Math.min(window.innerWidth, x1 + pad);
  y1 = Math.min(window.innerHeight, y1 + 10);
  const w = Math.round((x1 - x0) * dpr);
  const h = Math.round((y1 - y0) * dpr);
  if (w < 8 || h < 8) return null;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d')!;
  const sky = g.createLinearGradient(0, 0, 0, h);
  const night = system.night;
  sky.addColorStop(0, night ? '#1e1a3a' : '#8ec5ff');
  sky.addColorStop(1, night ? '#3b3466' : '#d8ecff');
  g.fillStyle = sky;
  g.fillRect(0, 0, w, h);
  const px = Math.max(1, Math.round(scale * dpr));
  g.fillStyle = night ? '#2c5a3a' : '#7cc46a';
  g.fillRect(0, h - 4 * px, w, 4 * px);
  g.fillStyle = night ? '#244a30' : '#5fa85a';
  for (let x = 0; x < w; x += 6 * px) g.fillRect(x, h - 4 * px, 3 * px, px);
  g.imageSmoothingEnabled = false;
  g.drawImage(canvas, Math.round(x0 * dpr), Math.round(y0 * dpr), w, h, 0, 0, w, h);
  return c.toDataURL('image/png');
}

const loop = new GameLoop(update, render);

/** Spawns / removes animals to match the saved list (all live on the primary monitor for now). */
let syncing = Promise.resolve();
function syncActors(specs: AnimalSpec[]): Promise<void> {
  syncing = syncing.then(async () => {
    const wanted = display.primary ? specs : [];
    const gone = actors.filter((a) => !wanted.some((w) => w.id === a.spec.id));
    for (const a of gone) {
      particles.heart(a.pet.body.x, a.pet.body.y - a.pet.body.height);
      if (grabbed === a) {
        grabbed = null;
        dragging = false;
      }
    }
    actors = actors.filter((a) => !gone.includes(a));
    for (const spec of wanted) {
      const have = actors.find((a) => a.spec.id === spec.id);
      if (have) {
        const old = have.spec;
        have.spec = spec;
        if ((old.color ?? null) !== (spec.color ?? null))
          have.frames = await bakePack(have.pack, spec.variant, spec.color);
        careReact(have, old.needs, spec.needs);
        continue;
      }
      const pack = packs.find((p) => p.manifest.id === spec.species);
      if (!pack) continue;
      const m = pack.manifest;
      const pet = createPet(
        world,
        rng,
        m.hitbox.width * scale,
        m.tuning,
        m.hitbox.height * scale,
        activityWeights(m.behaviour.idle, effectiveActivity()),
      );
      const frames = await bakePack(pack, spec.variant, spec.color);
      actors.push({
        spec,
        pack,
        pet,
        prev: { x: pet.body.x, y: pet.body.y },
        frames,
        anchors: headAnchors(pack.sprites),
        anchor: null,
        bubble: null,
        moodWait: rng.range(4, 12),
        quietWait: 0,
        danceWait: rng.range(0, 1.5),
      });
      log('success', 'world', `A ${m.id} (${spec.variant}) arrived`);
    }
  });
  return syncing;
}

function applyPrefs(s: AppState): void {
  const old = prefs;
  const before = effectiveActivity();
  const wasFocus = focus.phase;
  prefs = s.prefs;
  system = s.system;
  focus = s.focus;
  const level = effectiveActivity();
  if (before !== level)
    for (const a of actors) a.pet.idle = activityWeights(a.pack.manifest.behaviour.idle, level);
  if (old.climb !== prefs.climb && world) rebuildWorld();
  const saving = prefs.batterySaver && system.onBattery;
  loop.minFrameMs = saving ? 33 : 0;
  weather.density = saving ? 0.5 : 1;
  weather.set(
    prefs.weather === 'off'
      ? null
      : prefs.weather === 'season'
        ? seasonalWeather(new Date().getMonth())
        : prefs.weather,
  );
  // Focus over: everyone wakes up.
  if (wasFocus === 'focus' && focus.phase !== 'focus')
    for (const a of actors) if (a.pet.mode === 'sleep') poke(a.pet);
}

function applySize(size: PetSize): void {
  const next = PET_SCALE[size];
  if (next === scale) return;
  scale = next;
  for (const { pet, pack } of actors)
    resizePet(pet, pack.manifest.hitbox.width * scale, pack.manifest.hitbox.height * scale);
}

function applyPaused(p: boolean): void {
  paused = p;
  if (paused) {
    loop.stop();
    for (const { pet } of actors) if (pet.mode === 'held') release(pet, 0, 0);
    dragging = false;
    // Hide while paused so nothing is left drawn on the desktop.
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setInteractive(false);
  } else loop.start();
}

// ---- Click-through hit-testing + drag & throw ----------------------------------------------
function setInteractive(on: boolean): void {
  if (on === interactive) return;
  interactive = on;
  bridge.send('overlay:set-interactive', { interactive: on });
}

/** Top-most animal under the pointer (drawn last = on top). */
function hitTest(clientX: number, clientY: number): Actor | null {
  if (paused) return null;
  const pad = 3;
  for (let i = actors.length - 1; i >= 0; i--) {
    const hb = petHitbox(actors[i]!.pet);
    if (
      clientX >= hb.x - pad &&
      clientX <= hb.x + hb.width + pad &&
      clientY >= hb.y - pad &&
      clientY <= hb.y + hb.height + pad
    )
      return actors[i]!;
  }
  return null;
}

window.addEventListener('pointermove', (e) => {
  const pet = grabbed?.pet;
  if (dragging && pet) {
    samples.push({ x: e.clientX, y: e.clientY, t: performance.now() });
    if (samples.length > 12) samples.shift();
    if (!dragMoved && Math.hypot(e.clientX - samples[0]!.x, e.clientY - samples[0]!.y) > 4) {
      dragMoved = true;
      pickUp(pet);
    }
    if (dragMoved) holdAt(pet, e.clientX, e.clientY);
    return;
  }
  // While not dragging, the window is only clickable over the animal.
  setInteractive(!!hitTest(e.clientX, e.clientY));
});

window.addEventListener('pointerdown', (e) => {
  const hit = e.button === 0 ? hitTest(e.clientX, e.clientY) : null;
  if (!hit) return;
  grabbed = hit;
  // Bring the grabbed animal to the front.
  actors = [...actors.filter((a) => a !== hit), hit];
  dragging = true;
  dragMoved = false;
  samples = [{ x: e.clientX, y: e.clientY, t: performance.now() }];
  canvas.setPointerCapture(e.pointerId);
});

window.addEventListener('pointerup', (e) => {
  const pet = grabbed?.pet;
  if (!dragging || !pet) return;
  dragging = false;
  if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
  if (dragMoved) {
    const v = releaseVelocity(samples);
    release(pet, v.vx, v.vy);
    log('debug', 'physics', `Thrown (${Math.round(Math.hypot(v.vx, v.vy))} DIP/s)`);
  } else {
    // A click: a sleeping cat wakes up and stretches, others do a happy hop. Always a heart.
    poke(pet);
    particles.heart(pet.body.x, pet.body.y - pet.body.height - 6);
    say(grabbed!, 'heart', 1.8);
    bridge.send('care:petted', { id: grabbed!.spec.id });
  }
  setInteractive(!!hitTest(e.clientX, e.clientY));
});

document.addEventListener('mouseleave', () => {
  if (!dragging) setInteractive(false);
});

// ---- Entity snapshot for the control window (2 Hz, tiny payload) ---------------------------
setInterval(() => {
  bridge.send('world:entities', {
    entities: actors.map(({ spec, pet }) => ({
      id: spec.id,
      kind: spec.species,
      name: spec.variant,
      state: paused ? 'paused' : pet.mode,
      x: Math.round(pet.body.x),
      y: Math.round(pet.body.y),
      facing: pet.facing,
    })),
  });
}, 500);

// ---- Errors from this renderer go to the unified log ----------------------------------------
window.addEventListener('error', (e) => log('error', 'overlay', e.message, e.error));
window.addEventListener('unhandledrejection', (e) =>
  log('error', 'overlay', 'Unhandled rejection', e.reason),
);

async function boot(): Promise<void> {
  display = await bridge.invoke('overlay:get-display');
  rebuildWorld();
  resize();
  const s0 = await bridge.invoke('app:get-state');
  scale = PET_SCALE[s0.petSize];
  packs = await bridge.invoke('packs:list');
  await bakeCareArt();
  await syncActors(s0.animals);
  bridge.on('overlay:display', (d) => {
    display = d;
    rebuildWorld();
    resize();
    log('info', 'world', `World bounds updated (display ${d.displayId})`, JSON.stringify(world));
  });
  bridge.on('packs:changed', () => {
    void bridge.invoke('packs:list').then(async (list) => {
      packs = list;
      await syncActors((await bridge.invoke('app:get-state')).animals);
    });
  });
  bridge.on('photo:snap', () => {
    if (!actors.length || paused) return;
    const url = snapshot();
    if (url) bridge.send('photo:data', { dataUrl: url });
    flash = 1;
  });
  bridge.on('world:notice', noticeReact);
  bridge.on('world:say', ({ icon }) => {
    actors.forEach((a, i) =>
      setTimeout(() => {
        if (a.pet.mode === 'sleep' && icon !== 'heart') poke(a.pet);
        say(a, icon, 5);
      }, i * 400),
    );
  });
  bridge.on('world:platforms', (list) => {
    surfaces = list;
    rebuildWorld();
  });
  surfaces = await bridge.invoke('world:get-platforms');
  rebuildWorld();
  applyPrefs(s0);
  bridge.on('app:state', (s: AppState) => {
    applyPrefs(s);
    if (s.paused !== paused) applyPaused(s.paused);
    applySize(s.petSize);
    void syncActors(s.animals);
  });
  window.addEventListener('resize', resize);

  const s = await bridge.invoke('app:get-state');
  log(
    'success',
    'overlay',
    `Overlay ready on display ${display.displayId}${display.primary ? ' (primary)' : ''}`,
    JSON.stringify(world),
  );
  applyPaused(s.paused);
}

boot().catch((e) => log('error', 'overlay', 'Overlay boot failed', e));
