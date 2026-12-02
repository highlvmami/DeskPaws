import type { AnimalPack } from '@core/pack';
import { frameArt } from '@core/packArt';
import { rasterize } from '@core/pixelArt';

/** Pre-renders every frame of one pack variant to bitmaps once (the overlay's atlas). */
export async function bakePack(
  pack: AnimalPack,
  variantId: string,
  color?: string | null,
): Promise<Map<string, ImageBitmap>> {
  const ids = Object.keys(pack.sprites.frames);
  const bitmaps = await Promise.all(
    ids.map((id) => {
      const { width, height, data } = rasterize(frameArt(pack, variantId, id, color));
      return createImageBitmap(new ImageData(new Uint8ClampedArray(data), width, height));
    }),
  );
  return new Map(ids.map((id, i) => [id, bitmaps[i]!]));
}

/** One small pixel image (accessories, bubble icons) to a bitmap. */
export function bakeArt(art: { palette: Record<string, string>; pixels: string[] }) {
  const { width, height, data } = rasterize(art);
  return createImageBitmap(new ImageData(new Uint8ClampedArray(data), width, height));
}
