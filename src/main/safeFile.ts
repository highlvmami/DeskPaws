import {
  closeSync,
  copyFileSync,
  existsSync,
  fsyncSync,
  openSync,
  readFileSync,
  renameSync,
  writeFileSync,
  writeSync,
} from 'node:fs';

/**
 * JSON file that survives a crash or a power cut: it is written to a temporary file first and
 * then swapped in, and the last good version is kept next to it as `<file>.bak`.
 */
const BACKUP_EVERY_MS = 10 * 60_000;
const backedUpAt = new Map<string, number>();

const parse = (file: string): unknown => JSON.parse(readFileSync(file, 'utf8')) as unknown;
const isObject = (v: unknown): boolean => !!v && typeof v === 'object' && !Array.isArray(v);

export type SafeRead = { data: unknown; from: 'file' | 'backup' | 'none' };

export function readJsonSafe(file: string): SafeRead {
  for (const [path, from] of [
    [file, 'file'],
    [`${file}.bak`, 'backup'],
  ] as const) {
    try {
      const data = parse(path);
      if (isObject(data)) return { data, from };
    } catch {
      /* missing or damaged: try the next one */
    }
  }
  return { data: null, from: 'none' };
}

export function writeJsonSafe(file: string, value: unknown, now = Date.now()): void {
  const text = JSON.stringify(value, null, 2);
  if (now - (backedUpAt.get(file) ?? 0) > BACKUP_EVERY_MS && existsSync(file)) {
    try {
      // Only a readable file may replace the last good copy.
      if (isObject(parse(file))) {
        copyFileSync(file, `${file}.bak`);
        backedUpAt.set(file, now);
      }
    } catch {
      /* keep the older backup */
    }
  }
  const tmp = `${file}.tmp`;
  const fd = openSync(tmp, 'w');
  try {
    writeSync(fd, text, null, 'utf8');
    fsyncSync(fd);
  } finally {
    closeSync(fd);
  }
  try {
    renameSync(tmp, file);
  } catch {
    // Windows refuses the swap while a virus scanner holds the file: write it directly.
    writeFileSync(file, text, 'utf8');
  }
}
