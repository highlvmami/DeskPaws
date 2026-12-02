import { describe, expect, it } from 'vitest';
import { filterLogs } from '@core/logFilter';
import { formatLogLine, logWriteSchema, errorDetail, type LogEntry } from '@core/log';

const mk = (
  id: number,
  level: LogEntry['level'],
  module: string,
  message: string,
  detail?: string,
): LogEntry => ({
  id,
  ts: 0,
  level,
  module,
  message,
  detail,
  origin: 'main',
});
const all = { debug: true, info: true, success: true, warn: true, error: true };
const entries = [
  mk(1, 'debug', 'physics', 'tick'),
  mk(2, 'info', 'app', 'Starting'),
  mk(3, 'error', 'win32', 'ListView not found', 'Error: boom\n  at x'),
  mk(4, 'success', 'app', 'Ready'),
  mk(5, 'warn', 'updater', 'Rate limited'),
];

describe('log filtering', () => {
  it('filters by level', () => {
    const r = filterLogs(entries, {
      levels: { ...all, debug: false, info: false },
      modules: [],
      search: '',
    });
    expect(r.map((e) => e.id)).toEqual([3, 4, 5]);
  });
  it('filters by module', () => {
    expect(
      filterLogs(entries, { levels: all, modules: ['app'], search: '' }).map((e) => e.id),
    ).toEqual([2, 4]);
  });
  it('searches message, module and detail case-insensitively', () => {
    expect(
      filterLogs(entries, { levels: all, modules: [], search: 'BOOM' }).map((e) => e.id),
    ).toEqual([3]);
    expect(
      filterLogs(entries, { levels: all, modules: [], search: 'updater' }).map((e) => e.id),
    ).toEqual([5]);
  });
});

describe('log schema', () => {
  it('accepts valid writes and rejects bad module tags / levels', () => {
    expect(logWriteSchema.safeParse({ level: 'info', module: 'pack', message: 'x' }).success).toBe(
      true,
    );
    expect(logWriteSchema.safeParse({ level: 'fatal', module: 'pack', message: 'x' }).success).toBe(
      false,
    );
    expect(
      logWriteSchema.safeParse({ level: 'info', module: 'Bad Tag!', message: 'x' }).success,
    ).toBe(false);
  });
  it('formats lines with indented detail', () => {
    const line = formatLogLine(entries[2]!);
    expect(line).toContain('ERROR');
    expect(line).toContain('[win32]');
    expect(line).toContain('\n    Error: boom');
  });
  it('errorDetail keeps stacks', () => {
    expect(errorDetail(new Error('x'))).toContain('Error: x');
    expect(errorDetail({ a: 1 })).toBe('{"a":1}');
  });
});
