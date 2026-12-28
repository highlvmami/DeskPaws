import { z } from 'zod';

/**
 * Reminders ("15:00 meeting") and a short to-do list an animal holds up on a little sign.
 * Stored only in settings.json on this computer.
 */
export const REPEATS = ['once', 'daily', 'weekdays', 'weekly'] as const;
export type Repeat = (typeof REPEATS)[number];

export const reminderSchema = z.object({
  id: z.string().regex(/^[a-z0-9]{4,24}$/),
  /** When to remind (ms timestamp). */
  at: z.number().int().positive(),
  text: z.string().trim().min(1).max(80),
  /** Missing = once. */
  repeat: z.enum(REPEATS).optional(),
});
export type Reminder = z.infer<typeof reminderSchema>;

export const todoSchema = z.object({
  id: z.string().regex(/^[a-z0-9]{4,24}$/),
  text: z.string().trim().min(1).max(40),
  done: z.boolean(),
});
export type Todo = z.infer<typeof todoSchema>;

export const MAX_REMINDERS = 20;
export const MAX_TODOS = 8;

export const notesSchema = z.object({
  reminders: z.array(reminderSchema).max(MAX_REMINDERS),
  todos: z.array(todoSchema).max(MAX_TODOS),
  /** Which animal holds the to-do sign (null = nobody). */
  signHolder: z
    .string()
    .regex(/^[a-z0-9]{4,24}$/)
    .nullable(),
});
export type Notes = z.infer<typeof notesSchema>;
export const EMPTY_NOTES: Notes = { reminders: [], todos: [], signHolder: null };

export function parseNotes(raw: unknown): Notes {
  const r = notesSchema.safeParse(raw);
  return r.success ? r.data : EMPTY_NOTES;
}

/** Lines shown on the sign: open to-dos first, at most `max`. */
export function signLines(todos: readonly Todo[], max = 3): string[] {
  const open = todos.filter((t) => !t.done).map((t) => `• ${t.text}`);
  if (open.length > max) return [...open.slice(0, max - 1), `+${open.length - max + 1}`];
  return open;
}

/** The next time a repeating reminder rings after `now`, at the same local clock time. */
export function nextRepeat(at: number, repeat: Repeat, now: number): number | null {
  if (repeat === 'once') return null;
  const d = new Date(at);
  // The app may have been closed for months: jump close to now first.
  const step = repeat === 'weekly' ? 7 : 1;
  const behind = Math.floor((now - at) / (step * 86_400_000)) - 1;
  if (behind > 0) d.setDate(d.getDate() + behind * step);
  while (d.getTime() <= now || (repeat === 'weekdays' && (d.getDay() === 0 || d.getDay() === 6)))
    d.setDate(d.getDate() + step);
  return d.getTime();
}

/** Reminders that are due now, and the rest (repeating ones move on to their next time). */
export function dueReminders(
  list: readonly Reminder[],
  now: number,
): { due: Reminder[]; rest: Reminder[] } {
  const rest = list.flatMap((r) => {
    if (r.at > now) return [r];
    const at = nextRepeat(r.at, r.repeat ?? 'once', now);
    return at === null ? [] : [{ ...r, at }];
  });
  return { due: list.filter((r) => r.at <= now), rest: rest.sort((a, b) => a.at - b.at) };
}

/** Wraps a reminder into at most 3 short lines for the sign. */
export function wrapLines(text: string, width = 22, max = 3): string[] {
  const out: string[] = [];
  let line = '';
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const next = line ? `${line} ${word}` : word;
    if (next.length <= width) line = next;
    else {
      if (line) out.push(line);
      line = word.length > width ? `${word.slice(0, width - 1)}…` : word;
    }
  }
  if (line) out.push(line);
  if (out.length > max) {
    const cut = out.slice(0, max);
    cut[max - 1] = `${cut[max - 1]!.slice(0, width - 1)}…`;
    return cut;
  }
  return out;
}
