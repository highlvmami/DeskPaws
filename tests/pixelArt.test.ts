import { describe, expect, it } from 'vitest';
import { hexToRgba, rasterize } from '@core/pixelArt';
import art from '@core/appIconArt.json';
import { PLACEHOLDER_FRAMES } from '@core/placeholderArt';

describe('pixel art', () => {
  it('parses hex colours', () => {
    expect(hexToRgba('#ff8000')).toEqual([255, 128, 0, 255]);
    expect(hexToRgba('#00000080')).toEqual([0, 0, 0, 128]);
    expect(() => hexToRgba('red')).toThrow();
  });
  it('rasterises with transparency and integer scaling', () => {
    const r = rasterize({ palette: { a: '#ffffff' }, pixels: ['a.', '.a'] }, 2);
    expect(r.width).toBe(4);
    expect(r.height).toBe(4);
    expect(r.data[3]).toBe(255); // (0,0) opaque
    expect(r.data[(0 * 4 + 2) * 4 + 3]).toBe(0); // (2,0) transparent
  });
  it('built-in art only uses palette keys it defines', () => {
    for (const a of [art, ...PLACEHOLDER_FRAMES]) expect(() => rasterize(a)).not.toThrow();
  });
});
