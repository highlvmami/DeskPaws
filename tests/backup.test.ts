import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { forCloud, keepLocal, mayAutoBackup } from '@core/backup';
import { readJsonSafe, writeJsonSafe } from '../src/main/safeFile';

describe('cloud backup rules', () => {
  const local = { prefs: { calendarUrl: 'https://secret.ics', birthday: '2004-03-22', sky: true } };
  it('never uploads the calendar link or the birthday, and keeps them on restore', () => {
    const sent = forCloud(local);
    expect(JSON.stringify(sent)).not.toMatch(/secret|2004/);
    expect(sent.prefs.sky).toBe(true);
    const back = keepLocal({ prefs: { calendarUrl: '', birthday: '', sky: false } }, local);
    expect(back.prefs).toEqual({ ...local.prefs, sky: false });
  });
  it('does not replace a backup this PC does not know', () => {
    const at = '2026-12-28T10:00:00.123+00:00';
    const none = { backupAt: null, cloudAt: null };
    expect(mayAutoBackup(null, none)).toBe(true);
    expect(mayAutoBackup(at, none)).toBe(false);
    expect(mayAutoBackup(at, { backupAt: 1, cloudAt: '2026-12-28T10:00:00.123Z' })).toBe(true);
    // Another PC backed up in between.
    expect(mayAutoBackup(at, { backupAt: 1, cloudAt: '2026-12-28T09:00:00Z' })).toBe(false);
    // Saved by an older version (own clock only).
    expect(mayAutoBackup(at, { backupAt: Date.parse(at) + 900, cloudAt: null })).toBe(true);
  });
});

describe('settings file', () => {
  it('survives a file cut off half way', () => {
    const file = join(mkdtempSync(join(tmpdir(), 'dp-')), 'settings.json');
    expect(readJsonSafe(file).from).toBe('none');
    writeJsonSafe(file, { animals: 1 }, 1e12);
    writeJsonSafe(file, { animals: 2 }, 1e12 + 1);
    expect(readJsonSafe(file)).toEqual({ data: { animals: 2 }, from: 'file' });
    writeFileSync(file, readFileSync(file, 'utf8').slice(0, 8));
    expect(readJsonSafe(file)).toEqual({ data: { animals: 1 }, from: 'backup' });
    // Writing over a damaged file must not destroy the good copy.
    writeJsonSafe(file, { animals: 3 }, 2e12);
    expect(JSON.parse(readFileSync(`${file}.bak`, 'utf8'))).toEqual({ animals: 1 });
  });
});
