import { ACHIEVEMENTS, buy, record, type ProgressEvent } from '@core/progress';
import type { Accessory } from '@core/accessories';
import { createLogger } from './logger';
import { readSettings, writeSettings } from './settings';
import { appState } from './state';

/** Points, statistics and achievements: kept in settings.json, mirrored in AppState. */
const log = createLogger('progress');
let onUnlock: (title: string) => void = () => undefined;

export function loadProgress(unlockHandler: (id: string) => void): void {
  onUnlock = unlockHandler;
  appState.update({ progress: readSettings().progress });
}

function save(): void {
  writeSettings({ ...readSettings(), progress: appState.get().progress });
}

export function track(e: ProgressEvent): void {
  const { progress, unlocked } = record(appState.get().progress, e);
  appState.update({ progress });
  // Per-minute ticks are saved with the minute's care save; everything else right away.
  if (e.type !== 'minute' || unlocked.length) save();
  for (const a of unlocked) {
    log.success(`Achievement unlocked: ${a.id}`);
    onUnlock(a.id);
  }
}

export function persistProgress(): void {
  save();
}

export function buyItem(item: Accessory): boolean {
  const r = buy(appState.get().progress, item);
  if (!r.ok) {
    log.warn(`Could not buy ${item}: ${r.reason}`);
    return false;
  }
  appState.update({ progress: r.progress });
  save();
  log.success(`Bought ${item}`);
  return true;
}

export const ACHIEVEMENT_IDS = ACHIEVEMENTS.map((a) => a.id);
