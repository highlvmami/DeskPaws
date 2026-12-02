import type { PixelArt } from '@core/pixelArt';
export { PLACEHOLDER_FRAMES, PLACEHOLDER_SIZE } from '@core/placeholderArt';
import { rasterize } from '@core/pixelArt';

/** Pre-renders frames once to bitmaps (the real atlas builder arrives in Stage 3). */
export async function bakeFrames(frames: PixelArt[]): Promise<ImageBitmap[]> {
  return Promise.all(
    frames.map((f) => {
      const { width, height, data } = rasterize(f);
      return createImageBitmap(new ImageData(new Uint8ClampedArray(data), width, height));
    }),
  );
}
