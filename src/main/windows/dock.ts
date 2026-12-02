import { BrowserWindow, screen } from 'electron';
import { pageUrl, preloadPath } from '../rendererUrl';
import { hardenWebContents } from './hardening';
import { createLogger } from '../logger';

const log = createLogger('window');

/** Size of the quick dock in DIP (3 buttons stacked vertically). */
export const DOCK_WIDTH = 48;
export const DOCK_HEIGHT = 148;
/** Gap to the screen corner (just above the taskbar / screen edge). */
const MARGIN = 6;

let win: BrowserWindow | null = null;

export function isDockWebContents(id: number): boolean {
  return !!win && !win.isDestroyed() && win.webContents.id === id;
}

function place(): void {
  if (!win || win.isDestroyed()) return;
  const { workArea } = screen.getPrimaryDisplay();
  win.setBounds({
    x: workArea.x + workArea.width - DOCK_WIDTH - MARGIN,
    y: workArea.y + workArea.height - DOCK_HEIGHT - MARGIN,
    width: DOCK_WIDTH,
    height: DOCK_HEIGHT,
  });
}

/**
 * Small vertical quick menu in the bottom-right corner of the primary monitor.
 * Nearly invisible until hovered (the fade lives in the page's CSS).
 */
export function createDock(): BrowserWindow {
  win = new BrowserWindow({
    width: DOCK_WIDTH,
    height: DOCK_HEIGHT,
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
    title: 'DeskPaws Dock',
    webPreferences: {
      preload: preloadPath('dock'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
    },
  });
  // Same level as the overlays but created after them, then raised → stays above them.
  win.setAlwaysOnTop(true, 'screen-saver');
  win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: false });
  hardenWebContents(win.webContents);
  place();
  screen.on('display-metrics-changed', place);
  screen.on('display-added', place);
  screen.on('display-removed', place);
  win.once('ready-to-show', () => {
    win?.showInactive();
    win?.moveTop();
  });
  win.on('closed', () => {
    win = null;
  });
  void win.loadURL(pageUrl('dock'));
  log.debug('Quick dock created');
  return win;
}

export function getDockWindow(): BrowserWindow | null {
  return win && !win.isDestroyed() ? win : null;
}
