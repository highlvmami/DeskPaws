import { describe, expect, it } from 'vitest';
import { compareVersions } from '@core/version';

describe('compareVersions', () => {
  it('orders versions numerically, ignoring a leading v', () => {
    expect(compareVersions('v0.2.1', '0.2.0')).toBeGreaterThan(0);
    expect(compareVersions('0.10.0', '0.9.9')).toBeGreaterThan(0);
    expect(compareVersions('1.0', '1.0.0')).toBe(0);
    expect(compareVersions('0.1.1', 'v0.2.0')).toBeLessThan(0);
  });
});
