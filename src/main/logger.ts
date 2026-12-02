import log from 'electron-log/main';
import { existsSync, renameSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { app } from 'electron';
import { RingBuffer } from '@core/ringBuffer';
import { errorDetail, type LogEntry, type LogLevel, type LogWrite } from '@core/log';

export const LOG_RING_CAPACITY = 5000;
const MAX_FILE_BYTES = 2 * 1024 * 1024;
const KEEP_ARCHIVES = 5;

type Sink = (entries: LogEntry[]) => void;

/**
 * Central log hub (E4). Main-process and renderer logs all flow through here:
 *  - kept in a 5000-line ring buffer for the Logs tab,
 *  - written to rotating files on local disk (never uploaded anywhere),
 *  - pushed to the control window in small batches while it is visible.
 */
class LogHub {
  private ring = new RingBuffer<LogEntry>(LOG_RING_CAPACITY);
  private nextId = 1;
  private pending: LogEntry[] = [];
  private flushTimer: NodeJS.Timeout | null = null;
  private sink: Sink | null = null;

  init(): void {
    log.transports.file.resolvePathFn = () => join(app.getPath('logs'), 'deskpaws.log');
    log.transports.file.maxSize = MAX_FILE_BYTES;
    log.transports.file.format = '{iso} {text}';
    log.transports.file.archiveLogFn = (file) => {
      // deskpaws.log → deskpaws.1.log → … → deskpaws.5.log (oldest dropped)
      const p = file.toString();
      const base = p.replace(/\.log$/, '');
      try {
        const oldest = `${base}.${KEEP_ARCHIVES}.log`;
        if (existsSync(oldest)) rmSync(oldest);
        for (let i = KEEP_ARCHIVES - 1; i >= 1; i--) {
          const src = `${base}.${i}.log`;
          if (existsSync(src)) renameSync(src, `${base}.${i + 1}.log`);
        }
        renameSync(p, `${base}.1.log`);
      } catch (e) {
        console.error('log rotation failed', e);
      }
    };
    log.transports.console.format = '{h}:{i}:{s} {text}';
    log.transports.console.level = app.isPackaged ? false : 'debug';
    log.transports.file.level = 'debug';
  }

  setSink(sink: Sink | null): void {
    this.sink = sink;
  }

  write(input: LogWrite, origin: LogEntry['origin'] = 'main'): LogEntry {
    const entry: LogEntry = { ...input, id: this.nextId++, ts: Date.now(), origin };
    this.ring.push(entry);
    const text = `${entry.level.toUpperCase()} [${entry.module}] (${origin}) ${entry.message}${
      entry.detail ? `\n${entry.detail}` : ''
    }`;
    const target = entry.level === 'success' ? 'info' : entry.level;
    log[target](text);
    this.pending.push(entry);
    this.scheduleFlush();
    return entry;
  }

  history(): LogEntry[] {
    return this.ring.toArray();
  }

  clear(): void {
    this.ring.clear();
    this.pending = [];
  }

  filePath(): string {
    return log.transports.file.getFile().path;
  }

  private scheduleFlush(): void {
    if (this.flushTimer) return;
    this.flushTimer = setTimeout(() => {
      this.flushTimer = null;
      const batch = this.pending;
      this.pending = [];
      if (batch.length && this.sink) this.sink(batch);
    }, 100);
  }
}

export const logHub = new LogHub();

/** Convenience logger bound to a module tag. */
export function createLogger(module: string) {
  const w = (level: LogLevel) => (message: string, detail?: unknown) =>
    logHub.write({
      level,
      module,
      message,
      detail:
        detail === undefined
          ? undefined
          : typeof detail === 'string'
            ? detail
            : errorDetail(detail),
    });
  return {
    debug: w('debug'),
    info: w('info'),
    success: w('success'),
    warn: w('warn'),
    error: w('error'),
  };
}
export type Logger = ReturnType<typeof createLogger>;
