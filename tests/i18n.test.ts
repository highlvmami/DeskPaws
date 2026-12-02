import { describe, expect, it } from 'vitest';
import { createI18n, flattenKeys, RESOURCES, DEFAULT_LANGUAGE } from '@core/i18n';

describe('i18n', () => {
  const base = flattenKeys(RESOURCES[DEFAULT_LANGUAGE]).sort();

  for (const [lng, res] of Object.entries(RESOURCES)) {
    it(`${lng} has exactly the same keys as ${DEFAULT_LANGUAGE}`, () => {
      expect(flattenKeys(res).sort()).toEqual(base);
    });
    it(`${lng} has no empty strings`, () => {
      const walk = (o: unknown): string[] =>
        typeof o === 'string' ? [o] : Object.values(o as object).flatMap(walk);
      expect(walk(res).every((s) => s.trim().length > 0)).toBe(true);
    });
  }

  it('interpolates and switches language without restart', () => {
    const i = createI18n('tr');
    expect(i.t('animals.count', { count: 1, limit: 6 })).toBe('1 / 6 hayvan');
    void i.changeLanguage('en');
    expect(i.t('animals.count', { count: 1, limit: 6 })).toBe('1 / 6 animals');
  });
});
