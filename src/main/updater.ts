import { app, net, shell } from 'electron';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { z } from 'zod';
import { compareVersions } from '@core/version';
import { createLogger } from './logger';
import { appState } from './state';

/**
 * Update check: one anonymous GET to the GitHub releases API (nothing about the user is sent).
 * When a newer version exists, the setup wizard of that release is downloaded, verified against
 * GitHub's SHA-256 digest and started on the current install folder; the app then quits so the
 * wizard can replace its files. Portable copies just open the release page.
 */
const log = createLogger('update');
const REPO = 'highlvmami/DeskPaws';
const API = `https://api.github.com/repos/${REPO}/releases/latest`;
const SETUP = 'DeskPaws-Setup.exe';
const DAY = 24 * 60 * 60 * 1000;

const releaseSchema = z.object({
  tag_name: z.string().max(40),
  html_url: z.string().url(),
  assets: z
    .array(
      z.object({
        name: z.string(),
        browser_download_url: z.string().url(),
        size: z.number(),
        digest: z.string().nullish(),
      }),
    )
    .max(50),
});
type Release = z.infer<typeof releaseSchema>;

let latest: Release | null = null;
let timer: NodeJS.Timeout | null = null;

export function isPortable(): boolean {
  return !!process.env.PORTABLE_EXECUTABLE_DIR || process.argv.includes('--portable');
}

let lastOk = false;
export const lastCheckOk = (): boolean => lastOk;

export async function checkForUpdate(manual = false): Promise<string | null> {
  lastOk = false;
  if (!app.isPackaged && !manual) return null;
  try {
    const res = await net.fetch(API, {
      headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'DeskPaws-updater' },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    latest = releaseSchema.parse(await res.json());
    const version = latest.tag_name.replace(/^v/i, '');
    const newer = compareVersions(version, app.getVersion()) > 0;
    lastOk = true;
    appState.update({ update: newer ? version : null });
    if (newer) log.success(`Update available: v${version}`, `installed v${app.getVersion()}`);
    else log.info(`Up to date (v${app.getVersion()})`);
    return newer ? version : null;
  } catch (e) {
    log.warn('Update check failed', e instanceof Error ? e.message : String(e));
    return null;
  }
}

/** True when this copy can replace itself through the setup wizard (installed, Windows). */
export function canSelfUpdate(): boolean {
  return app.isPackaged && process.platform === 'win32' && !isPortable();
}

/** Checks a few seconds after start and then once a day; `onFound` decides what to do. */
export function scheduleUpdateChecks(onFound: (version: string) => void): void {
  if (timer) return;
  const run = async (): Promise<void> => {
    const v = await checkForUpdate();
    if (v) onFound(v);
  };
  setTimeout(() => void run(), 5000).unref();
  timer = setInterval(() => void run(), DAY);
  timer.unref();
}

export const releasePage = (): string =>
  latest?.html_url ?? `https://github.com/${REPO}/releases/latest`;

/** Downloads + verifies the new setup wizard and starts it; resolves true if the app should quit. */
export async function installUpdate(): Promise<boolean> {
  if (!latest) await checkForUpdate(true);
  if (!latest || !appState.get().update) return false;
  const asset = latest.assets.find((a) => a.name === SETUP);
  if (isPortable() || process.platform !== 'win32' || !asset) {
    await shell.openExternal(latest.html_url);
    return false;
  }
  log.info(`Downloading ${SETUP} (${Math.round(asset.size / 1024)} KB)`);
  const res = await net.fetch(asset.browser_download_url);
  if (!res.ok) throw new Error(`download failed: HTTP ${res.status}`);
  const data = Buffer.from(await res.arrayBuffer());
  const want = asset.digest?.startsWith('sha256:') ? asset.digest.slice(7).toLowerCase() : '';
  const got = createHash('sha256').update(data).digest('hex');
  // No published digest means nothing to check against: never run an unverified file.
  if (!want) throw new Error('the release has no SHA-256 digest; not installing');
  if (want !== got) throw new Error('downloaded setup failed the SHA-256 check');
  const file = join(app.getPath('temp'), `DeskPaws-Setup-${latest.tag_name}.exe`);
  await writeFile(file, data);
  const target = dirname(app.getPath('exe'));
  const child = spawn(file, ['--target', target, '--update'], { detached: true, stdio: 'ignore' });
  child.unref();
  log.success(`Started the setup wizard for ${latest.tag_name}`, target);
  return true;
}
