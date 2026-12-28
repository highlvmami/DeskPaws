import {
  cloudError,
  searchTerm,
  type ReportReason,
  type CloudError,
  type GalleryItem,
  type GallerySort,
} from '@core/cloud';
import { parsePack } from '@core/pack';
import { cloud } from './cloud';
import type { Database, Json } from './database.types';
import { createLogger } from './logger';
import { installPackData, loadPacks } from './packs';

/**
 * Online pack gallery: anyone can browse and download; signed-in users can share their own
 * added packs and remove them again. Packs are validated before they are installed.
 */
const log = createLogger('gallery');
type Result = { ok: true } | { ok: false; error: CloudError };
const fail = (e: unknown, what: string): Result => {
  const error = cloudError(e);
  log.warn(`${what} failed: ${error}`);
  return { ok: false, error };
};

export async function listGallery(
  sort: GallerySort = 'popular',
  search = '',
): Promise<{ items: GalleryItem[]; error?: CloudError }> {
  try {
    const [{ data: s }, packs] = await Promise.all([cloud().auth.getSession(), loadPacks()]);
    const me = s.session?.user.id;
    const term = searchTerm(search);
    const query = (withLikes: boolean) => {
      let q = cloud()
        .from('gallery_packs')
        .select(
          withLikes
            ? 'id, pack_id, name_tr, name_en, author, downloads, likes, owner, data'
            : 'id, pack_id, name_tr, name_en, author, downloads, owner, data',
        );
      if (term) q = q.or(`name_tr.ilike.%${term}%,name_en.ilike.%${term}%,author.ilike.%${term}%`);
      if (sort === 'new') return q.order('created_at', { ascending: false }).limit(40);
      return (withLikes ? q.order('likes', { ascending: false }) : q)
        .order('downloads', { ascending: false })
        .limit(40);
    };
    let res = await query(true);
    // A server without likes yet (older schema) still lists packs.
    if (res.error?.code === '42703') res = await query(false);
    const { data, error } = res as unknown as {
      data: (Database['public']['Tables']['gallery_packs']['Row'] & { likes?: number })[] | null;
      error: { code?: string; message?: string } | null;
    };
    if (error) return { items: [], error: cloudError(error) };
    let liked = new Set<string>();
    if (me) {
      const l = await cloud().from('gallery_likes').select('pack').eq('user_id', me);
      liked = new Set((l.data ?? []).map((r) => r.pack));
    }
    const items = (data ?? []).flatMap((r): GalleryItem[] => {
      try {
        const o = r.data as { manifest?: unknown; sprites?: unknown };
        parsePack(o.manifest, o.sprites);
      } catch {
        return [];
      }
      return [
        {
          id: r.id,
          packId: r.pack_id,
          name: { tr: r.name_tr, en: r.name_en },
          author: r.author,
          downloads: r.downloads,
          likes: r.likes ?? 0,
          liked: liked.has(r.id),
          mine: !!me && r.owner === me,
          installed: packs.some((p) => p.manifest.id === r.pack_id),
          data: r.data,
        },
      ];
    });
    return { items };
  } catch (e) {
    return { items: [], error: cloudError(e) };
  }
}

export async function installFromGallery(id: string): Promise<Result> {
  try {
    const { data, error } = await cloud()
      .from('gallery_packs')
      .select('data')
      .eq('id', id)
      .maybeSingle();
    if (error) return fail(error, 'Gallery download');
    if (!data) return { ok: false, error: 'none' };
    await installPackData(data.data);
    await cloud().rpc('count_download', { pack: id });
    return { ok: true };
  } catch (e) {
    return fail(e, 'Gallery download');
  }
}

export async function shareToGallery(packId: string, author: string): Promise<Result> {
  try {
    const { data: s } = await cloud().auth.getSession();
    if (!s.session) return { ok: false, error: 'invalid' };
    const pack = (await loadPacks()).find((p) => p.manifest.id === packId);
    if (!pack || pack.source !== 'user') return { ok: false, error: 'other' };
    const { manifest, sprites } = pack;
    const { error } = await cloud()
      .from('gallery_packs')
      .insert({
        pack_id: packId,
        name_tr: manifest.name.tr,
        name_en: manifest.name.en,
        author: author.trim().slice(0, 30),
        data: { manifest, sprites } as unknown as NonNullable<Json>,
      });
    if (error) return fail(error, 'Gallery share');
    log.success(`Shared to the gallery: ${packId}`);
    return { ok: true };
  } catch (e) {
    return fail(e, 'Gallery share');
  }
}

export async function deleteFromGallery(id: string): Promise<Result> {
  try {
    const { error } = await cloud().from('gallery_packs').delete().eq('id', id);
    if (error) return fail(error, 'Gallery delete');
    return { ok: true };
  } catch (e) {
    return fail(e, 'Gallery delete');
  }
}

/** Reports a pack; after five reports from different accounts the server hides it. */
export async function reportPack(id: string, reason: ReportReason): Promise<Result> {
  try {
    const { data: s } = await cloud().auth.getSession();
    if (!s.session) return { ok: false, error: 'invalid' };
    const { error } = await cloud().from('gallery_reports').insert({ pack: id, reason });
    if (error && error.code !== '23505') return fail(error, 'Gallery report');
    return { ok: true };
  } catch (e) {
    return fail(e, 'Gallery report');
  }
}

/** Likes or unlikes a gallery pack (one like per account). */
export async function likePack(id: string, like: boolean): Promise<Result> {
  try {
    const { data: s } = await cloud().auth.getSession();
    const me = s.session?.user.id;
    if (!me) return { ok: false, error: 'invalid' };
    const { error } = like
      ? await cloud().from('gallery_likes').insert({ pack: id })
      : await cloud().from('gallery_likes').delete().eq('pack', id).eq('user_id', me);
    if (error && error.code !== '23505') return fail(error, 'Gallery like');
    return { ok: true };
  } catch (e) {
    return fail(e, 'Gallery like');
  }
}
