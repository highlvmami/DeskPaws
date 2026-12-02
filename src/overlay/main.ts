import type { OverlayDisplay } from '@core/geometry';
import type { AppState } from '@core/ipc';
import { createRng } from '@core/rng';
import { computeWorldBounds, type WorldBounds } from '@world/ground';
import {
  createWalker,
  hop,
  stepWalker,
  walkerHitbox,
  type WalkerState,
} from '@world/placeholderWalker';
import { bakeFrames, PLACEHOLDER_FRAMES, PLACEHOLDER_SIZE } from './art';
import { bridge, log } from './bridge';
import { GameLoop } from './loop';

/** Logical sprite scale (2x/3x/4x setting arrives in Stage 7). */
const SCALE = 3;

const canvas = document.getElementById('world') as HTMLCanvasElement;
const ctx = canvas.getContext('2d', { alpha: true })!;

let display: OverlayDisplay;
let world: WorldBounds;
let pet: WalkerState | null = null;
let prev = { x: 0, y: 0 };
let frames: ImageBitmap[] = [];
let animTime = 0;
let interactive = false;
let paused = false;
const rng = createRng((Date.now() ^ 0x5eed) >>> 0);

function resize(): void {
  const dpr = window.devicePixelRatio || 1;
  canvas.width = Math.round(window.innerWidth * dpr);
  canvas.height = Math.round(window.innerHeight * dpr);
  ctx.imageSmoothingEnabled = false;
}

function update(dt: number): void {
  if (!pet) return;
  prev = { x: pet.x, y: pet.y };
  stepWalker(pet, dt, world, rng);
  animTime += dt;
}

function render(alpha: number): void {
  const dpr = window.devicePixelRatio || 1;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingEnabled = false;
  if (!pet) return;

  // Integer device-pixel scale keeps pixels square at 125%/150%/175% DPI too.
  const px = Math.max(1, Math.round(SCALE * dpr));
  const size = PLACEHOLDER_SIZE * px;
  const x = prev.x + (pet.x - prev.x) * alpha;
  const y = prev.y + (pet.y - prev.y) * alpha;
  const dx = Math.round(x * dpr - size / 2);
  const dy = Math.round(y * dpr - size);

  // Soft pixel shadow on the floor (proper D3 shadows arrive in Stage 2).
  const lift = Math.max(0, world.groundY - y);
  const shadowW = Math.round(size * 0.7 * Math.max(0.4, 1 - lift / 300));
  ctx.fillStyle = `rgba(20, 10, 30, ${0.28 * Math.max(0.3, 1 - lift / 300)})`;
  ctx.fillRect(
    Math.round(x * dpr - shadowW / 2),
    Math.round(world.groundY * dpr - px),
    shadowW,
    px,
  );

  const fps = 8;
  const frame =
    pet.mode === 'walk' ? frames[Math.floor(animTime * fps) % frames.length]! : frames[0]!;
  if (pet.facing === -1) {
    ctx.save();
    ctx.translate(dx + size, dy);
    ctx.scale(-1, 1);
    ctx.drawImage(frame, 0, 0, size, size);
    ctx.restore();
  } else {
    ctx.drawImage(frame, dx, dy, size, size);
  }
}

const loop = new GameLoop(update, render);

function applyPaused(p: boolean): void {
  paused = p;
  if (paused) {
    loop.stop();
    // Hide while paused so nothing is left drawn on the desktop.
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setInteractive(false);
  } else loop.start();
}

// ---- Click-through hit-testing --------------------------------------------------------------
function setInteractive(on: boolean): void {
  if (on === interactive) return;
  interactive = on;
  bridge.send('overlay:set-interactive', { interactive: on });
}

function hitTest(clientX: number, clientY: number): boolean {
  if (!pet || paused) return false;
  const pad = 2;
  const hb = walkerHitbox(pet);
  return (
    clientX >= hb.x - pad &&
    clientX <= hb.x + hb.width + pad &&
    clientY >= hb.y - pad &&
    clientY <= hb.y + hb.height + pad
  );
}

window.addEventListener('mousemove', (e) => setInteractive(hitTest(e.clientX, e.clientY)));
document.addEventListener('mouseleave', () => setInteractive(false));
window.addEventListener('mousedown', (e) => {
  if (!pet || !hitTest(e.clientX, e.clientY)) return;
  hop(pet);
  log('debug', 'overlay', 'Placeholder clicked → hop');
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
        x: Math.round(pet.x),
        y: Math.round(pet.y),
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
  world = computeWorldBounds(display);
  resize();
  frames = await bakeFrames(PLACEHOLDER_FRAMES);
  // Only the primary monitor gets the placeholder in Stage 1.
  if (display.primary) {
    pet = createWalker(world, rng, PLACEHOLDER_SIZE * SCALE);
    prev = { x: pet.x, y: pet.y };
  }

  bridge.on('overlay:display', (d) => {
    display = d;
    world = computeWorldBounds(d);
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
