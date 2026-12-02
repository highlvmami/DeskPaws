import { app } from 'electron';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const MAIN_DIR = dirname(fileURLToPath(import.meta.url));

export type Page = 'ui' | 'overlay' | 'dock';

export function preloadPath(name: 'control' | 'overlay' | 'dock'): string {
  return join(MAIN_DIR, '../preload', `${name}.cjs`);
}

/** Loads a renderer page from the Vite dev server in dev, from disk when packaged. */
export function pageUrl(page: Page): string {
  const dev = process.env.ELECTRON_RENDERER_URL;
  if (!app.isPackaged && dev) return `${dev}/${page}/index.html`;
  return pathToFileURL(join(MAIN_DIR, '../renderer', page, 'index.html')).toString();
}

/** Only our own pages may talk to IPC or navigate. */
export function isTrustedUrl(url: string): boolean {
  const dev = process.env.ELECTRON_RENDERER_URL;
  if (!app.isPackaged && dev && url.startsWith(dev)) return true;
  if (!url.startsWith('file://')) return false;
  const rendererRoot = pathToFileURL(join(MAIN_DIR, '../renderer')).toString();
  return url.startsWith(rendererRoot);
}
