import { app } from 'electron';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parsePack, type AnimalPack } from '@core/pack';
import { createLogger } from './logger';

const log = createLogger('packs');
let cache: AnimalPack[] | null = null;

/** Packs ship next to the app (resources/packs); in development they come from the repo. */
export function packsDir(): string {
  return app.isPackaged ? join(process.resourcesPath, 'packs') : join(app.getAppPath(), 'packs');
}

/** Loads and validates every pack folder once. A broken pack is logged and skipped. */
export async function loadPacks(): Promise<AnimalPack[]> {
  if (cache) return cache;
  const dir = packsDir();
  const out: AnimalPack[] = [];
  let names: string[] = [];
  try {
    names = (await readdir(dir, { withFileTypes: true }))
      .filter((d) => d.isDirectory())
      .map((d) => d.name)
      .sort();
  } catch (e) {
    log.error('Pack folder not found', `${dir}: ${String(e)}`);
  }
  for (const name of names) {
    try {
      const manifest = JSON.parse(await readFile(join(dir, name, 'manifest.json'), 'utf8'));
      const spritesFile = typeof manifest?.sprites === 'string' ? manifest.sprites : '';
      if (!/^[\w.-]+\.json$/.test(spritesFile)) throw new Error('invalid "sprites" file name');
      const sprites = JSON.parse(await readFile(join(dir, name, spritesFile), 'utf8'));
      const pack = parsePack(manifest, sprites);
      out.push(pack);
      log.success(
        `Pack loaded: ${pack.manifest.id}`,
        `${Object.keys(pack.sprites.frames).length} frames, ${pack.manifest.variants.length} variants`,
      );
    } catch (e) {
      log.error(`Pack "${name}" skipped`, e instanceof Error ? e.message : String(e));
    }
  }
  cache = out;
  return out;
}
