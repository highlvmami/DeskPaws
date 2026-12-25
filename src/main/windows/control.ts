import { BrowserWindow, shell } from 'electron';
import { pageUrl, preloadPath } from '../rendererUrl';
import { hardenWebContents } from './hardening';
import { appState } from '../state';
import { createLogger } from '../logger';
import { appIconImage } from '../icons';

const log = createLogger('window');

let win: BrowserWindow | null = null;
let quitting = false;

export function markQuitting(): void {
  quitting = true;
}

export function getControlWindow(): BrowserWindow | null {
  return win && !win.isDestroyed() ? win : null;
}

export function createControlWindow(showOnReady: boolean): BrowserWindow {
  win = new BrowserWindow({
    width: 1180,
    height: 760,
    minWidth: 880,
    minHeight: 560,
    show: false,
    title: 'DeskPaws',
    backgroundColor: '#14121c',
    icon: appIconImage(),
    autoHideMenuBar: true,
    webPreferences: {
      preload: preloadPath('control'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
    },
  });
  win.removeMenu();
  hardenWebContents(win.webContents);

  const syncVisible = (): void => {
    const visible = !!win && !win.isDestroyed() && win.isVisible() && !win.isMinimized();
    appState.update({ controlVisible: visible });
  };
  win.on('show', syncVisible);
  win.on('hide', syncVisible);
  win.on('minimize', syncVisible);
  win.on('restore', syncVisible);

  // X closes the window completely (its renderer frees all its memory); the app lives on in the
  // tray and the window is rebuilt when it is opened again.
  win.on('close', () => {
    if (!quitting) log.debug('Control window closed (renderer released)');
  });
  win.on('closed', () => {
    win = null;
    appState.update({ controlVisible: false });
  });

  win.once('ready-to-show', () => {
    if (showOnReady) showControlWindow();
  });

  // Links in the UI (e.g. licences, website) open in the real browser, never inside the app.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) void shell.openExternal(url);
    return { action: 'deny' };
  });

  void win.loadURL(pageUrl('ui'));
  return win;
}

export function showControlWindow(tab?: string): void {
  const existing = getControlWindow();
  const w = existing ?? createControlWindow(true);
  if (w.isMinimized()) w.restore();
  w.show();
  w.focus();
  if (!tab) return;
  if (existing && !existing.webContents.isLoading()) w.webContents.send('ui:navigate', { tab });
  else
    w.webContents.once('did-finish-load', () => {
      setTimeout(() => {
        if (!w.isDestroyed()) w.webContents.send('ui:navigate', { tab });
      }, 300);
    });
}

export function toggleControlWindow(): void {
  const w = getControlWindow();
  if (w && w.isVisible() && !w.isMinimized()) w.close();
  else showControlWindow();
}
