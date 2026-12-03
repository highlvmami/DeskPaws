import { app } from 'electron';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { z } from 'zod';
import { PET_SIZES } from '@core/pack';
import { animalSpecSchema, MAX_ANIMALS } from '@core/ipc';
import { DEFAULT_PREFS, parsePrefs } from '@core/prefs';
import { EMPTY_PROGRESS, parseProgress } from '@core/progress';
import { EMPTY_NOTES, parseNotes } from '@core/notes';
import { createLogger } from './logger';

const log = createLogger('settings');

/** Persisted user settings (the full settings system arrives in Stage 7). */
export const settingsSchema = z.object({
  petSize: z.enum(PET_SIZES).catch('classic'),
  autoUpdate: z.boolean().catch(true),
  /** null = first start: one random cat is adopted. */
  animals: z.array(animalSpecSchema).max(MAX_ANIMALS).nullable().catch(null),
  /** When the animals' needs were last updated (ms), for offline decay. */
  careAt: z.number().nullable().catch(null),
  prefs: z.unknown().transform(parsePrefs).catch(DEFAULT_PREFS),
  progress: z.unknown().transform(parseProgress).catch(EMPTY_PROGRESS),
  notes: z.unknown().transform(parseNotes).catch(EMPTY_NOTES),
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
