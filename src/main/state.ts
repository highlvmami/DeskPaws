import { EventEmitter } from 'node:events';
import { app } from 'electron';
import type { AppState } from '@core/ipc';
import { DEFAULT_PREFS } from '@core/prefs';
import { FOCUS_OFF, IDLE_SYSTEM } from '@core/system';
import { EMPTY_PROGRESS } from '@core/progress';
import { EMPTY_NOTES } from '@core/notes';

/** Tiny observable app-level state living in the main process. */
class AppStateStore extends EventEmitter {
  private state: AppState = {
    paused: false,
    controlVisible: false,
    version: app.getVersion(),
    platform: process.platform,
    petSize: 'classic',
    autoUpdate: true,
    update: null,
    animals: [],
    prefs: DEFAULT_PREFS,
    system: IDLE_SYSTEM,
    focus: FOCUS_OFF,
    progress: EMPTY_PROGRESS,
    notes: EMPTY_NOTES,
    placement: {},
    takenShortcuts: [],
  };

  get(): AppState {
    return this.state;
  }

  update(patch: Partial<AppState>): AppState {
    const next = { ...this.state, ...patch };
    const changed = (Object.keys(patch) as (keyof AppState)[]).some(
      (k) => this.state[k] !== next[k],
    );
    this.state = next;
    if (changed) this.emit('change', next);
    return next;
  }

  onChange(fn: (s: AppState) => void): () => void {
    this.on('change', fn);
    return () => this.off('change', fn);
  }
}

export const appState = new AppStateStore();
