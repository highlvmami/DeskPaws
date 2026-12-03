import { describe, expect, it } from 'vitest';
import { parseIcs, upcoming } from '@core/calendar';

const ics = (body: string): string =>
  `BEGIN:VCALENDAR\r\nVERSION:2.0\r\n${body.trim().replace(/\n/g, '\r\n')}\r\nEND:VCALENDAR\r\n`;

describe('calendar', () => {
  it('reads single events, skips all-day and cancelled ones', () => {
    const ev = parseIcs(
      ics(`
BEGIN:VEVENT
UID:a
DTSTART:20270105T090000Z
SUMMARY:Daily stand
 up
END:VEVENT
BEGIN:VEVENT
UID:b
DTSTART;VALUE=DATE:20270105
SUMMARY:Holiday
END:VEVENT
BEGIN:VEVENT
UID:c
DTSTART:20270105T100000Z
STATUS:CANCELLED
SUMMARY:Gone
END:VEVENT`),
    );
    const list = upcoming(ev, Date.UTC(2027, 0, 5), Date.UTC(2027, 0, 6));
    expect(list.map((e) => e.title)).toEqual(['Daily standup']);
    expect(list[0]!.start).toBe(Date.UTC(2027, 0, 5, 9));
  });

  it('expands weekly recurrences with BYDAY, COUNT and EXDATE', () => {
    const ev = parseIcs(
      ics(`
BEGIN:VEVENT
UID:w
DTSTART:20270104T100000
RRULE:FREQ=WEEKLY;BYDAY=MO,WE;COUNT=5
EXDATE:20270106T100000
SUMMARY:Sync
END:VEVENT`),
    );
    const from = new Date(2027, 0, 1).getTime();
    const to = new Date(2027, 1, 1).getTime();
    const days = upcoming(ev, from, to).map((e) => new Date(e.start).getDate());
    // Mon 4, (Wed 6 excluded), Mon 11, Wed 13, Mon 18 -> COUNT=5 includes the excluded one.
    expect(days).toEqual([4, 11, 13, 18]);
  });

  it('respects a moved single occurrence', () => {
    const ev = parseIcs(
      ics(`
BEGIN:VEVENT
UID:d
DTSTART:20270104T080000Z
RRULE:FREQ=DAILY;COUNT=3
SUMMARY:Coffee
END:VEVENT
BEGIN:VEVENT
UID:d
RECURRENCE-ID:20270105T080000Z
DTSTART:20270105T090000Z
SUMMARY:Coffee (late)
END:VEVENT`),
    );
    const list = upcoming(ev, Date.UTC(2027, 0, 4), Date.UTC(2027, 0, 7));
    expect(list.map((e) => [new Date(e.start).getUTCHours(), e.title])).toEqual([
      [8, 'Coffee'],
      [9, 'Coffee (late)'],
      [8, 'Coffee'],
    ]);
  });
});
