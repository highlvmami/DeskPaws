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
import type { Database, Json } from './database.types';
import { createLogger } from './logger';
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

function readMeta(): { backupAt: number | null } {
  try {
    const o = JSON.parse(readFileSync(metaFile(), 'utf8')) as { backupAt?: unknown };
    return { backupAt: typeof o.backupAt === 'number' ? o.backupAt : null };
  } catch {
    return { backupAt: null };
  }
}
const writeMeta = (m: { backupAt: number | null }): void => {
  try {
    writeFileSync(metaFile(), JSON.stringify(m));
  } catch {
    /* not important */
  }
};

export async function accountStatus(): Promise<AccountStatus> {
  const { data } = await cloud().auth.getSession();
  return { email: data.session?.user.email ?? null, backupAt: readMeta().backupAt };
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
    const { error } = await cloud().auth.signInWithPassword({ email, password });
    if (error) return fail(error, 'Sign in');
    log.success('Signed in');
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
  writeMeta({ backupAt: null });
  log.info('Signed out');
}

let lastSent = '';
export async function backupNow(force = true): Promise<Result> {
  try {
    const { data: s } = await cloud().auth.getSession();
    const user = s.session?.user;
    if (!user) return { ok: false, error: 'invalid' };
    const data = readSettings();
    const json = JSON.stringify(data);
    if (!force && json === lastSent) return { ok: true };
    const { error } = await cloud()
      .from('backups')
      .upsert({
        user_id: user.id,
        data: data as unknown as NonNullable<Json>,
        app_version: app.getVersion(),
        updated_at: new Date().toISOString(),
      });
    if (error) return fail(error, 'Backup');
    lastSent = json;
    writeMeta({ backupAt: Date.now() });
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
      .select('data')
      .eq('user_id', user.id)
      .maybeSingle();
    if (error) return fail(error, 'Restore');
    if (!data) return { ok: false, error: 'none' };
    const parsed = settingsSchema.safeParse((data as { data: unknown }).data);
    if (!parsed.success) return { ok: false, error: 'other' };
    writeSettings({ ...parsed.data, careAt: Date.now() });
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
