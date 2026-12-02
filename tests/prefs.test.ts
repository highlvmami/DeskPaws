import { describe, expect, it } from 'vitest';
import { activityWeights, DEFAULT_PREFS, parsePrefs } from '@core/prefs';
import { nextPlaying } from '@core/system';

describe('prefs', () => {
  it('broken fields fall back one by one', () => {
    const p = parsePrefs({ language: 'en', theme: 'purple', bubbles: false, extra: 1 });
    expect(p).toEqual({ ...DEFAULT_PREFS, language: 'en', bubbles: false });
    expect(parsePrefs(null)).toEqual(DEFAULT_PREFS);
  });
  it('calm animals rest more, lively ones move more', () => {
    const base = { walk: 4, sit: 2 };
    const calm = activityWeights(base, 'calm');
    const lively = activityWeights(base, 'lively');
    expect(calm.walk! / calm.sit!).toBeLessThan(1);
    expect(lively.walk! / lively.sit!).toBeGreaterThan(2);
  });
});

describe('system', () => {
  it('night wraps around midnight', async () => {
    const { isNight } = await import('@core/system');
    expect(isNight(new Date(2026, 0, 1, 23, 30))).toBe(true);
    expect(isNight(new Date(2026, 0, 1, 3))).toBe(true);
    expect(isNight(new Date(2026, 0, 1, 12))).toBe(false);
  });
  it('busy needs a few hot samples and a few cool ones to clear', async () => {
    const { nextBusy } = await import('@core/system');
    expect(nextBusy(false, [0.9, 0.95])).toBe(false);
    expect(nextBusy(false, [0.9, 0.95, 0.9])).toBe(true);
    expect(nextBusy(true, [0.9, 0.5, 0.4])).toBe(true);
    expect(nextBusy(true, [0.5, 0.5, 0.4])).toBe(false);
  });
});

describe('nextPlaying', () => {
  it('needs most of two seconds of sound to start and three quiet seconds to stop', () => {
    expect(nextPlaying(false, [0, 0, 0.5, 0, 0, 0, 0, 0])).toBe(false);
    expect(nextPlaying(false, Array(8).fill(0.3))).toBe(true);
    expect(nextPlaying(true, [...Array(11).fill(0), 0.2])).toBe(true);
    expect(nextPlaying(true, Array(12).fill(0.001))).toBe(false);
  });
});
