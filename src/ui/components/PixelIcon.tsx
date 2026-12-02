import { useEffect, useRef } from 'react';
import art from '@core/appIconArt.json';
import { rasterize, type PixelArt } from '@core/pixelArt';

/** Draws any palette-indexed pixel art crisply at an integer scale. */
export function PixelIcon({ size, artwork = art }: { size: number; artwork?: PixelArt }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const { width, height, data } = rasterize(artwork, size);
    c.width = width;
    c.height = height;
    c.getContext('2d')!.putImageData(
      new ImageData(new Uint8ClampedArray(data), width, height),
      0,
      0,
    );
  }, [artwork, size]);
  return <canvas ref={ref} className="pixel" aria-hidden="true" />;
}
