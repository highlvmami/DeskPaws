import { ACHIEVEMENTS, buy, record, type ProgressEvent } from '@core/progress';
import { dayKey, giftReady, openGift, type Quest } from '@core/daily';
import type { Accessory } from '@core/accessories';
import { createLogger } from './logger';
import { readSettings, writeSettings } from './settings';
import { appState } from './state';

/** Points, statistics and achievements: kept in settings.json, mirrored in AppState. */
const log = createLogger('progress');
let onUnlock: (title: string) => void = () => undefined;
let onQuest: (q: Quest) => void = () => undefined;

export function loadProgress(
  unlockHandler: (id: string) => void,
  questHandler: (q: Quest) => void = () => undefined,
): void {
  onUnlock = unlockHandler;
  onQuest = questHandler;
  appState.update({ progress: readSettings().progress });
}

function save(): void {
  writeSettings({ ...readSettings(), progress: appState.get().progress });
}

export function track(e: ProgressEvent): void {
  const { progress, unlocked, quests } = record(appState.get().progress, e);
  appState.update({ progress });
  // Per-minute ticks are saved with the minute's care save; everything else right away.
  if (e.type !== 'minute' || unlocked.length) save();
  if (quests.length && e.type === 'minute') save();
  for (const q of quests) {
    log.success(`Daily quest done: ${q.kind} x${q.target}`);
    onQuest(q);
  }
  for (const a of unlocked) {
    log.success(`Achievement unlocked: ${a.id}`);
    onUnlock(a.id);
  }
}

const today = (): string => dayKey(new Date());
const yesterday = (): string => dayKey(new Date(Date.now() - 86_400_000));

export function isGiftReady(): boolean {
  return giftReady(appState.get().progress.gift, today());
}

/** Opens today's gift. Returns the points, or null when it was already opened. */
export function claimGift(): { points: number; streak: number } | null {
  const r = openGift(appState.get().progress.gift, today(), yesterday());
  if (!r) return null;
  appState.update({ progress: { ...appState.get().progress, gift: r.gift } });
  track({ type: 'gift', points: r.points, streak: r.gift.streak });
  log.success(`Daily gift: +${r.points} (day ${r.gift.streak})`);
  return { points: r.points, streak: r.gift.streak };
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
  track({ type: 'buy' });
  log.success(`Bought ${item}`);
  return true;
}

export const ACHIEVEMENT_IDS = ACHIEVEMENTS.map((a) => a.id);
