import { app } from 'electron';
import { existsSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';

/**
 * Portable mode (E5): electron-builder's portable target sets PORTABLE_EXECUTABLE_DIR.
 * In that case all user data lives next to the exe in `data/`, so nothing is written to
 * %APPDATA%. Must run before `app.whenReady()` and before anything reads userData.
 */
export function configurePaths(): { portable: boolean; userData: string } {
  const portableDir = process.env.PORTABLE_EXECUTABLE_DIR;
  const forced = process.argv.includes('--portable');
  if (portableDir || forced) {
    const base = portableDir ?? dirname(app.getPath('exe'));
    const dataDir = join(base, 'data');
    if (!existsSync(dataDir)) mkdirSync(dataDir, { recursive: true });
    app.setPath('userData', dataDir);
    app.setPath('logs', join(dataDir, 'logs'));
    return { portable: true, userData: dataDir };
  }
  app.setAppLogsPath(join(app.getPath('userData'), 'logs'));
  return { portable: false, userData: app.getPath('userData') };
}
