import { app, screen, utilityProcess, type UtilityProcess } from 'electron';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { getControlWindow } from '../windows/control';
import type { Platform } from '@world/platforms';
import { surfacesToPlatforms, toLocal, type Rect, type Surfaces } from '@world/surfaces';
import { createLogger } from '../logger';
import { sendPerOverlay, setFullscreenDisplays } from '../windows/overlays';
import { appState } from '../state';
import type { AppState } from '@core/ipc';

/**
 * Starts the Win32 worker (utilityProcess), restarts it if it dies, converts what it sees to
 * DIP platforms and hands every overlay the platforms on its monitor. Off Windows (or when the
 * worker keeps crashing) animals simply use the floor.
 */
const log = createLogger('win32');
let child: UtilityProcess | null = null;
let platforms: Platform[] = [];
let crashes: number[] = [];
let stopped = false;
export type WorkerSignal =
  | { type: 'media'; playing: boolean }
  | { type: 'toast' }
  | { type: 'trash' }
  | { type: 'typing'; level: 0 | 1 | 2 };
let onMedia: (m: WorkerSignal) => void = () => undefined;

const toDip = (r: Rect): Rect =>
  process.platform === 'win32' ? screen.screenToDipRect(null, r) : r;

function publish(): void {
  sendPerOverlay('world:platforms', (d) => toLocal(platforms, d.bounds));
}

export function currentPlatforms(): Platform[] {
  return platforms;
}

function onSurfaces(s: Surfaces & { full?: Rect[] }): void {
  setFullscreenDisplays((s.full ?? []).map((r) => screen.getDisplayMatching(toDip(r)).id));
  const conv: Surfaces = {
    windows: s.windows.map((w) => ({ id: w.id, rect: toDip(w.rect) })),
    icons: s.icons.map((i) => ({ id: i.id, rect: toDip(i.rect) })),
  };
  // Window tops at the very top of a monitor (maximized windows) leave no headroom: skip.
  const tops = screen.getAllDisplays().map((d) => d.workArea.y + 48);
  platforms = surfacesToPlatforms(conv).filter(
    (p) => p.kind === 'icon' || !tops.some((t, i) => p.y < t && sameDisplay(p, i)),
  );
  publish();
}

function sameDisplay(p: Platform, index: number): boolean {
  const d = screen.getAllDisplays()[index]!;
  return p.x2 > d.bounds.x && p.x1 < d.bounds.x + d.bounds.width;
}

/** Tells the worker which of our own windows animals may stand on (only the control window). */
function sendStandable(): void {
  const w = getControlWindow();
  const allow: string[] = [];
  if (w && !w.isDestroyed()) {
    const h = w.getNativeWindowHandle();
    if (h.length >= 8) allow.push(h.readBigUInt64LE(0).toString());
  }
  child?.postMessage({ type: 'own', allow });
}

/** What the worker has to watch for the current settings (it idles for everything else). */
export function workerNeeds(s: AppState): Record<string, boolean> {
  const awake = !s.paused && !s.system.locked && s.animals.length > 0;
  return {
    scan: awake,
    music: awake && s.prefs.music,
    notifications: awake && s.prefs.notifications,
    typing: awake && s.prefs.typing,
  };
}
let sentNeeds = '';
function sendNeeds(s: AppState): void {
  const need = workerNeeds(s);
  const key = JSON.stringify(need);
  if (key === sentNeeds || !child) return;
  sentNeeds = key;
  child.postMessage({ type: 'need', need });
}

function start(): void {
  if (stopped) return;
  const file = join(fileURLToPath(new URL('.', import.meta.url)), 'win32.js');
  child = utilityProcess.fork(file, [], { serviceName: 'DeskPaws Win32', stdio: 'ignore' });
  child.postMessage({ type: 'hello', ownPid: process.pid });
  sendStandable();
  sentNeeds = '';
  sendNeeds(appState.get());
  child.on('message', (m: { type: string } & Record<string, unknown>) => {
    if (m.type === 'surfaces') onSurfaces(m as unknown as Surfaces & { full?: Rect[] });
    else if (m.type === 'media') onMedia({ type: 'media', playing: m.playing === true });
    else if (m.type === 'toast' || m.type === 'trash') onMedia({ type: m.type });
    else if (m.type === 'typing') {
      const level = m.level === 2 ? 2 : m.level === 1 ? 1 : 0;
      onMedia({ type: 'typing', level });
    } else if (m.type === 'log') {
      const level = m.level === 'error' ? 'error' : m.level === 'warn' ? 'warn' : 'info';
      log[level](String(m.message), m.detail as string | undefined);
    }
  });
  child.on('exit', (code) => {
    child = null;
    if (stopped) return;
    const now = Date.now();
    crashes = [...crashes.filter((t) => now - t < 60_000), now];
    platforms = [];
    setFullscreenDisplays([]);
    publish();
    onMedia({ type: 'media', playing: false });
    if (crashes.length > 5) {
      log.error('Win32 worker keeps crashing; animals stay on the floor', `exit code ${code}`);
      return;
    }
    log.warn(`Win32 worker exited (code ${code}), restarting`);
    setTimeout(start, 1000 * crashes.length);
  });
}

export function startWin32Service(media: typeof onMedia): void {
  onMedia = media;
  if (process.platform !== 'win32') {
    log.info('Not on Windows: desktop icons and windows are not platforms here');
    return;
  }
  start();
  appState.onChange(sendNeeds);
  setInterval(sendStandable, 2000).unref();
  app.on('will-quit', () => {
    stopped = true;
    child?.kill();
  });
}
