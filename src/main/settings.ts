import { app } from 'electron';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { z } from 'zod';
import { PET_SIZES } from '@core/pack';
import { createLogger } from './logger';

const log = createLogger('settings');

/** Persisted user settings (the full settings system arrives in Stage 7). */
const settingsSchema = z.object({
  petSize: z.enum(PET_SIZES).catch('classic'),
  autoUpdate: z.boolean().catch(true),
});
export type Settings = z.infer<typeof settingsSchema>;

const file = (): string => join(app.getPath('userData'), 'settings.json');

export function readSettings(): Settings {
  try {
    return settingsSchema.parse(JSON.parse(readFileSync(file(), 'utf8')));
  } catch {
    return settingsSchema.parse({});
  }
}

export function writeSettings(s: Settings): void {
  try {
    writeFileSync(file(), JSON.stringify(s, null, 2), 'utf8');
  } catch (e) {
    log.warn('Could not save settings', String(e));
  }
}
