import type { LogEntry, LogLevel } from './log';

export interface LogFilterSpec {
  levels: Record<LogLevel, boolean>;
  modules: string[];
  search: string;
}

/** Pure filter used by the Logs tab (and unit-tested). Search is case-insensitive. */
export function filterLogs(entries: readonly LogEntry[], f: LogFilterSpec): LogEntry[] {
  const q = f.search.trim().toLocaleLowerCase();
  const mods = f.modules.length ? new Set(f.modules) : null;
  return entries.filter(
    (e) =>
      f.levels[e.level] &&
      (!mods || mods.has(e.module)) &&
      (!q ||
        e.message.toLocaleLowerCase().includes(q) ||
        e.module.includes(q) ||
        (e.detail?.toLocaleLowerCase().includes(q) ?? false)),
  );
}
