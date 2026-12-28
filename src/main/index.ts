import { app, crashReporter, Menu, session, shell } from 'electron';
import { configurePaths } from './paths';
import { createLogger, logHub } from './logger';
import { errorDetail } from '@core/log';
import { appState } from './state';
import { startLife } from './life';
import { startAutoBackup } from './cloud';
import { startWeather } from './weather';
import { startCalendar } from './calendar';
import { readSettings, writeSettings } from './settings';
import {
  canSelfUpdate,
  checkForUpdate,
  installUpdate,
  releasePage,
  scheduleUpdateChecks,
} from './updater';
import { t } from './i18n';
import { startWin32Service } from './win32/service';
import { careAction, careTick, loadAnimals } from './animals';
import { loadPrefs } from './prefs';
import { setMusic, startSystemWatch, toggleFocus } from './system';
import { isGiftReady, loadProgress, track } from './progress';
import { takePhoto } from './photos';
import { registerIpc } from './ipc';
import { createTray, destroyTray, trayNotice } from './tray';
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
  startCursorWatch,
  whenPrimaryHidden,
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

  const saved = readSettings();
  appState.update({ petSize: saved.petSize, autoUpdate: saved.autoUpdate });
  loadPrefs((action) => {
    log.debug(`Shortcut: ${action}`);
    if (action === 'toggle-pause') setPaused(!appState.get().paused);
    else if (action === 'toggle-control') toggleControlWindow();
    else if (action === 'toggle-focus') toggleFocus();
    else if (action === 'photo') void takePhoto();
    else for (const a of appState.get().animals) careAction(a.id, 'feed');
  });
  const runUpdate = async (): Promise<void> => {
    try {
      if (await installUpdate()) {
        markQuitting();
        app.quit();
      }
    } catch (e) {
      log.error('Update failed', e instanceof Error ? e.message : String(e));
      trayNotice(t('notify.updateFailed'), () => void shell.openExternal(releasePage()));
    }
  };
  // At start (and daily): update silently when allowed, otherwise tell the user.
  scheduleUpdateChecks((version) => {
    if (appState.get().autoUpdate && canSelfUpdate()) {
      log.info(`Auto-updating to v${version}`);
      void runUpdate();
      return;
    }
    trayNotice(t('notify.update', { version }), () => {
      showControlWindow('settings');
    });
  });

  registerIpc({
    setPaused,
    setPetSize: (petSize) => {
      appState.update({ petSize });
      writeSettings({ ...readSettings(), petSize });
      log.info(`Animal size: ${petSize}`);
    },
    setAutoUpdate: (autoUpdate) => {
      appState.update({ autoUpdate });
      writeSettings({ ...readSettings(), autoUpdate });
    },
    installUpdate: runUpdate,
    quit: () => {
      markQuitting();
      app.quit();
    },
    dockAction: (action) => {
      log.debug(`Dock: ${action}`);
      if (action === 'toggle-control') toggleControlWindow();
      else if (action === 'toggle-pause') setPaused(!appState.get().paused);
      else if (action === 'open-settings') {
        showControlWindow('settings');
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
    installUpdate: () => void runUpdate(),
    checkUpdates: () => void checkForUpdate(true),
    toggleFocus,
    takePhoto: () => void takePhoto(),
    addAnimal: () => {
      showControlWindow('add-animal');
    },
    quit: () => {
      markQuitting();
      app.quit();
    },
  });
  loadProgress(
    (id) => {
      broadcastToOverlays('world:say', { icon: 'heart' });
      trayNotice(t('notify.achievement', { name: t(`achievements.${id}.name`) }), () => {
        showControlWindow('achievements');
      });
    },
    (q) => {
      broadcastToOverlays('world:say', { icon: 'party' });
      trayNotice(
        t('notify.quest', { name: t(`quests.${q.kind}`, { n: q.target }), points: q.reward }),
        () => {
          showControlWindow('achievements');
        },
      );
    },
  );
  // Daily gift: a nudge once a day (at start, and when the date changes while running).
  let giftNoticeDay = '';
  const giftNudge = (): void => {
    const day = new Date().toDateString();
    if (!isGiftReady() || giftNoticeDay === day) return;
    giftNoticeDay = day;
    trayNotice(t('notify.gift'), () => {
      showControlWindow('achievements');
    });
  };
  setTimeout(giftNudge, 20_000);
  setInterval(giftNudge, 30 * 60_000).unref();
  await loadAnimals();
  setInterval(() => {
    const sleeping = new Set(
      allEntities().flatMap((d) => d.entities.filter((e) => e.state === 'sleep').map((e) => e.id)),
    );
    careTick(1, sleeping);
    // A minute of music while the animals dance.
    const st = appState.get();
    if (st.system.music && st.prefs.music && !st.paused && st.animals.length)
      track({ type: 'dance' });
  }, 60_000).unref();
  createAllOverlays();
  startCursorWatch();
  startSystemWatch({
    say: (icon) => broadcastToOverlays('world:say', { icon }),
    notice: (text) => trayNotice(text, () => showControlWindow()),
  });
  startLife({ notice: (text) => trayNotice(text, () => showControlWindow()) });
  startCalendar({ notice: (text) => trayNotice(text, () => showControlWindow()) });
  startAutoBackup();
  startWeather();
  startWin32Service((m) => {
    if (m.type === 'media') return setMusic(m.playing);
    const s = appState.get();
    if (s.paused || s.system.locked || s.focus.phase === 'focus') return;
    if (m.type === 'typing') {
      if (s.prefs.typing) broadcastToOverlays('world:typing', { level: m.level });
    } else if (s.prefs.notifications)
      broadcastToOverlays(m.type === 'toast' ? 'world:notice' : 'world:trash', {});
  });
  createDock();
  whenPrimaryHidden((hidden) => {
    const dock = getDockWindow();
    if (hidden) dock?.hide();
    else dock?.showInactive();
  });
  if (!startHidden) createControlWindow(true);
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
