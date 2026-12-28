/**
 * Rules of the cloud backup: which settings stay on this PC, and when the automatic backup may
 * replace what is already in the cloud.
 */

/** Never uploaded: the private calendar link, the birthday and the city. */
export const LOCAL_ONLY_PREFS = ['calendarUrl', 'birthday', 'city'] as const;

type WithPrefs = { prefs: Record<string, unknown> };

export function forCloud<T extends { prefs: object }>(settings: T): T {
  const prefs: Record<string, unknown> = { ...settings.prefs };
  for (const k of LOCAL_ONLY_PREFS) delete prefs[k];
  return { ...settings, prefs } as T;
}

/** A restored backup keeps this PC's own values for everything that is never uploaded. */
export function keepLocal<T extends { prefs: object }>(restored: T, local: T): T {
  const prefs: Record<string, unknown> = { ...restored.prefs };
  for (const k of LOCAL_ONLY_PREFS) prefs[k] = (local as unknown as WithPrefs).prefs[k];
  return { ...restored, prefs } as T;
}

export interface BackupMeta {
  /** When this PC last backed up or restored (ms, this PC's clock). */
  backupAt: number | null;
  /** `updated_at` of the cloud backup this PC last wrote or restored. */
  cloudAt: string | null;
}

/**
 * The automatic backup only overwrites a backup this PC knows. Anything else (a fresh sign-in
 * on a new PC, or another PC that backed up in between) waits for the user's choice.
 */
export function mayAutoBackup(cloudAt: string | null, meta: BackupMeta): boolean {
  if (cloudAt === null) return true;
  const t = Date.parse(cloudAt);
  if (meta.cloudAt !== null) return Date.parse(meta.cloudAt) === t;
  // Written by a version that only knew its own clock: allow a minute of difference.
  return meta.backupAt !== null && Math.abs(meta.backupAt - t) < 60_000;
}
