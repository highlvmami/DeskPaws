import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { climbReach } from '@core/packArt';
import type { PackSprites } from '@core/pack';
import { accelFrom, parsePrefs, prefsPatchSchema, shortcutKeys } from '@core/prefs';
import { dueReminders, nextRepeat } from '@core/notes';
import { searchTerm } from '@core/cloud';
import { skyFromCode, weatherKind, weatherMood } from '@core/realWeather';
import { isNight } from '@core/system';

const sprites = (id: string): PackSprites =>
  JSON.parse(readFileSync(`packs/${id}/sprites.json`, 'utf8')) as PackSprites;

describe('climbing', () => {
  it('knows how far the paws reach, so they end on the wall', () => {
    for (const id of ['cat', 'dog', 'bird', 'penguin', 'octopus', 'turtle'])
      expect(climbReach(sprites(id), id), id).toBeGreaterThanOrEqual(12);
    for (const id of ['cat', 'turtle', 'snake', 'ghost', 'ants'])
      expect(climbReach(sprites(id), id), id).toBeLessThanOrEqual(16);
  });
});

describe('shortcuts', () => {
  const key = (code: string, m = {}) =>
    accelFrom({ ctrlKey: false, altKey: false, shiftKey: false, code, ...m });
  it('needs Ctrl or Alt and one plain key', () => {
    expect(key('KeyG', { ctrlKey: true, altKey: true })).toBe('CommandOrControl+Alt+G');
    expect(key('F5', { altKey: true })).toBe('Alt+F5');
    expect(key('KeyG', { shiftKey: true })).toBeNull();
    expect(key('KeyG')).toBeNull();
    expect(key('ArrowUp', { ctrlKey: true })).toBeNull();
  });
  it('keeps defaults for the rest and allows switching one off', () => {
    const p = parsePrefs({ keys: { photo: '', 'feed-all': 'Alt+Shift+F' } });
    expect(shortcutKeys(p, 'photo')).toBe('');
    expect(shortcutKeys(p, 'feed-all')).toBe('Alt+Shift+F');
    expect(shortcutKeys(p, 'toggle-pause')).toBe('CommandOrControl+Alt+P');
    expect(prefsPatchSchema.safeParse({ keys: { photo: 'S' } }).success).toBe(false);
  });
});

describe('repeating reminders', () => {
  const at = new Date(2026, 11, 25, 9, 0).getTime(); // a Friday
  it('moves on to the next day, weekday or week at the same time', () => {
    const now = at + 1000;
    expect(nextRepeat(at, 'once', now)).toBeNull();
    expect(nextRepeat(at, 'daily', now)).toBe(new Date(2026, 11, 26, 9, 0).getTime());
    expect(nextRepeat(at, 'weekdays', now)).toBe(new Date(2026, 11, 28, 9, 0).getTime());
    expect(nextRepeat(at, 'weekly', now)).toBe(new Date(2027, 0, 1, 9, 0).getTime());
  });
  it('rings once after months away and keeps the clock time', () => {
    const now = new Date(2027, 5, 10, 12, 0).getTime();
    const r = dueReminders([{ id: 'abcd', at, text: 'x', repeat: 'daily' }], now);
    expect(r.due).toHaveLength(1);
    expect(r.rest[0]!.at).toBe(new Date(2027, 5, 11, 9, 0).getTime());
  });
});

describe('small rules', () => {
  it('weather codes become what the animals understand', () => {
    expect([0, 3, 45, 61, 75, 85, 96].map(skyFromCode)).toEqual([
      'clear',
      'clouds',
      'clouds',
      'rain',
      'snow',
      'snow',
      'storm',
    ]);
    expect(weatherKind({ sky: 'storm', temp: 20 })).toBe('rain');
    expect(weatherMood({ sky: 'clear', temp: 34 })).toBe('hot');
    expect(weatherMood(null)).toBeNull();
  });
  it('gallery search cannot break out of its filter', () => {
    expect(searchTerm('  kedi,owner.eq.(1)% ')).toBe('kedi owner eq 1');
    expect(searchTerm('Şirin-Ördek')).toBe('Şirin-Ördek');
  });
  it('equal night hours mean no night', () => {
    expect(isNight(new Date(2026, 0, 1, 7), 7, 7)).toBe(false);
  });
});
