import { app, crashReporter, Menu, session } from 'electron';
import { configurePaths } from './paths';
import { createLogger, logHub } from './logger';
import { errorDetail } from '@core/log';
import { appState } from './state';
import { readSettings, writeSettings } from './settings';
import { registerIpc } from './ipc';
import { createTray, destroyTray } from './tray';
import {
  createControlWindow,
  getControlWindow,
  markQuitting,
  showControlWindow,
  toggleControlWindow,
} from './windows/control';
import { createDock, getDockWindow } from './windows/dock';
import {
  allEntities,
  broadcastToOverlays,
  createAllOverlays,
  destroyAllOverlays,
} from './windows/overlays';

// ---- Must happen before ready -------------------------------------------------------------
const { portable, userData } = configurePaths();
logHub.init();
const log = createLogger('app');

// E4: crash dumps stay on the local disk; nothing is uploaded.
crashReporter.start({ uploadToServer: false, compress: true });

process.on('uncaughtException', (err) => log.error('Uncaught exception', errorDetail(err)));
process.on('unhandledRejection', (err) => log.error('Unhandled rejection', errorDetail(err)));

if (!app.requestSingleInstanceLock()) {
  // A second launch just brings the existing control window forward (see 'second-instance').
  app.quit();
} else {
  app.on('second-instance', () => {
    log.info('Second instance launched → showing control window');
    showControlWindow();
  });
  void start();
}

async function start(): Promise<void> {
  if (process.platform === 'win32') app.setAppUserModelId('com.deskpaws.app');
  Menu.setApplicationMenu(null);
  await app.whenReady();

  const startHidden = process.argv.includes('--hidden');
  log.info(
    `DeskPaws ${app.getVersion()} starting (electron ${process.versions.electron}, ${process.platform})`,
    `userData=${userData} portable=${portable} hidden=${startHidden}`,
  );

  // No remote content: deny every permission request (camera, notifications, …) for now.
  session.defaultSession.setPermissionRequestHandler((_wc, permission, cb) => {
    log.warn(`Denied permission request: ${permission}`);
    cb(false);
  });

  const setPaused = (paused: boolean): void => {
    appState.update({ paused });
    log.info(paused ? 'Animals paused' : 'Animals resumed');
  };

  appState.update({ petSize: readSettings().petSize });

  registerIpc({
    setPaused,
    setPetSize: (petSize) => {
      appState.update({ petSize });
      writeSettings({ ...readSettings(), petSize });
      log.info(`Animal size: ${petSize}`);
    },
    dockAction: (action) => {
      log.debug(`Dock: ${action}`);
      if (action === 'toggle-control') toggleControlWindow();
      else if (action === 'toggle-pause') setPaused(!appState.get().paused);
      else if (action === 'open-settings') {
        showControlWindow();
        getControlWindow()?.webContents.send('ui:navigate', { tab: 'settings' });
      }
    },
  });

  // Push state + logs + entity snapshots to renderers. UI pushes only while visible.
  appState.onChange((s) => {
    broadcastToOverlays('app:state', s);
    getControlWindow()?.webContents.send('app:state', s);
    getDockWindow()?.webContents.send('app:state', s);
  });
  logHub.setSink((batch) => {
    const w = getControlWindow();
    if (w && appState.get().controlVisible) w.webContents.send('log:entries', batch);
  });
  setInterval(() => {
    const w = getControlWindow();
    if (w && appState.get().controlVisible) w.webContents.send('world:entities', allEntities());
  }, 500).unref();

  createTray({
    setPaused,
    quit: () => {
      markQuitting();
      app.quit();
    },
  });
  createAllOverlays();
  createDock();
  createControlWindow(!startHidden);
  log.success('Ready');
}

app.on('before-quit', () => {
  markQuitting();
  log.info('Quitting');
});
app.on('will-quit', () => {
  destroyAllOverlays();
  destroyTray();
});
// Closing windows never quits: the app lives in the tray.
app.on('window-all-closed', () => {
  /* keep running */
});
