import { app, dialog, type BrowserWindow } from 'electron';
import { mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parsePack, type AnimalPack } from '@core/pack';
import { createLogger } from './logger';

const log = createLogger('packs');
let cache: AnimalPack[] | null = null;

/** Packs ship next to the app (resources/packs); in development they come from the repo. */
export function packsDir(): string {
  return app.isPackaged ? join(process.resourcesPath, 'packs') : join(app.getAppPath(), 'packs');
}
/** Packs the user added live in their profile, never inside the app folder. */
export const userPacksDir = (): string => join(app.getPath('userData'), 'packs');

/** A shareable pack is one JSON file: { manifest, sprites }. */
const FILE_EXT = 'deskpaws.json';
const MAX_FILE = 4 * 1024 * 1024;

async function readFolder(dir: string): Promise<AnimalPack> {
  const manifest = JSON.parse(await readFile(join(dir, 'manifest.json'), 'utf8'));
  const spritesFile = typeof manifest?.sprites === 'string' ? manifest.sprites : '';
  if (!/^[\w.-]+\.json$/.test(spritesFile)) throw new Error('invalid "sprites" file name');
  const p = join(dir, spritesFile);
  if ((await stat(p)).size > MAX_FILE) throw new Error('sprites file too large');
  return parsePack(manifest, JSON.parse(await readFile(p, 'utf8')));
}

async function loadDir(dir: string, source: 'builtin' | 'user', taken: Set<string>) {
  const out: AnimalPack[] = [];
  let names: string[] = [];
  try {
    names = (await readdir(dir, { withFileTypes: true }))
      .filter((d) => d.isDirectory())
      .map((d) => d.name)
      .sort();
  } catch (e) {
    if (source === 'builtin') log.error('Pack folder not found', `${dir}: ${String(e)}`);
  }
  for (const name of names) {
    try {
      const pack = await readFolder(join(dir, name));
      if (pack.manifest.id !== name) throw new Error(`folder name must be "${pack.manifest.id}"`);
      if (taken.has(pack.manifest.id)) throw new Error('an animal with this id already exists');
      taken.add(pack.manifest.id);
      out.push({ ...pack, source });
      log.success(
        `Pack loaded: ${pack.manifest.id}${source === 'user' ? ' (user)' : ''}`,
        `${Object.keys(pack.sprites.frames).length} frames, ${pack.manifest.variants.length} variants`,
      );
    } catch (e) {
      log.error(`Pack "${name}" skipped`, e instanceof Error ? e.message : String(e));
    }
  }
  return out;
}

/** Loads and validates every pack once. A broken pack is logged and skipped. */
export async function loadPacks(): Promise<AnimalPack[]> {
  if (cache) return cache;
  const taken = new Set<string>();
  const builtin = await loadDir(packsDir(), 'builtin', taken);
  const user = await loadDir(userPacksDir(), 'user', taken);
  cache = [...builtin, ...user];
  return cache;
}

export function reloadPacks(): Promise<AnimalPack[]> {
  cache = null;
  return loadPacks();
}

/** Asks for a .deskpaws.json file, validates it and installs it as a user pack. */
export async function importPack(win: BrowserWindow | null): Promise<string | null> {
  const opts: Electron.OpenDialogOptions = {
    properties: ['openFile'],
    filters: [{ name: 'DeskPaws', extensions: ['json'] }],
  };
  const res = win ? await dialog.showOpenDialog(win, opts) : await dialog.showOpenDialog(opts);
  const file = res.filePaths[0];
  if (res.canceled || !file) return null;
  if ((await stat(file)).size > MAX_FILE) throw new Error('file too large');
  return installPackData(JSON.parse(await readFile(file, 'utf8')));
}

/** Validates a { manifest, sprites } object and installs it as a user pack. */
export async function installPackData(raw: unknown): Promise<string> {
  const o = (raw ?? {}) as { manifest?: unknown; sprites?: unknown };
  const pack = parsePack(o.manifest, o.sprites);
  const existing = (await loadPacks()).find((p) => p.manifest.id === pack.manifest.id);
  if (existing?.source === 'builtin') throw new Error('an animal with this id already exists');
  const dir = join(userPacksDir(), pack.manifest.id);
  await mkdir(dir, { recursive: true });
  await writeFile(
    join(dir, 'manifest.json'),
    JSON.stringify({ ...pack.manifest, sprites: 'sprites.json' }),
  );
  await writeFile(join(dir, 'sprites.json'), JSON.stringify(pack.sprites));
  log.success(`Pack installed: ${pack.manifest.id}`);
  await reloadPacks();
  return pack.manifest.id;
}

/** Saves any pack as one shareable .deskpaws.json file. */
export async function exportPack(id: string, win: BrowserWindow | null): Promise<string | null> {
  const pack = (await loadPacks()).find((p) => p.manifest.id === id);
  if (!pack) throw new Error('unknown pack');
  const opts = {
    defaultPath: join(app.getPath('documents'), `${id}.${FILE_EXT}`),
    filters: [{ name: 'DeskPaws', extensions: ['json'] }],
  };
  const res = win ? await dialog.showSaveDialog(win, opts) : await dialog.showSaveDialog(opts);
  if (res.canceled || !res.filePath) return null;
  const { manifest, sprites } = pack;
  await writeFile(res.filePath, JSON.stringify({ manifest, sprites }));
  log.success(`Pack exported: ${id}`, res.filePath);
  return res.filePath;
}

export async function removePack(id: string): Promise<void> {
  const pack = (await loadPacks()).find((p) => p.manifest.id === id);
  if (!pack || pack.source !== 'user') throw new Error('only added packs can be removed');
  await rm(join(userPacksDir(), id), { recursive: true, force: true });
  log.info(`Pack removed: ${id}`);
  await reloadPacks();
}
