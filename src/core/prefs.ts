import { z } from 'zod';

/**
 * Every user preference that is not about one animal. Persisted in settings.json, mirrored in
 * AppState so all windows see the same values. Each field falls back to its default when the
 * file holds something unexpected, so a damaged file never loses the other settings.
 */
export const ACTIVITY = ['calm', 'normal', 'lively'] as const;
export const THEMES = ['dark', 'light', 'system'] as const;

export const FOCUS_OPTIONS = [15, 25, 45, 60, 90] as const;
export const PAUSE_OPTIONS = [5, 10, 15, 20] as const;
export const citySchema = z.object({
  name: z.string().min(1).max(80),
  lat: z.number().min(-90).max(90),
  lon: z.number().min(-180).max(180),
});
export type City = z.infer<typeof citySchema>;
const hour = z.number().int().min(0).max(23);

export const SHORTCUTS = {
  'toggle-pause': 'CommandOrControl+Alt+P',
  'toggle-control': 'CommandOrControl+Alt+D',
  'feed-all': 'CommandOrControl+Alt+F',
  'toggle-focus': 'CommandOrControl+Alt+O',
  photo: 'CommandOrControl+Alt+S',
} as const;
export type ShortcutAction = keyof typeof SHORTCUTS;
export const SHORTCUT_ACTIONS = Object.keys(SHORTCUTS) as ShortcutAction[];
/** Ctrl or Alt (plus others) and one key; '' switches a single shortcut off. */
const ACCEL =
  /^(?:(?=.*(?:CommandOrControl|Alt)\+)(?:(?:CommandOrControl|Alt|Shift)\+){1,3}(?:[A-Z0-9]|F(?:[1-9]|1[0-2])))?$/;
const accel = z.string().max(60).regex(ACCEL);

const fields = {
  language: z.enum(['tr', 'en', 'de', 'es']),
  theme: z.enum(THEMES),
  /** Start DeskPaws when Windows starts (hidden, in the tray). */
  startWithWindows: z.boolean(),
  /** How busy the animals are: calm ones sit and nap more. */
  activity: z.enum(ACTIVITY),
  /** Speech bubbles (hungry, tired…). */
  bubbles: z.boolean(),
  /** Animals play with / chase each other. */
  social: z.boolean(),
  /** Animals climb on desktop icons and window edges. */
  climb: z.boolean(),
  /** Needs drop over time. Off = relaxed mode, nobody gets hungry. */
  careDecay: z.boolean(),
  /** Global keyboard shortcuts (see SHORTCUTS). */
  shortcuts: z.boolean(),
  /** The user's own key combinations (missing = the default in SHORTCUTS). */
  keys: z.partialRecord(z.enum(SHORTCUT_ACTIONS), accel),
  /** Focus timer: minutes of work and of break. */
  focusMin: z.literal(FOCUS_OPTIONS),
  breakMin: z.literal(PAUSE_OPTIONS),
  /** The welcome tour was seen (false only after a real first start). */
  tourDone: z.boolean(),
  /** On battery: lower frame rate and calmer animals. */
  batterySaver: z.boolean(),
  /** Sleepy animals at night. */
  nightMode: z.boolean(),
  /** Night hours (local, whole hours); `nightTo` is the first hour of the day. */
  nightFrom: hour,
  nightTo: hour,
  /** Animals keep quiet while the CPU is very busy. */
  quietWhenBusy: z.boolean(),
  /** Small sound effects (pet, jump, eat, reminder). Off by default. */
  sounds: z.boolean(),
  /** Animals dance while music plays (only the speaker level is read). */
  music: z.boolean(),
  /** An animal looks up when a Windows notification arrives (content is never read). */
  notifications: z.boolean(),
  /** Cats, dogs and friends chase the mouse pointer when it moves near them. */
  chase: z.boolean(),
  /** Species tricks: dragon fire, penguin slides, ghost vanishing. */
  tricks: z.boolean(),
  /** Everyone says hello on the hour. */
  hourly: z.boolean(),
  /** Animals watch you type (only how often keys are pressed, never which). */
  typing: z.boolean(),
  /** "Take a break" after N minutes of uninterrupted work (0 = off). */
  breakEvery: z.union([z.literal(0), z.literal(45), z.literal(60), z.literal(90)]),
  /** Your birthday "YYYY-MM-DD" or "MM-DD" (empty = not set): a party on that day. */
  birthday: z.union([z.literal(''), z.string().regex(/^(\d{4}-)?\d{2}-\d{2}$/)]),
  /** Stars in the evening, fireflies on summer nights, a rainbow after rain. */
  sky: z.boolean(),
  /** Animals hide while a game, video or presentation fills the screen. */
  hideFullscreen: z.boolean(),
  /** Animals may walk over to your other monitors. */
  roam: z.boolean(),
  /** Water reminder every N minutes (0 = off). */
  water: z.union([z.literal(0), z.literal(30), z.literal(60), z.literal(90)]),
  /** Private iCal (.ics) link of the user's calendar ('' = off). Only read on this PC. */
  calendarUrl: z.union([
    z.literal(''),
    z
      .string()
      .trim()
      .max(2000)
      .regex(/^(https|webcal):\/\/\S+$/i),
  ]),
  /** Minutes before a meeting the animals give a heads-up. */
  calendarLead: z.union([z.literal(5), z.literal(10), z.literal(15)]),
  /** Show the meeting title in the reminder (off: just "a meeting starts soon"). */
  calendarTitles: z.boolean(),
  /** City for the real weather (only its rounded position is sent to Open-Meteo). */
  city: citySchema.nullable(),
  /** Ambient weather on the desktop. 'season' follows the calendar. */
  weather: z.enum(['off', 'season', 'real', 'snow', 'rain', 'leaves', 'petals']),
};
export const WEATHER_OPTIONS = [
  'off',
  'season',
  'real',
  'snow',
  'rain',
  'leaves',
  'petals',
] as const;
export const WATER_OPTIONS = [0, 30, 60, 90] as const;
export const BREAK_OPTIONS = [0, 45, 60, 90] as const;
export const CALENDAR_LEADS = [5, 10, 15] as const;

const DEFAULTS = {
  language: 'tr',
  theme: 'dark',
  startWithWindows: true,
  activity: 'normal',
  bubbles: true,
  social: true,
  climb: true,
  careDecay: true,
  shortcuts: true,
  keys: {},
  focusMin: 25,
  breakMin: 5,
  tourDone: true,
  batterySaver: true,
  nightMode: true,
  nightFrom: 23,
  nightTo: 7,
  quietWhenBusy: true,
  sounds: false,
  music: true,
  notifications: true,
  chase: true,
  tricks: true,
  hourly: true,
  typing: true,
  breakEvery: 60,
  birthday: '',
  sky: true,
  hideFullscreen: true,
  roam: true,
  water: 60,
  calendarUrl: '',
  calendarLead: 10,
  calendarTitles: true,
  city: null,
  weather: 'season',
} as const;

/** Partial update sent from the settings tab. */
export const prefsPatchSchema = z.object(fields).partial();
export type Prefs = { -readonly [K in keyof typeof fields]: z.infer<(typeof fields)[K]> };
export const DEFAULT_PREFS: Prefs = { ...DEFAULTS };

/** Reads stored prefs; any missing or broken field falls back to its default. */
export function parsePrefs(raw: unknown): Prefs {
  const src = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const out = { ...DEFAULTS } as Record<string, unknown>;
  for (const [k, schema] of Object.entries(fields)) {
    const r = schema.safeParse(src[k]);
    if (r.success) out[k] = r.data;
  }
  return out as Prefs;
}

/** The key combination of an action: the user's own one, or the default ('' = off). */
export const shortcutKeys = (p: Pick<Prefs, 'keys'>, action: ShortcutAction): string =>
  p.keys[action] ?? SHORTCUTS[action];

/** Turns a key press into an accelerator, or null when it cannot be a global shortcut. */
export function accelFrom(e: {
  ctrlKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
  code: string;
}): string | null {
  const key = /^Key([A-Z])$/.exec(e.code)?.[1] ?? /^Digit(\d)$/.exec(e.code)?.[1] ?? e.code;
  const out = [e.ctrlKey && 'CommandOrControl', e.altKey && 'Alt', e.shiftKey && 'Shift', key]
    .filter(Boolean)
    .join('+');
  return ACCEL.test(out) ? out : null;
}

/** Idle-behaviour multipliers per activity level (applied to the pack's own weights). */
export function activityWeights(
  base: Partial<Record<string, number>>,
  level: Prefs['activity'],
): Partial<Record<string, number>> {
  if (level === 'normal') return base;
  const busy = new Set(['walk', 'run', 'jump', 'pounce']);
  const k = level === 'calm' ? { busy: 0.4, rest: 2 } : { busy: 2, rest: 0.5 };
  return Object.fromEntries(
    Object.entries(base).map(([m, w]) => [m, (w ?? 0) * (busy.has(m) ? k.busy : k.rest)]),
  );
}
