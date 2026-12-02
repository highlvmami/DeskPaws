import type { PixelArt } from './pixelArt';

/** Stage-1 placeholder "Kutucuk" (a cardboard box with a face). Two walk frames. */
const palette = {
  o: '#2b1d3a',
  b: '#d9a066',
  h: '#eec39a',
  s: '#a86b3c',
  e: '#1a1020',
  w: '#ffffff',
  p: '#ff8fa3',
};
const body = [
  '................',
  '..oooooooooooo..',
  '.ohhhhhhhhhhhbo.',
  '.ohbbbbbbbbbbso.',
  '.oooooooooooooo.',
  '.ohbbbbbbbbbbso.',
  '.ohbbbbbbbbbbso.',
  '.ohbewbbbbewbso.',
  '.ohbeebbbbeebso.',
  '.ohpbbbbbbbbpso.',
  '.ohbbbbooobbbso.',
  '.ohbbbbbbbbbbso.',
  '.ohbbbbbbbbbbso.',
  '.osssssssssssso.',
  '..oooooooooooo..',
];
export const PLACEHOLDER_FRAMES: PixelArt[] = [
  { palette, pixels: [...body, '...oo......oo...'] },
  { palette, pixels: [...body, '....oo....oo....'] },
];
export const PLACEHOLDER_SIZE = 16;
