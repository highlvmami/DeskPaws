import { app, globalShortcut } from 'electron';
import { DEFAULT_PREFS, SHORTCUTS, type Prefs, type ShortcutAction } from '@core/prefs';
import { createLogger } from './logger';
import { setMainLanguage } from './i18n';
import { readSettings, writeSettings } from './settings';
import { appState } from './state';

const log = createLogger('settings');
let onShortcut: (a: ShortcutAction) => void = () => undefined;
let applied: Prefs | null = null;

/** Applies the parts of the preferences the main process owns (language, autostart, keys). */
function apply(p: Prefs): void {
  const prev = applied;
  applied = p;
  if (prev?.language !== p.language) setMainLanguage(p.language);
  if (
    prev?.startWithWindows !== p.startWithWindows &&
    app.isPackaged &&
    process.platform === 'win32'
  ) {
    try {
      app.setLoginItemSettings({ openAtLogin: p.startWithWindows, args: ['--hidden'] });
    } catch (e) {
      log.warn('Could not change start with Windows', String(e));
    }
  }
  if (prev?.shortcuts !== p.shortcuts) {
    globalShortcut.unregisterAll();
    if (p.shortcuts)
      for (const [action, accel] of Object.entries(SHORTCUTS)) {
        const ok = globalShortcut.register(accel, () => onShortcut(action as ShortcutAction));
        if (!ok) log.warn(`Shortcut ${accel} is used by another app`);
      }
  }
}

export function loadPrefs(handler: (a: ShortcutAction) => void): void {
  onShortcut = handler;
  const prefs = readSettings().prefs;
  apply(prefs);
  appState.update({ prefs });
  app.on('will-quit', () => globalShortcut.unregisterAll());
}

export function setPrefs(patch: Partial<Prefs>): void {
  const prefs = { ...appState.get().prefs, ...patch };
  apply(prefs);
  appState.update({ prefs });
  writeSettings({ ...readSettings(), prefs });
  log.info(`Settings changed: ${Object.keys(patch).join(', ')}`);
}

export function resetPrefs(): void {
  setPrefs(DEFAULT_PREFS);
}
