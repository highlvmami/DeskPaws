import { app, safeStorage } from 'electron';
import { readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createClient, type SupportedStorage } from '@supabase/supabase-js';
import {
  cloudError,
  SUPABASE_KEY,
  SUPABASE_URL,
  type AccountStatus,
  type CloudError,
} from '@core/cloud';
import { forCloud, keepLocal, mayAutoBackup, type BackupMeta } from '@core/backup';
import type { Database, Json } from './database.types';
import { createLogger } from './logger';
import { writeJsonSafe } from './safeFile';
import { readSettings, settingsSchema, writeSettings } from './settings';

/**
 * Account (email + password) and cloud backup of settings.json (animals, progress, notes,
 * preferences). Only this data is ever sent; nothing about the desktop, files or apps.
 * The session is kept in userData, encrypted with the OS key store when available.
 */
const log = createLogger('cloud');
const sessionFile = (): string => join(app.getPath('userData'), 'account.bin');
const metaFile = (): string => join(app.getPath('userData'), 'account.json');

function loadStore(): Record<string, string> {
  try {
    const raw = readFileSync(sessionFile());
    const text = safeStorage.isEncryptionAvailable()
      ? safeStorage.decryptString(raw)
      : raw.toString('utf8');
    const o = JSON.parse(text) as unknown;
    return o && typeof o === 'object' ? (o as Record<string, string>) : {};
  } catch {
    return {};
  }
}
let store: Record<string, string> | null = null;
function persist(): void {
  try {
    const text = JSON.stringify(store ?? {});
    writeFileSync(
      sessionFile(),
      safeStorage.isEncryptionAvailable() ? safeStorage.encryptString(text) : text,
    );
  } catch (e) {
    log.warn('Could not save the session', String(e));
  }
}
const storage: SupportedStorage = {
  getItem: (k) => (store ??= loadStore())[k] ?? null,
  setItem: (k, v) => {
    (store ??= loadStore())[k] = v;
    persist();
  },
  removeItem: (k) => {
    delete (store ??= loadStore())[k];
    persist();
  },
};

let client: ReturnType<typeof createClient<Database>> | null = null;
export function cloud(): ReturnType<typeof createClient<Database>> {
  client ??= createClient<Database>(SUPABASE_URL, SUPABASE_KEY, {
    auth: { storage, persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
  });
  return client;
}

function readMeta(): BackupMeta {
  try {
    const o = JSON.parse(readFileSync(metaFile(), 'utf8')) as {
      backupAt?: unknown;
      cloudAt?: unknown;
    };
    return {
      backupAt: typeof o.backupAt === 'number' ? o.backupAt : null,
      cloudAt: typeof o.cloudAt === 'string' ? o.cloudAt : null,
    };
  } catch {
    return { backupAt: null, cloudAt: null };
  }
}
const writeMeta = (m: BackupMeta): void => {
  try {
    writeFileSync(metaFile(), JSON.stringify(m));
  } catch {
    /* not important */
  }
};

/** The cloud holds a backup this PC did not write: automatic backups wait for a choice. */
let conflict = false;

async function cloudBackupAt(userId: string): Promise<string | null> {
  const { data, error } = await cloud()
    .from('backups')
    .select('updated_at')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw error;
  return data?.updated_at ?? null;
}

export async function accountStatus(): Promise<AccountStatus> {
  const { data } = await cloud().auth.getSession();
  return {
    email: data.session?.user.email ?? null,
    backupAt: readMeta().backupAt,
    conflict: !!data.session && conflict,
  };
}

type Result = { ok: true } | { ok: false; error: CloudError };
const fail = (e: unknown, what: string): Result => {
  const error = cloudError(e);
  log.warn(`${what} failed: ${error}`);
  return { ok: false, error };
};

export async function signUp(email: string, password: string): Promise<Result> {
  try {
    const { data, error } = await cloud().auth.signUp({ email, password });
    if (error) return fail(error, 'Sign up');
    // With "Confirm email" off a session comes back right away.
    if (!data.session) {
      const r = await cloud().auth.signInWithPassword({ email, password });
      if (r.error) return fail(r.error, 'Sign in');
    }
    log.success('Account created');
    await backupNow();
    return { ok: true };
  } catch (e) {
    return fail(e, 'Sign up');
  }
}

export async function signIn(email: string, password: string): Promise<Result> {
  try {
    const { data, error } = await cloud().auth.signInWithPassword({ email, password });
    if (error) return fail(error, 'Sign in');
    log.success('Signed in');
    // An older backup must not be replaced by this PC's data without asking.
    try {
      conflict = !mayAutoBackup(await cloudBackupAt(data.user.id), readMeta());
    } catch {
      /* checked again before every automatic backup */
    }
    return { ok: true };
  } catch (e) {
    return fail(e, 'Sign in');
  }
}

export async function signOut(): Promise<void> {
  try {
    await cloud().auth.signOut({ scope: 'local' });
  } catch {
    /* the local session is cleared anyway */
  }
  store = {};
  try {
    unlinkSync(sessionFile());
  } catch {
    /* already gone */
  }
  writeMeta({ backupAt: null, cloudAt: null });
  conflict = false;
  lastSent = '';
  log.info('Signed out');
}

/** Deletes the account with everything stored online; this PC's data stays. */
export async function deleteAccount(): Promise<Result> {
  try {
    const { data: s } = await cloud().auth.getSession();
    if (!s.session) return { ok: false, error: 'invalid' };
    const { error } = await cloud().rpc('delete_my_account');
    if (error) return fail(error, 'Delete account');
    await signOut();
    log.success('Account and online data deleted');
    return { ok: true };
  } catch (e) {
    return fail(e, 'Delete account');
  }
}

let lastSent = '';
export async function backupNow(force = true): Promise<Result> {
  try {
    const { data: s } = await cloud().auth.getSession();
    const user = s.session?.user;
    if (!user) return { ok: false, error: 'invalid' };
    const data = forCloud(readSettings());
    const json = JSON.stringify(data);
    if (!force && json === lastSent) return { ok: true };
    if (!force) {
      conflict = !mayAutoBackup(await cloudBackupAt(user.id), readMeta());
      if (conflict) {
        log.info('The cloud has a backup from another PC: automatic backup is waiting');
        return { ok: true };
      }
    }
    const { data: row, error } = await cloud()
      .from('backups')
      .upsert({
        user_id: user.id,
        data: data as unknown as NonNullable<Json>,
        app_version: app.getVersion(),
        updated_at: new Date().toISOString(),
      })
      .select('updated_at')
      .single();
    if (error) return fail(error, 'Backup');
    lastSent = json;
    conflict = false;
    writeMeta({ backupAt: Date.now(), cloudAt: row.updated_at });
    log.success('Cloud backup saved');
    return { ok: true };
  } catch (e) {
    return fail(e, 'Backup');
  }
}

/** Replaces local data with the cloud backup, then restarts the app. */
export async function restoreNow(): Promise<Result> {
  try {
    const { data: s } = await cloud().auth.getSession();
    const user = s.session?.user;
    if (!user) return { ok: false, error: 'invalid' };
    const { data, error } = await cloud()
      .from('backups')
      .select('data, updated_at')
      .eq('user_id', user.id)
      .maybeSingle();
    if (error) return fail(error, 'Restore');
    if (!data) return { ok: false, error: 'none' };
    const parsed = settingsSchema.safeParse(data.data);
    if (!parsed.success) return { ok: false, error: 'other' };
    // Keep what was on this PC, in case the restore was a mistake.
    const local = readSettings();
    writeJsonSafe(join(app.getPath('userData'), 'settings.before-restore.json'), local);
    writeSettings({ ...keepLocal(parsed.data, local), careAt: Date.now() });
    conflict = false;
    writeMeta({ backupAt: Date.now(), cloudAt: data.updated_at });
    log.success('Restored from the cloud; restarting');
    setTimeout(() => {
      app.relaunch();
      app.exit(0);
    }, 400);
    return { ok: true };
  } catch (e) {
    return fail(e, 'Restore');
  }
}

/** Backs up every 20 minutes while signed in (only when something changed). */
export function startAutoBackup(): void {
  setInterval(() => void backupNow(false), 20 * 60_000).unref();
  setTimeout(() => void backupNow(false), 60_000).unref();
}
