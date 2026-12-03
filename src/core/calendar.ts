/**
 * A tiny iCalendar (.ics) reader for "a meeting starts soon" reminders. Only start times and
 * titles are read; nothing is stored or sent anywhere. Handles UTC/local/TZID start times,
 * skips all-day events, and expands simple DAILY/WEEKLY recurrences (INTERVAL, COUNT, UNTIL,
 * BYDAY, EXDATE).
 */
export interface CalEvent {
  /** Stable id of one occurrence (uid + start). */
  id: string;
  start: number;
  title: string;
}

interface Raw {
  uid: string;
  start: number;
  title: string;
  rrule: string | null;
  exdates: number[];
  cancelled: boolean;
  recurrenceId: number | null;
}

/** Unfolds continuation lines (RFC 5545: a line starting with a space continues the last). */
const unfold = (text: string): string[] => text.replace(/\r?\n[ \t]/g, '').split(/\r?\n/);

/** Parses DTSTART-like values. Floating and TZID times are read as local time (good enough). */
export function parseIcsDate(value: string, params = ''): number | null {
  if (/VALUE=DATE(?!-)/i.test(params) || /^\d{8}$/.test(value)) return null; // all-day
  const m = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(Z?)$/.exec(value.trim());
  if (!m) return null;
  const [, y, mo, d, h, mi, s, z] = m;
  const args = [+y!, +mo! - 1, +d!, +h!, +mi!, +s!] as const;
  return z ? Date.UTC(...args) : new Date(...args).getTime();
}

const unescape = (v: string): string =>
  v
    .replace(/\\n/gi, ' ')
    .replace(/\\([,;\\])/g, '$1')
    .trim();

export function parseIcs(text: string): Raw[] {
  const out: Raw[] = [];
  let cur: Raw | null = null;
  for (const line of unfold(text)) {
    if (line === 'BEGIN:VEVENT') {
      cur = {
        uid: '',
        start: NaN,
        title: '',
        rrule: null,
        exdates: [],
        cancelled: false,
        recurrenceId: null,
      };
      continue;
    }
    if (line === 'END:VEVENT') {
      if (cur && Number.isFinite(cur.start)) out.push(cur);
      cur = null;
      continue;
    }
    if (!cur) continue;
    const i = line.indexOf(':');
    if (i < 0) continue;
    const head = line.slice(0, i);
    const value = line.slice(i + 1);
    const [name, ...rest] = head.split(';');
    const params = rest.join(';');
    switch (name?.toUpperCase()) {
      case 'UID':
        cur.uid = value.trim();
        break;
      case 'SUMMARY':
        cur.title = unescape(value).slice(0, 80);
        break;
      case 'DTSTART': {
        const t = parseIcsDate(value, params);
        cur.start = t ?? NaN;
        break;
      }
      case 'RRULE':
        cur.rrule = value.trim();
        break;
      case 'EXDATE':
        for (const v of value.split(',')) {
          const t = parseIcsDate(v, params);
          if (t !== null) cur.exdates.push(t);
        }
        break;
      case 'STATUS':
        cur.cancelled = value.trim().toUpperCase() === 'CANCELLED';
        break;
      case 'RECURRENCE-ID':
        cur.recurrenceId = parseIcsDate(value, params);
        break;
    }
  }
  return out;
}

const DAYS = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];

/** Occurrences of one event that start within [from, to). */
function occurrences(e: Raw, from: number, to: number): number[] {
  if (!e.rrule) return e.start >= from && e.start < to ? [e.start] : [];
  const r = Object.fromEntries(
    e.rrule.split(';').map((kv) => {
      const [k, v] = kv.split('=');
      return [k!.toUpperCase(), v ?? ''];
    }),
  );
  const freq = r.FREQ;
  if (freq !== 'DAILY' && freq !== 'WEEKLY')
    return e.start >= from && e.start < to ? [e.start] : [];
  const interval = Math.max(1, Number(r.INTERVAL) || 1);
  const count = Number(r.COUNT) || Infinity;
  const until = r.UNTIL
    ? (parseIcsDate(r.UNTIL.length === 8 ? `${r.UNTIL}T235959` : r.UNTIL) ?? Infinity)
    : Infinity;
  const byDay = (r.BYDAY ?? '')
    .split(',')
    .map((d) => DAYS.indexOf(d.slice(-2)))
    .filter((d) => d >= 0);
  const out: number[] = [];
  const first = new Date(e.start);
  let n = 0;
  // Walk day by day (local dates keep the wall-clock time across DST changes).
  for (let day = 0; day < 3700; day++) {
    const d = new Date(first);
    d.setDate(first.getDate() + day);
    const t = d.getTime();
    if (t > until || t >= to) break;
    let hit: boolean;
    if (freq === 'DAILY') hit = day % interval === 0;
    else {
      const week = Math.floor((day + ((first.getDay() + 6) % 7)) / 7);
      const days = byDay.length ? byDay : [first.getDay()];
      hit = week % interval === 0 && days.includes(d.getDay());
    }
    if (!hit) continue;
    n++;
    if (n > count) break;
    if (t >= from && !e.exdates.some((x) => Math.abs(x - t) < 60_000)) out.push(t);
  }
  return out;
}

/** Events starting in [from, to), sorted. Moved or cancelled single occurrences are respected. */
export function upcoming(events: Raw[], from: number, to: number): CalEvent[] {
  const overrides = events.filter((e) => e.recurrenceId !== null);
  const out: CalEvent[] = [];
  for (const e of events) {
    if (e.recurrenceId !== null) {
      if (!e.cancelled && e.start >= from && e.start < to)
        out.push({ id: `${e.uid}@${e.start}`, start: e.start, title: e.title });
      continue;
    }
    if (e.cancelled) continue;
    for (const t of occurrences(e, from, to)) {
      if (overrides.some((o) => o.uid === e.uid && o.recurrenceId === t)) continue;
      out.push({ id: `${e.uid}@${t}`, start: t, title: e.title });
    }
  }
  return out.sort((a, b) => a.start - b.start);
}
