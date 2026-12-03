import { describe, expect, it } from 'vitest';
import { buy, EMPTY_PROGRESS, parseProgress, record } from '@core/progress';

describe('progress', () => {
  it('adopting the first animal unlocks an achievement and gives points', () => {
    const r = record(EMPTY_PROGRESS, { type: 'adopt', species: 'cat', animals: 1 });
    expect(r.unlocked.map((a) => a.id)).toEqual(['firstFriend']);
    expect(r.progress.points).toBe(60);
    expect(record(r.progress, { type: 'adopt', species: 'cat', animals: 1 }).unlocked).toEqual([]);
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

describe('daily quests and gift', () => {
  it('pays each quest once and a bonus when all three are done', async () => {
    const { makeDaily, countQuest } = await import('@core/daily');
    const day = makeDaily('2027-01-05');
    expect(day.quests).toHaveLength(3);
    expect(new Set(day.quests.map((q) => q.kind)).size).toBe(3);
    let d = day;
    let total = 0;
    for (const q of day.quests)
      for (let i = 0; i < q.target; i++) {
        const r = countQuest(d, q.kind, '2027-01-05');
        d = r.daily;
        total += r.points;
      }
    expect(d.quests.every((q) => q.done)).toBe(true);
    expect(total).toBe(day.quests.reduce((s, q) => s + q.reward, 0) + 50);
    expect(countQuest(d, day.quests[0]!.kind, '2027-01-05').points).toBe(0);
    expect(countQuest(d, 'feed', '2027-01-06').daily.date).toBe('2027-01-06');
  });
  it('grows the gift with the streak and resets after a missed day', async () => {
    const { openGift } = await import('@core/daily');
    const a = openGift({ last: '', streak: 0 }, '2027-01-01', '2026-12-31')!;
    expect(a).toEqual({ gift: { last: '2027-01-01', streak: 1 }, points: 10 });
    expect(openGift(a.gift, '2027-01-01', '2026-12-31')).toBeNull();
    const b = openGift(a.gift, '2027-01-02', '2027-01-01')!;
    expect(b.points).toBe(15);
    expect(openGift(b.gift, '2027-01-05', '2027-01-04')!.gift.streak).toBe(1);
    expect(openGift({ last: '2027-01-06', streak: 6 }, '2027-01-07', '2027-01-06')!.points).toBe(
      140,
    );
  });
});
