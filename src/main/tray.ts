import { Menu, Tray, type MenuItemConstructorOptions } from 'electron';
import { trayIconImage } from './icons';
import { appState } from './state';
import { getControlWindow, showControlWindow, toggleControlWindow } from './windows/control';
import { t } from './i18n';
import { createLogger } from './logger';

const log = createLogger('tray');
let tray: Tray | null = null;

export interface TrayActions {
  setPaused(paused: boolean): void;
  quit(): void;
}

export function createTray(actions: TrayActions): Tray {
  tray = new Tray(trayIconImage());
  tray.on('click', () => toggleControlWindow());
  tray.on('double-click', () => showControlWindow());

  const rebuild = (): void => {
    if (!tray) return;
    const s = appState.get();
    const visible = !!getControlWindow()?.isVisible();
    const soon = ` ${t('tray.comingSoon')}`;
    const template: MenuItemConstructorOptions[] = [
      { label: visible ? t('tray.hide') : t('tray.show'), click: () => toggleControlWindow() },
      {
        label: s.paused ? t('tray.resume') : t('tray.pause'),
        click: () => actions.setPaused(!s.paused),
      },
      { type: 'separator' },
      // Placeholders keep the final menu shape; wired up in later stages.
      { label: t('tray.focusStart') + soon, enabled: false },
      { label: t('tray.addAnimal') + soon, enabled: false },
      { label: t('tray.checkUpdates') + soon, enabled: false },
      { type: 'separator' },
      { label: t('tray.quit'), click: () => actions.quit() },
    ];
    tray.setContextMenu(Menu.buildFromTemplate(template));
    tray.setToolTip(s.paused ? t('tray.tooltipPaused') : t('tray.tooltip'));
  };

  rebuild();
  appState.onChange(rebuild);
  log.debug('Tray ready');
  return tray;
}

export function destroyTray(): void {
  tray?.destroy();
  tray = null;
}
