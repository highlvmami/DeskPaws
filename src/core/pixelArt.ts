/** A palette-indexed pixel matrix. "." is transparent. Same convention as animal packs. */
export interface PixelArt {
  palette: Record<string, string>;
  pixels: string[];
}

export function hexToRgba(hex: string): [number, number, number, number] {
  const m = /^#?([0-9a-f]{6})([0-9a-f]{2})?$/i.exec(hex.trim());
  if (!m) throw new Error(`Invalid colour: ${hex}`);
  const n = parseInt(m[1]!, 16);
  const a = m[2] ? parseInt(m[2], 16) : 255;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255, a];
}

/** Rasterises pixel art to an RGBA buffer, nearest-neighbour scaled by an integer factor. */
export function rasterize(
  art: PixelArt,
  scale = 1,
): { width: number; height: number; data: Uint8Array } {
  const h = art.pixels.length;
  const w = Math.max(...art.pixels.map((r) => r.length));
  const width = w * scale;
  const height = h * scale;
  const data = new Uint8Array(width * height * 4);
  const cache = new Map<string, [number, number, number, number]>();
  for (let y = 0; y < h; y++) {
    const row = art.pixels[y]!;
    for (let x = 0; x < w; x++) {
      const ch = row[x] ?? '.';
      if (ch === '.') continue;
      let c = cache.get(ch);
      if (!c) {
        const hex = art.palette[ch];
        if (!hex) throw new Error(`Palette key "${ch}" missing`);
        c = hexToRgba(hex);
        cache.set(ch, c);
      }
      for (let sy = 0; sy < scale; sy++) {
        for (let sx = 0; sx < scale; sx++) {
          const i = ((y * scale + sy) * width + (x * scale + sx)) * 4;
          data[i] = c[0];
          data[i + 1] = c[1];
          data[i + 2] = c[2];
          data[i + 3] = c[3];
        }
      }
    }
  }
  return { width, height, data };
}
