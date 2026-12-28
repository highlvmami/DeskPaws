import { BrowserWindow, screen, type Display } from 'electron';
import type { OverlayDisplay } from '@core/geometry';
import type { DisplayEntities, EntitySnapshot } from '@core/ipc';
import { pageUrl, preloadPath } from '../rendererUrl';
import { hardenWebContents } from './hardening';
import { createLogger } from '../logger';
import { appState } from '../state';

const log = createLogger('overlay');

interface OverlayRec {
  win: BrowserWindow;
  display: OverlayDisplay;
  entities: EntitySnapshot[];
}

/** One transparent, click-through overlay per monitor. Keyed by display id. */
const overlays = new Map<number, OverlayRec>();
const byWebContents = new Map<number, number>();

/** Displays filled by a full-screen app: their overlay is hidden (see setFullscreenDisplays). */
let hiddenDisplays = new Set<number>();
let fullscreenNow: number[] = [];

function toOverlayDisplay(d: Display): OverlayDisplay {
  return {
    displayId: d.id,
    bounds: { ...d.bounds },
    workArea: { ...d.workArea },
    scaleFactor: d.scaleFactor,
    primary: d.id === screen.getPrimaryDisplay().id,
    hidden: hiddenDisplays.has(d.id),
  };
}

let crashes: number[] = [];
let quittingOverlays = false;

function createOverlay(d: Display): void {
  const display = toOverlayDisplay(d);
  const win = new BrowserWindow({
    ...display.bounds,
    show: false,
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    focusable: false,
    hasShadow: false,
    alwaysOnTop: true,
    roundedCorners: false,
    thickFrame: false,
    title: 'DeskPaws Overlay',
    webPreferences: {
      preload: preloadPath('overlay'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
      // The world keeps ticking even when nothing on it has focus.
      backgroundThrottling: false,
    },
  });
  // Above normal windows (incl. the taskbar) but below real full-screen exclusive apps.
  win.setAlwaysOnTop(true, 'screen-saver');
  win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: false });
  // Click-through by default; `forward` keeps mousemove flowing so the renderer can hit-test.
  win.setIgnoreMouseEvents(true, { forward: true });
  hardenWebContents(win.webContents);

  const wcId = win.webContents.id;
  overlays.set(d.id, { win, display, entities: [] });
  byWebContents.set(wcId, d.id);
  win.on('closed', () => {
    overlays.delete(d.id);
    byWebContents.delete(wcId);
  });
  win.once('ready-to-show', () => {
    if (!hiddenDisplays.has(d.id)) win.showInactive();
  });
  // A crashed page would leave the desktop without animals until a restart: rebuild it.
  win.webContents.on('render-process-gone', (_e, details) => {
    if (details.reason === 'clean-exit' || quittingOverlays) return;
    const now = Date.now();
    crashes = [...crashes.filter((t) => now - t < 60_000), now];
    if (crashes.length > 5) return log.error('The overlay keeps crashing; giving up');
    setTimeout(() => {
      if (!win.isDestroyed()) win.destroy();
      const again = screen.getAllDisplays().find((x) => x.id === d.id);
      if (again && !overlays.has(d.id) && !quittingOverlays) createOverlay(again);
    }, 1000 * crashes.length);
  });
  void win.loadURL(pageUrl('overlay'));
  log.info(
    `Overlay created on display ${d.id}`,
    `bounds=${JSON.stringify(d.bounds)} workArea=${JSON.stringify(d.workArea)} scale=${d.scaleFactor}`,
  );
}

function updateOverlay(d: Display): void {
  const rec = overlays.get(d.id);
  if (!rec) return createOverlay(d);
  rec.display = toOverlayDisplay(d);
  rec.win.setBounds(rec.display.bounds);
  rec.win.webContents.send('overlay:display', rec.display);
  log.info(
    `Display ${d.id} changed`,
    `workArea=${JSON.stringify(d.workArea)} scale=${d.scaleFactor}`,
  );
}

/** Hides the animals on monitors where a game, video or slide show fills the screen. */
export function setFullscreenDisplays(ids: number[]): void {
  fullscreenNow = ids;
  const next = new Set(appState.get().prefs.hideFullscreen ? ids : []);
  for (const [id, rec] of overlays) {
    const hidden = next.has(id);
    if (hidden === hiddenDisplays.has(id) || rec.win.isDestroyed()) continue;
    log.info(hidden ? 'Full-screen app: animals hide' : 'Full-screen app gone: animals are back');
    rec.display = { ...rec.display, hidden };
    rec.win.webContents.send('overlay:display', rec.display);
    if (hidden) rec.win.hide();
    else {
      rec.win.showInactive();
      rec.win.setAlwaysOnTop(true, 'screen-saver');
    }
    if (rec.display.primary) onPrimaryHidden(hidden);
  }
  hiddenDisplays = next;
}
let onPrimaryHidden: (hidden: boolean) => void = () => undefined;
export function whenPrimaryHidden(fn: (hidden: boolean) => void): void {
  onPrimaryHidden = fn;
}

export function createAllOverlays(): void {
  for (const d of screen.getAllDisplays()) createOverlay(d);
  appState.onChange(() => setFullscreenDisplays(fullscreenNow));
  screen.on('display-added', (_e, d) => createOverlay(d));
  screen.on('display-removed', (_e, d) => {
    overlays.get(d.id)?.win.destroy();
    log.info(`Display ${d.id} removed`);
  });
  // Taskbar moved/resized, DPI change, resolution change…
  screen.on('display-metrics-changed', (_e, d) => updateOverlay(d));
}

export function overlayDisplayFor(webContentsId: number): OverlayDisplay | null {
  const id = byWebContents.get(webContentsId);
  return id === undefined ? null : (overlays.get(id)?.display ?? null);
}

export function setOverlayInteractive(webContentsId: number, interactive: boolean): void {
  const id = byWebContents.get(webContentsId);
  const rec = id === undefined ? undefined : overlays.get(id);
  if (!rec) return;
  // Another top-most window (a game, a video player, explorer restarting) can push the overlay
  // down: put it back on top before the user tries to grab an animal.
  if (interactive) rec.win.setAlwaysOnTop(true, 'screen-saver');
  if (interactive) rec.win.setIgnoreMouseEvents(false);
  else rec.win.setIgnoreMouseEvents(true, { forward: true });
}

export function isOverlayWebContents(webContentsId: number): boolean {
  return byWebContents.has(webContentsId);
}

export function setOverlayEntities(webContentsId: number, entities: EntitySnapshot[]): void {
  const id = byWebContents.get(webContentsId);
  const rec = id === undefined ? undefined : overlays.get(id);
  if (rec) rec.entities = entities;
}

export function allEntities(): DisplayEntities[] {
  return [...overlays.entries()].map(([displayId, r]) => ({ displayId, entities: r.entities }));
}

export function broadcastToOverlays<T>(channel: string, payload: T): void {
  for (const { win } of overlays.values()) {
    if (!win.isDestroyed()) win.webContents.send(channel, payload);
  }
}

export function destroyAllOverlays(): void {
  quittingOverlays = true;
  for (const { win } of overlays.values()) win.destroy();
}

/** Sends each overlay its own slice of something computed per display (e.g. platforms). */
export function sendPerOverlay<T>(channel: string, build: (d: OverlayDisplay) => T): void {
  for (const { win, display } of overlays.values()) {
    if (!win.isDestroyed()) win.webContents.send(channel, build(display));
  }
}

/**
 * Hover fallback: Windows can silently drop the mouse hook that forwards moves to click-through
 * windows (e.g. after the system was busy), and then animals could no longer be grabbed. The
 * main process watches the cursor itself and tells the overlay under it where it is.
 */
let lastCursor = '';
export function startCursorWatch(): void {
  setInterval(() => {
    const s = appState.get();
    if (s.paused || s.system.locked || !s.animals.length) return;
    const pt = screen.getCursorScreenPoint();
    const key = `${pt.x},${pt.y}`;
    if (key === lastCursor) return;
    lastCursor = key;
    for (const { win, display } of overlays.values()) {
      const b = display.bounds;
      if (pt.x < b.x || pt.y < b.y || pt.x >= b.x + b.width || pt.y >= b.y + b.height) continue;
      if (!win.isDestroyed())
        win.webContents.send('overlay:cursor', { x: pt.x - b.x, y: pt.y - b.y });
    }
  }, 33).unref();
}
