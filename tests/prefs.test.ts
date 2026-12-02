import { describe, expect, it } from 'vitest';
import { activityWeights, DEFAULT_PREFS, parsePrefs } from '@core/prefs';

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
