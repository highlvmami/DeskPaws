import { cloudError, type CloudError, type GalleryItem } from '@core/cloud';
import { parsePack } from '@core/pack';
import { cloud } from './cloud';
import type { Json } from './database.types';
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

export async function listGallery(): Promise<{ items: GalleryItem[]; error?: CloudError }> {
  try {
    const [{ data: s }, packs] = await Promise.all([cloud().auth.getSession(), loadPacks()]);
    const me = s.session?.user.id;
    const { data, error } = await cloud()
      .from('gallery_packs')
      .select('id, pack_id, name_tr, name_en, author, downloads, owner, data')
      .order('downloads', { ascending: false })
      .limit(40);
    if (error) return { items: [], error: cloudError(error) };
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
