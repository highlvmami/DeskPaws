import type { PackSprites } from './pack';
import type { PixelArt } from './pixelArt';

/**
 * Small pixel accessories drawn on top of an animal. Sprites face right; each accessory is
 * placed relative to the head anchor of the current frame (found from the eye pixels).
 */
export const ACCESSORIES = [
  'none',
  'bow',
  'hat',
  'crown',
  'flower',
  'glasses',
  'santa',
  'party',
  'cap',
  'headphones',
  'bowtie',
  'scarf',
  'halo',
  'witch',
  'pirate',
] as const;
export type Accessory = (typeof ACCESSORIES)[number];

interface AccessoryArt extends PixelArt {
  /** Where the art's top-left goes, relative to the anchor. `on` = head top or eyes. */
  on: 'top' | 'eyes';
  dx: number;
  dy: number;
}

const O = '#2b1d2a';
export const ACCESSORY_ART: Record<Exclude<Accessory, 'none'>, AccessoryArt> = {
  bow: {
    palette: { o: O, r: '#ff5c8a', p: '#ffa3bf' },
    pixels: ['oo.oo', 'oproo', 'orrpo', 'oo.oo'],
    on: 'top',
    dx: -4,
    dy: -2,
  },
  hat: {
    palette: { o: O, h: '#3b3352', b: '#ff9f43' },
    pixels: ['.ooooo.', '.ohhho.', '.obbbo.', 'ooooooo'],
    on: 'top',
    dx: -4,
    dy: -3,
  },
  crown: {
    palette: { o: O, y: '#ffd65c', r: '#ff5c6c' },
    pixels: ['o.o.o', 'yoyoy', 'yyryy', 'ooooo'],
    on: 'top',
    dx: -3,
    dy: -3,
  },
  flower: {
    palette: { o: O, w: '#ffffff', y: '#ffd65c', g: '#5fe08a' },
    pixels: ['.w.', 'wyw', '.w.', '.g.'],
    on: 'top',
    dx: -3,
    dy: -3,
  },
  santa: {
    palette: { o: O, r: '#e83a4a', d: '#b8243a', w: '#ffffff' },
    pixels: ['.....ow', '...oorw', '..orrdo', '.orrrdo', 'owwwwwwo'],
    on: 'top',
    dx: -4,
    dy: -4,
  },
  party: {
    palette: { o: O, p: '#ff6fb5', y: '#ffd65c', b: '#6bd0ff' },
    pixels: ['..y..', '..o..', '.opo.', '.oyo.', 'obppo', 'ooooo'],
    on: 'top',
    dx: -3,
    dy: -5,
  },
  cap: {
    palette: { o: O, b: '#4a7dff', w: '#ffffff' },
    pixels: ['.oooo...', 'obbwbo..', 'oooooooo'],
    on: 'top',
    dx: -4,
    dy: -2,
  },
  headphones: {
    palette: { o: O, g: '#8a8fa8', r: '#ff5c6c' },
    pixels: ['.oooo.', 'og..go', 'o....o', 'or....', 'or....'],
    on: 'top',
    dx: -5,
    dy: -1,
  },
  bowtie: {
    palette: { o: O, r: '#e83a4a', d: '#b8243a' },
    pixels: ['o...o', 'rrodr', 'o...o'],
    on: 'eyes',
    dx: -4,
    dy: 4,
  },
  scarf: {
    palette: { o: O, g: '#3fbf7f', w: '#e9fff2' },
    pixels: ['gwgwgw', 'oooooo', 'gw....', 'oo....'],
    on: 'eyes',
    dx: -6,
    dy: 4,
  },
  halo: {
    palette: { y: '#ffe680', w: '#fff7cc' },
    pixels: ['.yyyy.', 'yw..wy', '.yyyy.'],
    on: 'top',
    dx: -4,
    dy: -6,
  },
  witch: {
    palette: { o: O, p: '#5a3a8a', g: '#ffb84d' },
    pixels: ['....o..', '...opo.', '..oppo.', '.opppo.', '.oggggo', 'ooooooo'],
    on: 'top',
    dx: -4,
    dy: -5,
  },
  pirate: {
    palette: { o: O, k: '#2e2a3a', w: '#ffffff' },
    pixels: ['..ooooo..', '.okkwkko.', 'okkkkkkko', 'ooooooooo'],
    on: 'top',
    dx: -5,
    dy: -3,
  },
  glasses: {
    palette: { o: '#141019', l: '#6bd0ff' },
    pixels: ['ooo.ooo', 'olooolo', 'ooo.ooo'],
    on: 'eyes',
    dx: -4,
    dy: -1,
  },
};

export interface HeadAnchor {
  /** Column of the eye (sprite pixels, facing right). */
  x: number;
  /** Top of the head above the eye. */
  top: number;
  /** Row of the eye. */
  eye: number;
}

function anchorOf(rows: string[]): HeadAnchor | null {
  let ex = -1;
  let ey = -1;
  for (let y = 0; y < rows.length && ey < 0; y++) {
    const x = rows[y]!.lastIndexOf('e');
    if (x >= 0) {
      ex = x;
      ey = y;
    }
  }
  const opaque = (x: number, y: number): boolean => (rows[y]?.[x] ?? '.') !== '.';
  if (ey < 0) {
    // Eyes closed (sleeping, grooming): use the highest point of the front of the body.
    let minX = Infinity;
    let maxX = -1;
    rows.forEach((r) => {
      for (let x = 0; x < r.length; x++)
        if (r[x] !== '.') {
          minX = Math.min(minX, x);
          maxX = Math.max(maxX, x);
        }
    });
    if (maxX < 0) return null;
    const from = Math.round(maxX - (maxX - minX) * 0.35);
    for (let y = 0; y < rows.length; y++)
      for (let x = maxX; x >= from; x--) if (opaque(x, y)) return { x: x - 1, top: y, eye: y + 3 };
    return null;
  }
  let top = ey;
  for (let x = ex - 3; x <= ex + 1; x++)
    for (let y = 0; y < ey; y++)
      if (opaque(x, y)) {
        top = Math.min(top, y);
        break;
      }
  return { x: ex, top, eye: ey };
}

/** Head anchor of every frame of a pack, computed once. */
export function headAnchors(sprites: PackSprites): Map<string, HeadAnchor> {
  const out = new Map<string, HeadAnchor>();
  for (const [id, rows] of Object.entries(sprites.frames)) {
    const a = anchorOf(rows);
    if (a) out.set(id, a);
  }
  return out;
}

/** Top-left of an accessory in sprite pixels (facing right). */
export function accessoryPos(art: AccessoryArt, a: HeadAnchor): { x: number; y: number } {
  return art.on === 'eyes'
    ? { x: a.x + art.dx, y: a.eye + art.dy }
    : { x: a.x + art.dx, y: a.top + art.dy };
}
