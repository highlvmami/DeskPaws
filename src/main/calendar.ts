import { net } from 'electron';
import { parseIcs, upcoming, type CalEvent } from '@core/calendar';
import { createLogger } from './logger';
import { appState } from './state';
import { broadcastToOverlays } from './windows/overlays';
import { t } from './i18n';

/**
 * Meeting heads-up: reads the user's private iCal link every 15 minutes (on this PC only;
 * nothing is stored or sent elsewhere) and, a few minutes before a meeting, the animals ring a
 * bell with the meeting's title (or just "a meeting starts soon").
 */
const log = createLogger('calendar');
const MAX_BYTES = 5 * 1024 * 1024;
let events: ReturnType<typeof parseIcs> = [];
let loadedUrl = '';
let loadedAt = 0;
const told = new Set<string>();
let notice: (text: string) => void = () => undefined;

async function load(url: string): Promise<void> {
  try {
    const res = await net.fetch(url.replace(/^webcal:/i, 'https:'), {
      headers: { Accept: 'text/calendar' },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const text = await res.text();
    if (text.length > MAX_BYTES) throw new Error('calendar too large');
    if (!text.includes('BEGIN:VCALENDAR')) throw new Error('not an iCal file');
    events = parseIcs(text);
    loadedUrl = url;
    loadedAt = Date.now();
    log.info(`Calendar read: ${events.length} events`);
  } catch (e) {
    // The link is private: never log it.
    log.warn('Could not read the calendar', e instanceof Error ? e.message : String(e));
    loadedAt = Date.now();
    loadedUrl = url;
  }
}

function check(): void {
  const { calendarUrl: url, calendarLead: lead, calendarTitles: titles } = appState.get().prefs;
  if (!url) {
    events = [];
    loadedUrl = '';
    return;
  }
  if (url !== loadedUrl || Date.now() - loadedAt > 15 * 60_000) {
    void load(url).then(check);
    return;
  }
  const now = Date.now();
  const soon: CalEvent[] = upcoming(events, now, now + lead * 60_000 + 30_000);
  for (const e of soon) {
    if (told.has(e.id)) continue;
    told.add(e.id);
    const mins = Math.max(1, Math.round((e.start - now) / 60_000));
    const text =
      titles && e.title
        ? t('calendar.soonTitle', { title: e.title, n: mins })
        : t('calendar.soon', { n: mins });
    broadcastToOverlays('world:reminder', { text });
    notice(text);
  }
}

export function startCalendar(opts: { notice: (text: string) => void }): void {
  notice = opts.notice;
  setInterval(check, 30_000).unref();
  setTimeout(check, 5_000).unref();
}

/** Re-reads the calendar right away (after the link changes in Settings). */
export async function testCalendar(): Promise<{ ok: boolean; count: number }> {
  const url = appState.get().prefs.calendarUrl;
  if (!url) return { ok: false, count: 0 };
  events = [];
  await load(url);
  const now = Date.now();
  const ok = events.length > 0 || loadedUrl === url;
  return { ok: ok && events.length > 0, count: upcoming(events, now, now + 7 * 86_400_000).length };
}
