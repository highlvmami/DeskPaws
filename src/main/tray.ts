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
  installUpdate(): void;
  checkUpdates(): void;
  toggleFocus(): void;
  takePhoto(): void;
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
      {
        label: s.focus.phase === 'off' ? t('tray.focusStart') : t('tray.focusStop'),
        click: () => actions.toggleFocus(),
      },
      { label: t('tray.photo'), click: () => actions.takePhoto() },
      { label: t('tray.addAnimal') + soon, enabled: false },
      s.update
        ? { label: t('tray.updateTo', { version: s.update }), click: () => actions.installUpdate() }
        : { label: t('tray.checkUpdates'), click: () => actions.checkUpdates() },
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

/**
 * Small notice from the tray icon. Windows balloons work without a Start-menu AppUserModelID
 * (which toast notifications of unpackaged apps would need); clicking it runs `onClick`.
 */
export function trayNotice(body: string, onClick: () => void): void {
  if (!tray) return;
  tray.removeAllListeners('balloon-click');
  tray.once('balloon-click', onClick);
  tray.displayBalloon({ title: 'DeskPaws', content: body, iconType: 'info', noSound: true });
}

export function destroyTray(): void {
  tray?.destroy();
  tray = null;
}
