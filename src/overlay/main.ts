import type { OverlayDisplay } from '@core/geometry';
import type { AppState } from '@core/ipc';
import { createRng } from '@core/rng';
import { computeWorldBounds, type WorldBounds } from '@world/ground';
import { groundPlatform, platformBelow, type Platform } from '@world/platforms';
import { releaseVelocity, type PointerSample } from '@world/physics';
import { createPet, holdAt, jump, petHitbox, pickUp, release, stepPet, type Pet } from '@world/pet';
import { bakeFrames, PLACEHOLDER_FRAMES, PLACEHOLDER_SIZE } from './art';
import { bridge, log } from './bridge';
import { GameLoop } from './loop';
import { Particles } from './particles';

/** Logical sprite scale (2x/3x/4x setting arrives in Stage 7). */
const SCALE = 3;

const canvas = document.getElementById('world') as HTMLCanvasElement;
const ctx = canvas.getContext('2d', { alpha: true })!;

let display: OverlayDisplay;
let world: WorldBounds;
let platforms: Platform[] = [];
let pet: Pet | null = null;
let prev = { x: 0, y: 0 };
let frames: ImageBitmap[] = [];
let animTime = 0;
let interactive = false;
let paused = false;
const particles = new Particles();
const rng = createRng((Date.now() ^ 0x5eed) >>> 0);

// Drag state
let dragging = false;
let dragMoved = false;
let samples: PointerSample[] = [];

function rebuildWorld(): void {
  world = computeWorldBounds(display);
  // Stage 4 adds desktop icons and window tops here.
  platforms = [groundPlatform(world)];
}

function resize(): void {
  const dpr = window.devicePixelRatio || 1;
  canvas.width = Math.round(window.innerWidth * dpr);
  canvas.height = Math.round(window.innerHeight * dpr);
  ctx.imageSmoothingEnabled = false;
}

function update(dt: number): void {
  particles.update(dt);
  if (!pet) return;
  prev = { x: pet.body.x, y: pet.body.y };
  animTime += dt;
  for (const e of stepPet(pet, dt, platforms, world, rng)) {
    if (e.type === 'landed') {
      if (e.fall !== 'short') particles.dust(e.x, e.y, e.fall === 'high' ? 1 : 0.5, rng.next);
      if (e.fall !== 'short') log('debug', 'physics', `Landed (${e.fall} fall)`);
    }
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

function render(alpha: number): void {
  const dpr = window.devicePixelRatio || 1;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingEnabled = false;
  // Integer device-pixel scale keeps pixels square at 125%/150%/175% DPI too.
  const px = Math.max(1, Math.round(SCALE * dpr));
  if (pet) {
    const size = PLACEHOLDER_SIZE * px;
    const x = pet.mode === 'held' ? pet.body.x : prev.x + (pet.body.x - prev.x) * alpha;
    const y = pet.mode === 'held' ? pet.body.y : prev.y + (pet.body.y - prev.y) * alpha;
    drawShadow(x, y, size, dpr, px);

    // Squash & stretch: wider/shorter on landing, taller while falling fast.
    const falling = pet.mode === 'fall' && pet.body.vy > 600;
    const sq = pet.squash * 0.28;
    const sx = 1 + sq - (falling ? 0.08 : 0);
    const sy = 1 - sq + (falling ? 0.12 : 0);
    const w = Math.round((size * sx) / px) * px;
    const h = Math.round((size * sy) / px) * px;
    const dx = Math.round(x * dpr - w / 2);
    const dy = Math.round(y * dpr - h);
    const frame =
      pet.mode === 'walk' ? frames[Math.floor(animTime * 8) % frames.length]! : frames[0]!;

    ctx.save();
    if (pet.mode === 'held') {
      // Dangling sway around the grab point.
      const sway = Math.sin(animTime * 6) * 0.12;
      ctx.translate(Math.round(x * dpr), Math.round((y - pet.body.height * 0.75) * dpr));
      ctx.rotate(sway);
      ctx.translate(-Math.round(x * dpr), -Math.round((y - pet.body.height * 0.75) * dpr));
    }
    if (pet.facing === -1) {
      ctx.translate(dx + w, dy);
      ctx.scale(-1, 1);
      ctx.drawImage(frame, 0, 0, w, h);
    } else ctx.drawImage(frame, dx, dy, w, h);
    ctx.restore();
    if (pet.mode === 'dizzy') drawDizzyStars(x, y - pet.body.height, dpr, px);
  }
  particles.draw(ctx, dpr, px);
}

const loop = new GameLoop(update, render);

function applyPaused(p: boolean): void {
  paused = p;
  if (paused) {
    loop.stop();
    if (pet && pet.mode === 'held') release(pet, 0, 0);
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

function hitTest(clientX: number, clientY: number): boolean {
  if (!pet || paused) return false;
  const pad = 3;
  const hb = petHitbox(pet);
  return (
    clientX >= hb.x - pad &&
    clientX <= hb.x + hb.width + pad &&
    clientY >= hb.y - pad &&
    clientY <= hb.y + hb.height + pad
  );
}

window.addEventListener('pointermove', (e) => {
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
  setInteractive(hitTest(e.clientX, e.clientY));
});

window.addEventListener('pointerdown', (e) => {
  if (!pet || e.button !== 0 || !hitTest(e.clientX, e.clientY)) return;
  dragging = true;
  dragMoved = false;
  samples = [{ x: e.clientX, y: e.clientY, t: performance.now() }];
  canvas.setPointerCapture(e.pointerId);
});

window.addEventListener('pointerup', (e) => {
  if (!dragging || !pet) return;
  dragging = false;
  if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
  if (dragMoved) {
    const v = releaseVelocity(samples);
    release(pet, v.vx, v.vy);
    log('debug', 'physics', `Thrown (${Math.round(Math.hypot(v.vx, v.vy))} DIP/s)`);
  } else {
    // A simple click: a little hop and a heart (species reactions arrive with packs).
    jump(pet, 0);
    particles.heart(pet.body.x, pet.body.y - pet.body.height - 6);
  }
  setInteractive(hitTest(e.clientX, e.clientY));
});

document.addEventListener('mouseleave', () => {
  if (!dragging) setInteractive(false);
});

// ---- Entity snapshot for the control window (2 Hz, tiny payload) ---------------------------
setInterval(() => {
  if (!pet) {
    bridge.send('world:entities', { entities: [] });
    return;
  }
  bridge.send('world:entities', {
    entities: [
      {
        id: `placeholder-${display.displayId}`,
        kind: 'placeholder',
        name: 'placeholder',
        state: paused ? 'paused' : pet.mode,
        x: Math.round(pet.body.x),
        y: Math.round(pet.body.y),
        facing: pet.facing,
      },
    ],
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
  frames = await bakeFrames(PLACEHOLDER_FRAMES);
  // Only the primary monitor gets the placeholder for now.
  if (display.primary) {
    pet = createPet(world, rng, PLACEHOLDER_SIZE * SCALE);
    prev = { x: pet.body.x, y: pet.body.y };
  }

  bridge.on('overlay:display', (d) => {
    display = d;
    rebuildWorld();
    resize();
    log('info', 'world', `World bounds updated (display ${d.displayId})`, JSON.stringify(world));
  });
  bridge.on('app:state', (s: AppState) => {
    if (s.paused !== paused) applyPaused(s.paused);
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
