import { screen } from 'electron';
import { dueReminders, type Notes } from '@core/notes';
import type { Placement } from '@core/ipc';
import { createLogger } from './logger';
import { track } from './progress';
import { appState } from './state';
import { readSettings, writeSettings } from './settings';
import { broadcastToOverlays, overlayDisplayFor } from './windows/overlays';

/**
 * Reminders, the to-do sign and animals walking between monitors.
 */
const log = createLogger('life');

// ---- Notes (reminders + to-dos) ---------------------------------------------------------------
let notice: (text: string) => void = () => undefined;

function saveNotes(notes: Notes): void {
  appState.update({ notes });
  writeSettings({ ...readSettings(), notes });
}

export function setNotes(patch: Partial<Notes>): void {
  const cur = appState.get().notes;
  const next = { ...cur, ...patch };
  // The sign holder must be one of the animals.
  if (next.signHolder && !appState.get().animals.some((a) => a.id === next.signHolder))
    next.signHolder = null;
  next.reminders = [...next.reminders].sort((a, b) => a.at - b.at);
  // Newly ticked to-dos count for quests and achievements.
  const before = new Set(cur.todos.filter((t) => t.done).map((t) => t.id));
  const ticked = next.todos.filter((t) => t.done && !before.has(t.id)).length;
  saveNotes(next);
  for (let i = 0; i < ticked; i++) track({ type: 'todo' });
}

function checkReminders(): void {
  const notes = appState.get().notes;
  if (!notes.reminders.length) return;
  const { due, rest } = dueReminders(notes.reminders, Date.now());
  if (!due.length) return;
  for (const r of due) {
    log.info('Reminder');
    broadcastToOverlays('world:reminder', { text: r.text });
    notice(r.text);
    track({ type: 'reminder' });
  }
  saveNotes({ ...notes, reminders: rest });
}

export function startLife(opts: { notice: (text: string) => void }): void {
  notice = opts.notice;
  appState.update({ notes: readSettings().notes });
  checkReminders();
  setInterval(checkReminders, 10_000).unref();
  appState.onChange((st) => {
    if (!st.prefs.roam && Object.keys(st.placement).length) appState.update({ placement: {} });
  });
  screen.on('display-removed', (_e, d) => {
    const placement = Object.fromEntries(
      Object.entries(appState.get().placement).filter(([, p]) => p.displayId !== d.id),
    );
    appState.update({ placement });
  });
}

// ---- Multi-monitor roaming ------------------------------------------------------------------
type Rect = { x: number; y: number; width: number; height: number };

/** The monitor touching `cur` on `side` with the most vertical overlap, if any. */
export function neighbour<T extends { id: number; bounds: Rect }>(
  cur: Rect,
  side: 'left' | 'right',
  displays: readonly T[],
): T | null {
  let best: T | null = null;
  let bestOverlap = 0;
  for (const d of displays) {
    const b = d.bounds;
    const touches =
      side === 'right'
        ? Math.abs(b.x - (cur.x + cur.width)) <= 2
        : Math.abs(b.x + b.width - cur.x) <= 2;
    if (!touches) continue;
    const overlap = Math.min(b.y + b.height, cur.y + cur.height) - Math.max(b.y, cur.y);
    if (overlap > bestOverlap) {
      best = d;
      bestOverlap = overlap;
    }
  }
  return best;
}

const lastCross = new Map<string, number>();

/** An animal walked off its monitor's edge: move it to the neighbouring one, if there is one. */
export function crossMonitor(webContentsId: number, id: string, side: 'left' | 'right'): void {
  const s = appState.get();
  if (!s.prefs.roam || !s.animals.some((a) => a.id === id)) return;
  const now = Date.now();
  if (now - (lastCross.get(id) ?? 0) < 3000) return;
  const from = overlayDisplayFor(webContentsId);
  if (!from) return;
  const to = neighbour(from.bounds, side, screen.getAllDisplays());
  if (!to) return;
  lastCross.set(id, now);
  const p: Placement = {
    displayId: to.id,
    enter: { side: side === 'right' ? 'left' : 'right', at: now },
  };
  log.info(`An animal walked over to display ${to.id}`);
  appState.update({ placement: { ...s.placement, [id]: p } });
}
