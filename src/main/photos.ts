import { app, nativeImage, shell } from 'electron';
import { mkdir, readdir, stat, unlink, writeFile } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { createLogger } from './logger';
import { broadcastToOverlays } from './windows/overlays';

/**
 * Photo mode: the overlay draws its animals onto a little backdrop (never the real desktop,
 * so nothing private ends up in a photo) and sends the PNG here; photos live in
 * Pictures/DeskPaws.
 */
const log = createLogger('photos');
const NAME = /^deskpaws-[0-9TZ-]+\.png$/;
const MAX_BYTES = 8 * 1024 * 1024;

export const photoDir = (): string => join(app.getPath('pictures'), 'DeskPaws');

let pending: ((ok: boolean) => void) | null = null;

/** Asks the overlay(s) for a snapshot; resolves when one arrives (or after 3 s). */
export function takePhoto(): Promise<boolean> {
  return new Promise((resolve) => {
    pending?.(false);
    pending = resolve;
    broadcastToOverlays('photo:snap', undefined);
    setTimeout(() => {
      if (pending === resolve) {
        pending = null;
        resolve(false);
      }
    }, 3000);
  });
}

export async function savePhoto(dataUrl: string): Promise<void> {
  const done = pending;
  pending = null;
  const m = /^data:image\/png;base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
  const buf = m ? Buffer.from(m[1]!, 'base64') : null;
  if (!buf || buf.length > MAX_BYTES || nativeImage.createFromBuffer(buf).isEmpty()) {
    log.warn('Photo ignored (not a valid PNG)');
    done?.(false);
    return;
  }
  await mkdir(photoDir(), { recursive: true });
  const name = `deskpaws-${new Date().toISOString().replace(/[:.]/g, '-')}.png`;
  await writeFile(join(photoDir(), name), buf);
  log.success('Photo saved', name);
  done?.(true);
}

export interface PhotoInfo {
  name: string;
  at: number;
  thumb: string;
}

export async function listPhotos(): Promise<PhotoInfo[]> {
  let names: string[] = [];
  try {
    names = (await readdir(photoDir())).filter((n) => NAME.test(n));
  } catch {
    return [];
  }
  const out = await Promise.all(
    names.map(async (name) => {
      const p = join(photoDir(), name);
      const img = nativeImage.createFromPath(p);
      const { width } = img.getSize();
      const thumb = width > 360 ? img.resize({ width: 360, quality: 'good' }) : img;
      return { name, at: (await stat(p)).mtimeMs, thumb: thumb.toDataURL() };
    }),
  );
  return out.sort((a, b) => b.at - a.at).slice(0, 60);
}

const safe = (name: string): string | null => (NAME.test(basename(name)) ? basename(name) : null);

export async function deletePhoto(name: string): Promise<void> {
  const n = safe(name);
  if (n) await unlink(join(photoDir(), n)).catch(() => undefined);
}

export async function openPhoto(name?: string): Promise<void> {
  await mkdir(photoDir(), { recursive: true });
  const n = name ? safe(name) : null;
  const err = await shell.openPath(n ? join(photoDir(), n) : photoDir());
  if (err) log.warn('Could not open photo', err);
}
