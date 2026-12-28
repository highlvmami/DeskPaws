import { searchCity } from './weather';
import {
  clipboard,
  dialog,
  ipcMain,
  shell,
  type IpcMainEvent,
  type IpcMainInvokeEvent,
} from 'electron';
import { writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { app } from 'electron';
import {
  invokeChannels,
  sendChannels,
  SURFACES,
  type InvokeChannel,
  type InvokeReq,
  type InvokeRes,
  type SendChannel,
  type SendPayload,
  type Surface,
  type DockAction,
} from '@core/ipc';
import { formatLogLine } from '@core/log';
import { createLogger, logHub } from './logger';
import { isTrustedUrl } from './rendererUrl';
import { getControlWindow } from './windows/control';
import {
  allEntities,
  broadcastToOverlays,
  isOverlayWebContents,
  overlayDisplayFor,
  setOverlayEntities,
  setOverlayInteractive,
} from './windows/overlays';
import { appState } from './state';
import { isDockWebContents } from './windows/dock';
import { loadPacks } from './packs';
import { resetPrefs, setPrefs } from './prefs';
import { toggleFocus } from './system';
import { crossMonitor, setNotes } from './life';
import { buyItem, claimGift, track } from './progress';
import { memoryUse } from './memory';
import { deletePhoto, listPhotos, openPhoto, saveCard, savePhoto, takePhoto } from './photos';
import { addAnimal, careAction, customizeAnimal, dropSpecies, removeAnimal } from './animals';
import { exportPack, importPack, removePack } from './packs';
import { testCalendar } from './calendar';
import {
  accountStatus,
  deleteAccount,
  backupNow,
  restoreNow,
  signIn,
  signOut,
  signUp,
} from './cloud';
import {
  deleteFromGallery,
  installFromGallery,
  likePack,
  reportPack,
  listGallery,
  shareToGallery,
} from './gallery';
import { checkForUpdate, lastCheckOk } from './updater';
import { currentPlatforms } from './win32/service';
import { toLocal } from '@world/surfaces';
import type { PetSize } from '@core/pack';

const log = createLogger('ipc');

function surfaceOf(e: IpcMainEvent | IpcMainInvokeEvent): Surface | null {
  const url = e.senderFrame?.url ?? '';
  if (!isTrustedUrl(url)) return null;
  if (isOverlayWebContents(e.sender.id)) return 'overlay';
  if (getControlWindow()?.webContents.id === e.sender.id) return 'control';
  if (isDockWebContents(e.sender.id)) return 'dock';
  return null;
}

function allowed(surface: Surface | null, kind: 'invoke' | 'send', channel: string): boolean {
  if (!surface) return false;
  return (SURFACES[surface][kind] as readonly string[]).includes(channel);
}

/** Registers a validated invoke handler. Invalid payload / wrong sender → rejected + logged. */
function handle<C extends InvokeChannel>(
  channel: C,
  fn: (req: InvokeReq<C>, e: IpcMainInvokeEvent) => InvokeRes<C> | Promise<InvokeRes<C>>,
): void {
  ipcMain.handle(channel, async (e, raw: unknown) => {
    if (!allowed(surfaceOf(e), 'invoke', channel)) {
      log.warn(`Rejected invoke "${channel}" from untrusted sender`, e.senderFrame?.url);
      throw new Error('forbidden');
    }
    const parsed = invokeChannels[channel].req.safeParse(raw);
    if (!parsed.success) {
      log.warn(`Invalid payload for "${channel}"`, parsed.error.message);
      throw new Error('invalid payload');
    }
    return fn(parsed.data as InvokeReq<C>, e);
  });
}

function on<C extends SendChannel>(
  channel: C,
  fn: (payload: SendPayload<C>, e: IpcMainEvent, surface: Surface) => void,
): void {
  ipcMain.on(channel, (e, raw: unknown) => {
    const surface = surfaceOf(e);
    if (!surface || !allowed(surface, 'send', channel)) {
      log.warn(`Rejected send "${channel}" from untrusted sender`, e.senderFrame?.url);
      return;
    }
    const parsed = sendChannels[channel].safeParse(raw);
    if (!parsed.success) {
      log.warn(`Invalid payload for "${channel}"`, parsed.error.message);
      return;
    }
    fn(parsed.data as SendPayload<C>, e, surface);
  });
}

export interface IpcDeps {
  setPaused(paused: boolean): void;
  setPetSize(size: PetSize): void;
  setAutoUpdate(enabled: boolean): void;
  installUpdate(): Promise<void>;
  quit(): void;
  dockAction(action: DockAction): void;
}

export function registerIpc(deps: IpcDeps): void {
  handle('app:get-state', () => appState.get());
  handle('app:set-paused', ({ paused }) => {
    deps.setPaused(paused);
    return appState.get();
  });

  handle('app:set-pet-size', ({ size }) => {
    deps.setPetSize(size);
    return appState.get();
  });
  handle('packs:list', () => loadPacks());
  const packsChanged = (): void => {
    broadcastToOverlays('packs:changed', undefined);
    getControlWindow()?.webContents.send('packs:changed', undefined);
  };
  handle('packs:import', async () => {
    try {
      const id = await importPack(getControlWindow());
      if (id) packsChanged();
      return { id };
    } catch (e) {
      const error = e instanceof Error ? e.message : String(e);
      log.warn('Pack import failed', error);
      return { id: null, error };
    }
  });
  handle('packs:export', ({ id }) => exportPack(id, getControlWindow()));
  handle('packs:remove', async ({ id }) => {
    await removePack(id);
    dropSpecies(id);
    packsChanged();
    return appState.get();
  });
  handle('animals:add', async ({ species, variant }) => {
    await addAnimal(species, variant);
    return appState.get();
  });
  handle('animals:remove', ({ id }) => {
    removeAnimal(id);
    return appState.get();
  });
  handle('animals:customize', ({ id, ...change }) => {
    customizeAnimal(id, change);
    return appState.get();
  });
  handle('settings:set', (patch) => {
    setPrefs(patch);
    return appState.get();
  });
  handle('settings:reset', () => {
    resetPrefs();
    return appState.get();
  });
  handle('focus:toggle', () => {
    toggleFocus();
    return appState.get();
  });
  handle('photo:take', () => takePhoto());
  handle('photos:list', () => listPhotos());
  handle('photos:delete', ({ name }) => deletePhoto(name));
  handle('photos:open', ({ name }) => openPhoto(name));
  handle('gift:open', () => claimGift());
  handle('calendar:test', () => testCalendar());
  handle('weather:search', ({ name }) => searchCity(name, appState.get().prefs.language));
  handle('account:delete', () => deleteAccount());
  handle('account:status', () => accountStatus());
  handle('account:sign-up', ({ email, password }) => signUp(email, password));
  handle('account:sign-in', ({ email, password }) => signIn(email, password));
  handle('account:sign-out', async () => {
    await signOut();
    return accountStatus();
  });
  handle('account:backup', () => backupNow());
  handle('account:restore', () => restoreNow());
  handle('gallery:list', ({ sort, search }) => listGallery(sort, search));
  handle('gallery:report', ({ id, reason }) => reportPack(id, reason));
  handle('gallery:like', ({ id, like }) => likePack(id, like));
  handle('gallery:install', async ({ id }) => {
    const r = await installFromGallery(id);
    if (r.ok) packsChanged();
    return r;
  });
  handle('gallery:share', ({ packId, author }) => shareToGallery(packId, author));
  handle('gallery:delete', ({ id }) => deleteFromGallery(id));
  handle('card:save', ({ dataUrl }) => saveCard(dataUrl));
  handle('notes:set', (patch) => {
    setNotes(patch);
    return appState.get();
  });
  handle('shop:buy', ({ item }) => {
    buyItem(item);
    return appState.get();
  });
  handle('care:act', ({ id, action }) => {
    careAction(id, action);
    return appState.get();
  });
  handle('app:set-auto-update', ({ enabled }) => {
    deps.setAutoUpdate(enabled);
    return appState.get();
  });
  handle('update:check', async () => {
    const version = await checkForUpdate(true);
    return { ok: lastCheckOk(), version };
  });
  handle('update:install', () => deps.installUpdate());
  handle('app:memory', () => memoryUse());
  handle('app:quit', () => deps.quit());

  handle('log:history', () => logHub.history());
  handle('log:clear', () => {
    logHub.clear();
    getControlWindow()?.webContents.send('log:cleared', undefined);
  });
  handle('log:export', async () => {
    const win = getControlWindow();
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const opts = {
      defaultPath: join(app.getPath('documents'), `deskpaws-log-${stamp}.txt`),
      filters: [{ name: 'Text', extensions: ['txt', 'log'] }],
    };
    const res = win ? await dialog.showSaveDialog(win, opts) : await dialog.showSaveDialog(opts);
    if (res.canceled || !res.filePath) return null;
    const text = logHub.history().map(formatLogLine).join('\n');
    await writeFile(res.filePath, text, 'utf8');
    log.success('Logs exported', res.filePath);
    return { path: res.filePath };
  });
  handle('log:open-folder', async () => {
    const err = await shell.openPath(dirname(logHub.filePath()));
    if (err) log.warn('Could not open log folder', err);
  });
  handle('clipboard:write-text', ({ text }) => clipboard.writeText(text));

  handle('overlay:get-display', (_req, e) => {
    const d = overlayDisplayFor(e.sender.id);
    if (!d) throw new Error('unknown overlay');
    return d;
  });
  handle('world:get-entities', () => allEntities());
  handle('world:get-platforms', (_req, e) => {
    const d = overlayDisplayFor(e.sender.id);
    return d ? toLocal(currentPlatforms(), d.bounds) : [];
  });

  on('log:write', (entry, _e, surface) => {
    logHub.write(entry, surface === 'control' ? 'ui' : surface);
  });
  on('overlay:set-interactive', ({ interactive }, e) => {
    setOverlayInteractive(e.sender.id, interactive);
  });
  on('care:petted', ({ id }) => {
    if (appState.get().animals.some((a) => a.id === id)) careAction(id, 'pet');
  });
  on('progress:fun', ({ kind }) => track({ type: kind }));
  on('animal:cross', ({ id, side }, e) => crossMonitor(e.sender.id, id, side));
  on('dock:action', ({ action }) => deps.dockAction(action));
  on('photo:data', ({ dataUrl }) => void savePhoto(dataUrl));
  on('world:entities', ({ entities }, e) => {
    setOverlayEntities(e.sender.id, entities);
  });
}
