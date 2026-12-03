import { create } from 'zustand';
import type { AppState, DisplayEntities } from '@core/ipc';
import { LOG_LEVELS, type LogEntry, type LogLevel } from '@core/log';
import type { Language } from '@core/i18n';
import type { AnimalPack } from '@core/pack';

export const UI_LOG_CAP = 5000;

export const TAB_IDS = [
  'logs',
  'notes',
  'packs',
  'store',
  'achievements',
  'gallery',
  'stats',
  'changes',
  'about',
  'settings',
] as const;
export type TabId = (typeof TAB_IDS)[number];

export type Theme = 'dark' | 'light';

interface LogFilters {
  levels: Record<LogLevel, boolean>;
  /** Empty set = all modules. */
  modules: string[];
  search: string;
}

interface UiStore {
  app: AppState | null;
  packs: AnimalPack[];
  displays: DisplayEntities[];
  tab: TabId;
  picking: boolean;
  setPicking(p: boolean): void;
  theme: Theme;
  language: Language;

  logs: LogEntry[];
  /** When frozen, new lines are collected but not shown until resumed. */
  logsFrozen: boolean;
  frozenBacklog: LogEntry[];
  autoscroll: boolean;
  selectedLogId: number | null;
  filters: LogFilters;

  setApp(s: AppState): void;
  setPacks(p: AnimalPack[]): void;
  setDisplays(d: DisplayEntities[]): void;
  setTab(t: TabId): void;
  setTheme(t: Theme): void;
  setLanguage(l: Language): void;

  replaceLogs(entries: LogEntry[]): void;
  appendLogs(entries: LogEntry[]): void;
  clearLogs(): void;
  setFrozen(f: boolean): void;
  setAutoscroll(a: boolean): void;
  selectLog(id: number | null): void;
  toggleLevel(l: LogLevel): void;
  toggleModule(m: string): void;
  clearModuleFilter(): void;
  setSearch(q: string): void;
}

const cap = (a: LogEntry[]): LogEntry[] => (a.length > UI_LOG_CAP ? a.slice(-UI_LOG_CAP) : a);

export const useUi = create<UiStore>((set) => ({
  app: null,
  packs: [],
  displays: [],
  tab: 'logs',
  picking: false,
  setPicking: (picking) => set({ picking }),
  theme: 'dark',
  language: 'tr',

  logs: [],
  logsFrozen: false,
  frozenBacklog: [],
  autoscroll: true,
  selectedLogId: null,
  filters: {
    levels: Object.fromEntries(LOG_LEVELS.map((l) => [l, true])) as Record<LogLevel, boolean>,
    modules: [],
    search: '',
  },

  setApp: (app) =>
    set({
      app,
      language: app.prefs.language,
      theme:
        app.prefs.theme === 'system'
          ? window.matchMedia?.('(prefers-color-scheme: light)').matches
            ? 'light'
            : 'dark'
          : app.prefs.theme,
    }),
  setPacks: (packs) => set({ packs }),
  setDisplays: (displays) => set({ displays }),
  setTab: (tab) => set({ tab }),
  setTheme: (theme) => set({ theme }),
  setLanguage: (language) => set({ language }),

  replaceLogs: (entries) => set({ logs: cap(entries), frozenBacklog: [] }),
  appendLogs: (entries) =>
    set((s) => {
      // History fetch and live pushes can overlap: ids are monotonic, so drop anything seen.
      const lastId = (s.frozenBacklog.at(-1) ?? s.logs.at(-1))?.id ?? 0;
      const fresh = entries.filter((e) => e.id > lastId);
      if (!fresh.length) return {};
      return s.logsFrozen
        ? { frozenBacklog: cap([...s.frozenBacklog, ...fresh]) }
        : { logs: cap([...s.logs, ...fresh]) };
    }),
  clearLogs: () => set({ logs: [], frozenBacklog: [], selectedLogId: null }),
  setFrozen: (f) =>
    set((s) =>
      f
        ? { logsFrozen: true }
        : { logsFrozen: false, logs: cap([...s.logs, ...s.frozenBacklog]), frozenBacklog: [] },
    ),
  setAutoscroll: (autoscroll) => set({ autoscroll }),
  selectLog: (selectedLogId) => set({ selectedLogId }),
  toggleLevel: (l) =>
    set((s) => ({
      filters: { ...s.filters, levels: { ...s.filters.levels, [l]: !s.filters.levels[l] } },
    })),
  toggleModule: (m) =>
    set((s) => {
      const has = s.filters.modules.includes(m);
      return {
        filters: {
          ...s.filters,
          modules: has ? s.filters.modules.filter((x) => x !== m) : [...s.filters.modules, m],
        },
      };
    }),
  clearModuleFilter: () => set((s) => ({ filters: { ...s.filters, modules: [] } })),
  setSearch: (search) => set((s) => ({ filters: { ...s.filters, search } })),
}));
