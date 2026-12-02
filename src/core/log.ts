import { z } from 'zod';

/** Log levels, ordered by severity. SUCCESS sits next to INFO (it is a "good news" info). */
export const LOG_LEVELS = ['debug', 'info', 'success', 'warn', 'error'] as const;
export type LogLevel = (typeof LOG_LEVELS)[number];

/**
 * Known log sources. The list is open: any short lowercase tag is accepted so that
 * future modules (or packs) can log without touching this file.
 */
export const KNOWN_LOG_MODULES = [
  'app',
  'ipc',
  'window',
  'tray',
  'overlay',
  'ui',
  'physics',
  'world',
  'win32',
  'pack',
  'updater',
  'cloud',
  'care',
] as const;

export const logLevelSchema = z.enum(LOG_LEVELS);
export const logModuleSchema = z
  .string()
  .min(1)
  .max(24)
  .regex(/^[a-z0-9][a-z0-9-]*$/);

export const logWriteSchema = z.object({
  level: logLevelSchema,
  module: logModuleSchema,
  message: z.string().max(4000),
  detail: z.string().max(20000).optional(),
});
export type LogWrite = z.infer<typeof logWriteSchema>;

export interface LogEntry extends LogWrite {
  /** Monotonic id assigned by the main process hub. */
  id: number;
  /** Unix epoch ms. */
  ts: number;
  /** Where the entry came from. */
  origin: 'main' | 'overlay' | 'ui' | 'dock';
}

export function formatLogLine(e: LogEntry): string {
  const t = new Date(e.ts).toISOString();
  const base = `${t} ${e.level.toUpperCase().padEnd(7)} [${e.module}] (${e.origin}) ${e.message}`;
  return e.detail ? `${base}\n    ${e.detail.replace(/\n/g, '\n    ')}` : base;
}

/** Converts anything thrown into a printable detail string (with stack when available). */
export function errorDetail(err: unknown): string {
  if (err instanceof Error) return err.stack ?? `${err.name}: ${err.message}`;
  try {
    return typeof err === 'string' ? err : JSON.stringify(err);
  } catch {
    return String(err);
  }
}
