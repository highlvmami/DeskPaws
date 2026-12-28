/**
 * Supabase project used for accounts, cloud backup and the pack gallery. The publishable key
 * is meant to be public: every table is protected by row level security on the server.
 */
export const SUPABASE_URL = 'https://zdswhjjemzjmhmthrlxs.supabase.co';
export const SUPABASE_KEY = 'sb_publishable_aeiQzUhsyadoHmCDEJfPCg_MR0IEpDN';

export const CLOUD_ERRORS = [
  'invalid',
  'exists',
  'weak',
  'email',
  'network',
  'none',
  'other',
] as const;
export type CloudError = (typeof CLOUD_ERRORS)[number];

export interface AccountStatus {
  email: string | null;
  /** Last successful backup (ms), if any. */
  backupAt: number | null;
  /** The cloud backup is not from this PC: automatic backups wait for a choice. */
  conflict: boolean;
}

/** Maps a Supabase auth/database error to a small, translatable reason. */
export function cloudError(e: unknown): CloudError {
  const o = (e ?? {}) as { code?: unknown; message?: unknown; status?: unknown; name?: unknown };
  const code = typeof o.code === 'string' ? o.code : '';
  const msg = typeof o.message === 'string' ? o.message.toLowerCase() : '';
  if (code === 'invalid_credentials' || msg.includes('invalid login')) return 'invalid';
  if (code === 'user_already_exists' || code === '23505' || msg.includes('already registered'))
    return 'exists';
  if (code === 'weak_password' || msg.includes('password should')) return 'weak';
  if (code === 'email_address_invalid' || code === 'validation_failed' || msg.includes('email'))
    return 'email';
  if (
    o.name === 'AuthRetryableFetchError' ||
    msg.includes('fetch failed') ||
    msg.includes('network')
  )
    return 'network';
  return 'other';
}

/** A pack shared in the online gallery. */
export interface GalleryItem {
  id: string;
  packId: string;
  name: { tr: string; en: string };
  author: string;
  downloads: number;
  likes: number;
  liked: boolean;
  mine: boolean;
  installed: boolean;
  /** { manifest, sprites } as shared (validated again before installing). */
  data: unknown;
}

export const REPORT_REASONS = ['offensive', 'stolen', 'broken'] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];

/** A safe search pattern: only letters, digits, spaces and dashes reach the filter. */
export const searchTerm = (s: string): string =>
  s
    .replace(/[^\p{L}\p{N} -]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();

export const GALLERY_SORTS = ['popular', 'new'] as const;
export type GallerySort = (typeof GALLERY_SORTS)[number];
