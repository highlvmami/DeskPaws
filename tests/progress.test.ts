import { describe, expect, it } from 'vitest';
import { buy, EMPTY_PROGRESS, parseProgress, record } from '@core/progress';

describe('progress', () => {
  it('adopting the first animal unlocks an achievement and gives points', () => {
    const r = record(EMPTY_PROGRESS, { type: 'adopt', species: 'cat', animals: 1 });
    expect(r.unlocked.map((a) => a.id)).toEqual(['firstFriend']);
    expect(r.progress.points).toBe(60);
    expect(record(r.progress, { type: 'adopt', species: 'cat', animals: 2 }).unlocked).toEqual([]);
  });
  it('buying needs points and only once', () => {
    let p = { ...EMPTY_PROGRESS, points: 100 };
    const b = buy(p, 'hat', 5);
    expect(b.ok).toBe(true);
    if (b.ok) p = b.progress;
    expect(p.points).toBe(40);
    expect(buy(p, 'hat', 5)).toEqual({ ok: false, reason: 'owned' });
    expect(buy(p, 'crown', 5)).toEqual({ ok: false, reason: 'points' });
    expect(buy(p, 'santa', 11).ok).toBe(true); // free in December
  });
  it('broken stored data falls back safely', () => {
    const p = parseProgress({
      points: -5,
      stats: { feeds: 'x', species: ['cat', 3] },
      owned: ['crown', 'rocket'],
    });
    expect(p.points).toBe(0);
    expect(p.stats.feeds).toBe(0);
    expect(p.stats.species).toEqual(['cat']);
    expect(p.owned).toEqual(['bow', 'flower', 'crown']);
  });
});
