import { describe, expect, it } from 'vitest';
import { specialDay, typingLevel, workMinutes } from '@core/fun';
import { dueReminders, parseNotes, signLines, wrapLines } from '@core/notes';

describe('special days', () => {
  it('knows fixed days, feasts and the birthday', () => {
    expect(specialDay(new Date(2027, 0, 1))).toBe('newYear');
    expect(specialDay(new Date(2027, 3, 23))).toBe('children');
    expect(specialDay(new Date(2027, 2, 10))).toBe('ramadan');
    expect(specialDay(new Date(2027, 4, 19))).toBe('sacrifice');
    expect(specialDay(new Date(2027, 4, 20))).toBe(null);
    expect(specialDay(new Date(2027, 6, 7), '07-07')).toBe('birthday');
    expect(specialDay(new Date(2027, 2, 22), '2004-03-22')).toBe('birthday');
  });
});

describe('typing and work', () => {
  it('turns key counts into a level', () => {
    expect(typingLevel([], 10_000)).toBe(0);
    expect(typingLevel([8000, 8500, 9000, 9200, 9500], 10_000)).toBe(1);
    expect(
      typingLevel(
        Array.from({ length: 20 }, (_, i) => 7100 + i * 140),
        10_000,
      ),
    ).toBe(2);
  });
  it('reminds once after the set minutes and resets after a rest', () => {
    let m = 0;
    let reminded = 0;
    for (let i = 0; i < 60; i++) {
      const r = workMinutes(m, 10, 60);
      m = r.minutes;
      if (r.remind) reminded++;
    }
    expect(reminded).toBe(1);
    expect(workMinutes(30, 400, 60)).toEqual({ minutes: 0, remind: false });
  });
});

describe('notes', () => {
  it('shows open to-dos on the sign and finds due reminders', () => {
    const todos = ['a', 'b', 'c', 'd'].map((t, i) => ({ id: `id00${i}`, text: t, done: i === 0 }));
    expect(signLines(todos)).toEqual(['• b', '• c', '• d']);
    expect(signLines([...todos, { id: 'id0099', text: 'e', done: false }])).toEqual([
      '• b',
      '• c',
      '+2',
    ]);
    const r = dueReminders(
      [
        { id: 'aaaa', at: 5, text: 'x' },
        { id: 'bbbb', at: 50, text: 'y' },
      ],
      10,
    );
    expect(r.due.map((x) => x.id)).toEqual(['aaaa']);
    expect(parseNotes({ reminders: 'broken' }).reminders).toEqual([]);
  });
  it('wraps a reminder into short lines', () => {
    expect(wrapLines('Saat üçte toplantı var, sunumu unutma')).toEqual([
      'Saat üçte toplantı',
      'var, sunumu unutma',
    ]);
  });
});
