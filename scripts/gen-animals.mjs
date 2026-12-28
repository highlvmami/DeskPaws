// Generates packs/<species>/sprites.json for the four-legged animals (cat, dog, mouse): every
// frame as a 32x32 palette-indexed matrix. Each animal is built from simple parts (body, head,
// ears, legs, tail) posed per frame, then outlined and shaded automatically, so all animations
// share one consistent look. Species differ in ears, muzzle, tail and overall size. Colours are
// NOT baked in: frames use region letters and each variant in manifest.json maps them.
//
//   node scripts/gen-animals.mjs
//
// Region letters: o outline · b fur · d fur shade · l light fur (muzzle/belly) · s stripe
// k patch A · q patch B · c chest/bib · f paws · t tail tip · e eye · w eye shine · n nose
// i inner ear · m mouth/tongue
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const W = 32;
const H = 32;
const root = join(dirname(fileURLToPath(import.meta.url)), '..');

class Grid {
  constructor() {
    this.c = Array.from({ length: H }, () => Array(W).fill('.'));
    this.part = Array.from({ length: H }, () => Array(W).fill(''));
  }
  get(x, y) {
    return x < 0 || y < 0 || x >= W || y >= H ? '.' : this.c[y][x];
  }
  set(x, y, ch, part = '') {
    x = Math.round(x);
    y = Math.round(y);
    if (x < 0 || y < 0 || x >= W || y >= H) return;
    this.c[y][x] = ch;
    if (part) this.part[y][x] = part;
  }
  ellipse(cx, cy, rx, ry, ch, part) {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++)
      for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
        const dx = (x - cx) / (rx + 0.35);
        const dy = (y - cy) / (ry + 0.35);
        if (dx * dx + dy * dy <= 1) this.set(x, y, ch, part);
      }
  }
  rect(x0, y0, x1, y1, ch, part) {
    for (let y = Math.round(y0); y <= Math.round(y1); y++)
      for (let x = Math.round(x0); x <= Math.round(x1); x++) this.set(x, y, ch, part);
  }
  /** Thick polyline (round brush). */
  line(pts, r, ch, part, every) {
    let n = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, ay] = pts[i];
      const [bx, by] = pts[i + 1];
      const steps = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) * 2));
      for (let s = 0; s <= steps; s++) {
        const x = ax + ((bx - ax) * s) / steps;
        const y = ay + ((by - ay) * s) / steps;
        const c = every ? every(n++ / 2) : ch;
        for (let oy = -r; oy <= r; oy++)
          for (let ox = -r; ox <= r; ox++)
            if (ox * ox + oy * oy <= r * r + 0.3) this.set(x + ox, y + oy, c, part);
      }
    }
  }
  tri(a, b, c, ch, part) {
    const minX = Math.floor(Math.min(a[0], b[0], c[0]));
    const maxX = Math.ceil(Math.max(a[0], b[0], c[0]));
    const minY = Math.floor(Math.min(a[1], b[1], c[1]));
    const maxY = Math.ceil(Math.max(a[1], b[1], c[1]));
    const s = (p, q, r) => (p[0] - r[0]) * (q[1] - r[1]) - (q[0] - r[0]) * (p[1] - r[1]);
    for (let y = minY; y <= maxY; y++)
      for (let x = minX; x <= maxX; x++) {
        const p = [x, y];
        const d1 = s(p, a, b);
        const d2 = s(p, b, c);
        const d3 = s(p, c, a);
        const neg = d1 < 0 || d2 < 0 || d3 < 0;
        const pos = d1 > 0 || d2 > 0 || d3 > 0;
        if (!(neg && pos)) this.set(x, y, ch, part);
      }
  }
  /** Recolours pixels of a part that currently hold one of `from`. */
  paint(fn, from = 'bd') {
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const cur = this.c[y][x];
        if (!from.includes(cur)) continue;
        const ch = fn(x, y, this.part[y][x], cur);
        if (ch) this.c[y][x] = ch;
      }
  }
  outline() {
    const add = [];
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        if (this.c[y][x] !== '.') continue;
        const n = [this.get(x - 1, y), this.get(x + 1, y), this.get(x, y - 1), this.get(x, y + 1)];
        if (n.some((v) => v !== '.' && v !== 'o')) add.push([x, y]);
      }
    for (const [x, y] of add) this.c[y][x] = 'o';
  }
  rows() {
    return this.c.map((r) => r.join(''));
  }
}

// ---------------------------------------------------------------------------------------------
// The posed cat. Coordinates: facing right, ground (lowest outline row) at y = 31.
const GROUND = 30; // lowest filled row; the outline lands on row 31

/**
 * @typedef {{
 *   body: [number, number, number, number],     // cx, cy, rx, ry
 *   head: [number, number],                      // centre
 *   headR?: [number, number],
 *   eyes?: 'open'|'blink'|'closed'|'dizzy'|'wide'|'left'|'up'|'half',
 *   ears?: 'up'|'flat'|'perk',
 *   legs: Array<[number, number, number, number, boolean]>, // x0,y0 (hip) -> x1,y1 (paw), far?
 *   tail: Array<[number, number]>,
 *   mouth?: 'none'|'open'|'tongue'|'smile',
 *   paw?: [number, number, number, number],     // raised front paw (groom)
 *   chest?: [number, number, number, number],   // bib ellipse
 *   extra?: (g: Grid) => void,
 * }} Pose
 */

/** Species look: ears, muzzle, tail, size (k scales the whole pose around the feet). */
const SPECIES = {
  cat: { k: 1, ears: 'pointy', snout: 0, tailR: 0.9, stripes: true, cheek: true },
  dog: {
    k: 1.06,
    ears: 'floppy',
    snout: 3.2,
    tailR: 1.0,
    tailLen: 0.7,
    stripes: false,
    cheek: false,
  },
  mouse: {
    k: 0.62,
    ears: 'round',
    snout: 1.8,
    tailR: 0.4,
    tailLen: 1.25,
    tailRot: -1.39,
    stripes: false,
    cheek: true,
  },
  rabbit: {
    k: 0.82,
    ears: 'long',
    snout: 1.2,
    tailR: 1.9,
    tailLen: 0.18,
    stripes: false,
    cheek: true,
  },
  fox: {
    k: 0.98,
    ears: 'pointy',
    snout: 2.6,
    tailR: 1.8,
    tailLen: 1.05,
    tailRot: -0.9,
    stripes: false,
    cheek: false,
  },
  panda: {
    k: 1.12,
    ears: 'round',
    earColor: 'k',
    legColor: 'k',
    eyePatch: true,
    snout: 1.4,
    tailR: 1.2,
    tailLen: 0.2,
    stripes: false,
    cheek: false,
  },
  lizard: {
    k: 0.72,
    ears: 'none',
    snout: 2.2,
    tailR: 0.9,
    tailLen: 1.5,
    tailRot: -1.3,
    stripes: true,
    cheek: false,
  },
  bear: {
    k: 1.18,
    ears: 'round',
    snout: 2.2,
    tailR: 1.1,
    tailLen: 0.15,
    stripes: false,
    cheek: false,
  },
  raccoon: {
    k: 0.9,
    ears: 'pointy',
    eyePatch: true,
    snout: 1.8,
    tailR: 1.7,
    tailLen: 0.95,
    tailRot: -0.8,
    stripes: true,
    cheek: true,
  },
  horse: {
    k: 1.0,
    lift: 3,
    headUp: 1,
    headFwd: 1,
    headR: [4.4, 4.2],
    ears: 'pointy',
    snout: 4.2,
    tailR: 1.3,
    tailLen: 1.1,
    tailRot: -0.5,
    tailColor: 'k',
    mane: true,
    noPatch: true,
    stripes: false,
    cheek: false,
  },
  unicorn: {
    k: 0.98,
    lift: 3,
    headUp: 1,
    headFwd: 1,
    headR: [4.6, 4.3],
    ears: 'pointy',
    snout: 3.8,
    tailR: 1.4,
    tailLen: 1.1,
    tailRot: -0.5,
    tailColor: 'k',
    mane: true,
    horn: true,
    noPatch: true,
    stripes: false,
    cheek: true,
  },
  hedgehog: {
    k: 0.92,
    ears: 'none',
    snout: 2.2,
    tailR: 0.6,
    tailLen: 0.1,
    spikes: true,
    noPatch: true,
    stripes: false,
    cheek: true,
  },
  dragon: {
    k: 1.0,
    ears: 'horns',
    snout: 2.8,
    tailR: 1.1,
    tailLen: 1.15,
    tailRot: -0.7,
    wings: true,
    stripes: false,
    cheek: true,
  },
};
let SPEC = SPECIES.cat;

/** Scales a pose around the bottom centre so smaller animals still stand on the ground row. */
function scalePose(p, k) {
  if (k === 1) return p;
  const X = (x) => 16 + (x - 16) * k;
  const Y = (y) => 30 - (30 - y) * k;
  const pt = ([x, y]) => [X(x), Y(y)];
  return {
    ...p,
    body: [X(p.body[0]), Y(p.body[1]), p.body[2] * k, p.body[3] * k],
    head: pt(p.head),
    headR: (p.headR ?? [6, 4.8]).map((v) => v * Math.max(k, 0.8)),
    legs: p.legs.map(([a, b, c, d, far]) => [X(a), Y(b), X(c), Y(d), far]),
    tail: p.tail.map(pt),
    paw: p.paw && [X(p.paw[0]), Y(p.paw[1]), X(p.paw[2]), Y(p.paw[3])],
    chest: p.chest && [X(p.chest[0]), Y(p.chest[1]), p.chest[2] * k, p.chest[3] * k],
  };
}

/** @param {Pose} p */
function drawCat(p) {
  if (SPEC.tailLen && SPEC.tailLen !== 1) {
    const [x0, y0] = p.tail[0];
    p = {
      ...p,
      tail: p.tail.map(([x, y]) => [x0 + (x - x0) * SPEC.tailLen, y0 + (y - y0) * SPEC.tailLen]),
    };
  }
  if (SPEC.tailRot) {
    // A mouse's long tail trails behind instead of standing up like a cat's.
    const [x0, y0] = p.tail[0];
    const tip = p.tail[p.tail.length - 1];
    if (tip[1] < y0 - 3) {
      const c = Math.cos(SPEC.tailRot);
      const sn = Math.sin(SPEC.tailRot);
      p = {
        ...p,
        tail: p.tail.map(([x, y]) => [
          x0 + (x - x0) * c - (y - y0) * sn,
          y0 + (x - x0) * sn + (y - y0) * c,
        ]),
      };
    }
  }
  if (SPEC.lift) {
    // Long-legged animals (horse): the body rides higher, the feet stay on the ground.
    const L = SPEC.lift;
    const up = ([x, y]) => [x, y - L];
    p = {
      ...p,
      body: [p.body[0], p.body[1] - L, p.body[2], p.body[3]],
      head: [p.head[0] + (SPEC.headFwd ?? 0), p.head[1] - L - (SPEC.headUp ?? 0)],
      tail: p.tail.map(up),
      legs: p.legs.map(([a, b, c, d, far]) => [a, b - L, c, d, far]),
      paw: p.paw && [p.paw[0], p.paw[1] - L, p.paw[2], p.paw[3] - L],
      chest: p.chest && [p.chest[0], p.chest[1] - L, p.chest[2], p.chest[3]],
    };
  }
  if (SPEC.headR) p = { ...p, headR: SPEC.headR };
  p = scalePose(p, SPEC.k);
  const g = new Grid();
  const [bcx, bcy, brx, bry] = p.body;
  const [hcx, hcy] = p.head;
  const [hrx, hry] = p.headR ?? [6, 4.8];

  // Far legs first (shaded), then tail, body, near legs, head.
  for (const [x0, y0, x1, y1] of p.legs.filter((l) => l[4]))
    g.line(
      [
        [x0, y0],
        [x1, y1],
      ],
      0.9,
      SPEC.legColor ?? 'd',
      'leg',
    );
  g.line(
    p.tail,
    SPEC.tailR,
    SPEC.tailColor ?? 'b',
    'tail',
    SPEC.stripes ? (n) => (n % 6 < 2 ? 's' : 'b') : null,
  );
  // tail tip
  const tip = p.tail[p.tail.length - 1];
  const pre = p.tail[p.tail.length - 2];
  g.line(
    [[pre[0] + (tip[0] - pre[0]) * 0.55, pre[1] + (tip[1] - pre[1]) * 0.55], tip],
    SPEC.tailR,
    SPEC.tailColor ?? 't',
    'tail',
  );

  g.ellipse(bcx, bcy, brx, bry, 'b', 'body');
  if (SPEC.wings) {
    // Little bat wings on the back; they lift a bit with the breathing bob.
    const wy = bcy - bry + 1;
    const lift = (p.bob ?? 0) * 1.5 + (p.wing ?? 0);
    g.tri([bcx - 3, wy + 1], [bcx + 2.5, wy], [bcx - 6, wy - 7 - lift], 'k', 'wing');
    g.tri([bcx - 6, wy - 7 - lift], [bcx - 3, wy + 1], [bcx - 8, wy - 2 - lift], 'k', 'wing');
    g.set(bcx - 6, wy - 7 - lift, 'o', 'wing');
  }
  for (const [x0, y0, x1, y1] of p.legs.filter((l) => !l[4]))
    g.line(
      [
        [x0, y0],
        [x1, y1],
      ],
      0.9,
      SPEC.legColor ?? 'b',
      'leg',
    );
  // paws
  for (const [, , x1, y1, far] of p.legs) {
    g.set(x1, y1, far ? 'f' : 'f', 'paw');
    g.set(x1 + 1, y1, 'f', 'paw');
  }

  // Head with ears
  const ears = p.ears ?? 'up';
  const top = hcy - hry + 1;
  if (SPEC.ears === 'pointy') {
    const earH = ears === 'flat' ? 2 : ears === 'perk' ? 5 : 4;
    const earDx = ears === 'flat' ? 1.5 : 0;
    const lEar = [hcx - hrx + 1, top];
    const rEar = [hcx + hrx - 1.5, top];
    g.tri(
      [lEar[0] - 1, top + 1],
      [lEar[0] + 3, top],
      [lEar[0] + 0.5 - earDx, top - earH],
      'b',
      'head',
    );
    g.tri([rEar[0] - 2.5, top], [rEar[0] + 1, top + 1], [rEar[0] + earDx, top - earH], 'b', 'head');
    if (ears !== 'flat') {
      g.set(lEar[0] + 0.7, top - 1, 'i');
      g.set(rEar[0] - 0.4, top - 1, 'i');
    }
  } else if (SPEC.ears === 'round') {
    const r = ears === 'flat' ? 1.8 : 2.4;
    const lift = ears === 'perk' ? 1 : 0;
    const ec = SPEC.earColor ?? 'b';
    g.ellipse(hcx - hrx + 1.2, top - 0.5 - lift, r, r, ec, 'ear');
    g.ellipse(hcx + hrx - 1.8, top - 0.8 - lift, r, r, ec, 'ear');
    if (!SPEC.earColor) {
      g.ellipse(hcx - hrx + 1.2, top - 0.3 - lift, r - 1, r - 1, 'i', 'ear');
      g.ellipse(hcx + hrx - 1.8, top - 0.6 - lift, r - 1, r - 1, 'i', 'ear');
    }
  } else if (SPEC.ears === 'horns') {
    // Dragon: two small curved horns.
    for (const bx of [hcx - 2.5, hcx + 1.5]) {
      g.tri([bx - 1, top + 1], [bx + 1.2, top + 1], [bx - 1.2, top - 3], 'k', 'horn');
    }
  } else if (SPEC.ears === 'long') {
    // Rabbit: two tall ears; 'flat' lays them back along the body.
    const len = ears === 'flat' ? 5 : ears === 'perk' ? 8 : 7;
    const back = ears === 'flat' ? -5 : ears === 'perk' ? 0 : -1.2;
    for (const [bx, lean] of [
      [hcx - 1.6, -0.6],
      [hcx + 1.4, 0.4],
    ]) {
      const base = [bx, top + 1];
      const tipPt = [bx + back + lean, top + 1 - len + (ears === 'flat' ? 3 : 0)];
      g.line([base, tipPt], 1.25, 'b', 'ear');
      g.line(
        [
          [base[0], base[1] - 1],
          [tipPt[0] + (base[0] - tipPt[0]) * 0.2, tipPt[1] + (base[1] - tipPt[1]) * 0.2],
        ],
        0.45,
        'i',
        'ear',
      );
    }
  }
  g.ellipse(hcx, hcy, hrx, hry, 'b', 'head');
  if (SPEC.snout > 0) {
    // Dogs and mice have a snout reaching past the face.
    g.ellipse(hcx + hrx - 1, hcy + 1.4, SPEC.snout, SPEC.snout * 0.6, 'b', 'head');
  }
  const floppy = () => {
    // One big ear hanging over the side of the head (drawn after the face so it shows).
    const lift = ears === 'perk' ? -1.5 : ears === 'flat' ? 1 : 0;
    const ex = hcx - hrx * 0.35;
    const earPts = [
      [ex + 0.5, hcy - hry + 0.5],
      [ex - 1.2, hcy + 2.2 + lift],
    ];
    // Outline only towards the face (inside the head), the outer edge gets the normal outline.
    const before = g.c.map((r) => r.slice());
    g.line(earPts, 2.3, 'o', 'earf');
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) if (before[y][x] === '.' && g.c[y][x] === 'o') g.c[y][x] = '.';
    g.line(earPts, 1.5, 'k', 'earf');
    g.set(ex + 1.5, hcy - hry, 'k', 'earf');
  };
  if (p.paw)
    g.line(
      [
        [p.paw[0], p.paw[1]],
        [p.paw[2], p.paw[3]],
      ],
      0.9,
      'b',
      'leg',
    );

  // Chin line: where the head overlaps the body, draw its lower edge so they read apart.
  if (p.chin !== false)
    for (let y = 1; y < H - 1; y++)
      for (let x = 1; x < W - 1; x++) {
        if (g.part[y][x] !== 'head') continue;
        const dx = (x - hcx) / (hrx + 0.35);
        const dy = (y + 1 - hcy) / (hry + 0.35);
        const below = g.part[y + 1][x];
        if (
          y > hcy &&
          dx * dx + dy * dy > 1 &&
          (below === 'body' || below === 'leg' || below === 'tail')
        )
          g.c[y][x] = 'o';
      }
  // Muzzle
  const mx = hcx + 1 + SPEC.snout * 0.9;
  const my = hcy + 2;
  g.ellipse(mx, my, 2.2, 1.2, 'l', 'muzzle');

  // Shading: lower part of body + head get the shade colour; belly band light.
  g.paint((x, y, part) => {
    if (part === 'body' && y >= bcy + bry * 0.45) return 'd';
    if (part === 'head' && y >= hcy + hry * 0.75) return 'd';
    return null;
  }, 'b');
  // Tabby stripes on the back and forehead.
  g.paint((x, y, part) => {
    if (!SPEC.stripes) return null;
    if (part === 'body' && y <= bcy - bry * 0.15 && (x + Math.round(y / 3)) % 4 === 0) return 's';
    if (
      part === 'head' &&
      y <= hcy - hry * 0.45 &&
      y >= hcy - hry &&
      [-1, 0.6, 2].some((o) => Math.round(hcx + o) === x)
    )
      return 's';
    return null;
  }, 'b');
  // Bib / chest (tuxedo white, calico white, others light)
  const chest = p.chest ?? [hcx - 1.5, hcy + hry + 1.5, 2.2, 2.6];
  g.paint((x, y, part) => {
    const dx = (x - chest[0]) / chest[2];
    const dy = (y - chest[1]) / chest[3];
    return (part === 'body' || part === 'head') && dx * dx + dy * dy <= 1 ? 'c' : null;
  }, 'bds');
  // Calico patches: A on the back, B on the head/ear and tail base.
  if (!SPEC.noPatch)
    g.paint((x, y, part) => {
      const a =
        ((x - (bcx - brx * 0.25)) / (brx * 0.55)) ** 2 +
        ((y - (bcy - bry * 0.4)) / (bry * 0.8)) ** 2;
      if (part === 'body' && a <= 1) return 'k';
      const b =
        ((x - (hcx - hrx * 0.45)) / (hrx * 0.6)) ** 2 +
        ((y - (hcy - hry * 0.6)) / (hry * 0.75)) ** 2;
      if (part === 'head' && b <= 1) return 'q';
      if (part === 'tail') return 'k';
      return null;
    }, 'bds');

  if (SPEC.mane) {
    // Horse / unicorn: a mane from the top of the head down the neck.
    g.line(
      [
        [hcx - 1, hcy - hry],
        [hcx - hrx + 0.5, hcy - 1],
        [bcx + brx * 0.45, bcy - bry + 0.5],
      ],
      1.1,
      'k',
      'mane',
    );
    g.set(hcx + 0.5, hcy - hry - 0.5, 'k', 'mane');
  }
  if (SPEC.horn) {
    const hx = hcx + 1.5;
    const hy = hcy - hry;
    g.tri([hx - 1, hy + 1], [hx + 1.2, hy + 1], [hx + 2.2, hy - 5], 'q', 'horn');
  }
  if (SPEC.spikes) {
    // Hedgehog: a crown of spikes over the back and the top of the head.
    // A fluffy dome of spines over the back, with jagged tips sticking out.
    g.ellipse(bcx - 0.5, bcy - 0.5, brx + 0.3, bry + 0.3, 's', 'spines');
    for (let t = 0; t <= 0.9; t += 0.1) {
      const ang = Math.PI * (1.05 + t * 1.0);
      const cx = bcx - 0.5 + Math.cos(ang) * brx;
      const cy = bcy - 0.5 + Math.sin(ang) * bry;
      const tx = bcx - 0.5 + Math.cos(ang - 0.18) * (brx + 4.5);
      const ty = bcy - 0.5 + Math.sin(ang - 0.18) * (bry + 4.5);
      const nx = -Math.sin(ang) * 2.4;
      const ny = Math.cos(ang) * 2.4;
      g.tri([cx - nx, cy - ny], [cx + nx, cy + ny], [tx, ty], 's', 'spines');
    }
    // Keep the belly and legs visible below the spines.
    g.ellipse(bcx + 1, bcy + bry * 0.55, brx * 0.7, bry * 0.45, 'l', 'body');
    g.ellipse(hcx, hcy, hrx, hry, 'b', 'head');
    g.ellipse(hcx + 1 + SPEC.snout * 0.9, hcy + 2, 2.2, 1.2, 'l', 'muzzle');
    g.ellipse(hcx - 2.5, hcy - hry + 0.5, 1.2, 1.2, 'i', 'ear');
  }
  // Eyes (3/4 view: two eyes, the far one a bit closer to the muzzle)
  const ey = Math.round(hcy - 0.5);
  const e1 = Math.round(hcx - 2);
  const e2 = Math.round(hcx + 2.5);
  if (SPEC.eyePatch)
    for (const ex of [e1, e2]) g.ellipse(ex + 0.3, ey + 0.6, 1.5, 1.7, 'k', 'head');
  const eyes = p.eyes ?? 'open';
  for (const ex of [e1, e2]) {
    if (eyes === 'open' || eyes === 'wide' || eyes === 'left' || eyes === 'up') {
      const ox = eyes === 'left' ? -1 : 0;
      const oy = eyes === 'up' ? -1 : 0;
      g.set(ex + ox, ey + oy, 'e');
      g.set(ex + ox, ey + 1 + oy, 'e');
      if (eyes === 'wide') {
        g.set(ex + 1 + ox, ey + oy, 'e');
        g.set(ex + 1 + ox, ey + 1 + oy, 'e');
      }
      if (eyes === 'wide' || SPEC.eyePatch) g.set(ex + ox, ey + oy, 'w');
    } else if (eyes === 'half') {
      g.set(ex, ey + 1, 'e');
      g.set(ex + 1, ey + 1, 'e');
    } else if (eyes === 'blink' || eyes === 'closed') {
      g.set(ex - (eyes === 'closed' ? 0 : 0), ey + 1, 'o');
      g.set(ex + 1, ey + 1, 'o');
      if (eyes === 'closed') g.set(ex + 1, ey, 'o');
    } else if (eyes === 'dizzy') {
      g.set(ex, ey, 'e');
      g.set(ex + 1, ey + 1, 'e');
      g.set(ex + 1, ey, 'e');
      g.set(ex, ey + 1, 'e');
      g.set(ex, ey, 'w');
      g.set(ex + 1, ey + 1, 'w');
    }
  }
  // Nose + mouth
  const nx = Math.round(hcx + 0.5 + (SPEC.snout > 0 ? hrx - 1 + SPEC.snout * 0.6 : 0));
  const ny = Math.round(hcy + 1 - (SPEC.snout > 0 ? 0.5 : 0));
  g.set(nx, ny, 'n');
  g.set(nx + 1, ny, 'n');
  const mouth = p.mouth ?? 'smile';
  if (mouth === 'smile') {
    g.set(nx, ny + 1, 'o');
    g.set(nx + 1, ny + 1, 'o');
  } else if (mouth === 'open') {
    g.set(nx, ny + 1, 'm');
    g.set(nx + 1, ny + 1, 'm');
  } else if (mouth === 'tongue') {
    g.set(nx + 1, ny + 1, 'm');
    g.set(nx + 1, ny + 2, 'm');
  }
  // Cheek blush
  if (SPEC.cheek) g.set(e1 - 1, ey + 2, 'm');

  if (SPEC.ears === 'floppy') floppy();
  p.extra?.(g);
  g.outline();
  return g.rows();
}

// ---------------------------------------------------------------------------------------------
// Poses
const G = GROUND;
const standLegs = (o = [0, 0, 0, 0], lift = [0, 0, 0, 0]) => [
  [10, 23, 9 + o[0], G - lift[0], true],
  [19, 23, 18 + o[1], G - lift[1], true],
  [12, 23, 12 + o[2], G - lift[2], false],
  [21, 23, 21 + o[3], G - lift[3], false],
];
const tailUp = (sway = 0) => [
  [7, 21],
  [4, 19],
  [3 + sway * 0.5, 15],
  [3 + sway, 11],
];
function stand({ bob = 0, eyes = 'open', tail = 0, legs, ears, mouth, head = [0, 0] } = {}) {
  return {
    body: [15, 22 + bob, 8, 4],
    head: [23 + head[0], 15 + bob + head[1]],
    legs: legs ?? standLegs(),
    tail: tailUp(tail),
    eyes,
    ears,
    mouth,
    chest: [20.5, 22.5 + bob, 1.6, 2.2],
  };
}

function sit({ eyes = 'open', tail = 0, head = [0, 0], paw, mouth, ears } = {}) {
  return {
    body: [14, 24, 6.5, 6],
    head: [18 + head[0], 13 + head[1]],
    legs: [
      [9, 27, 7, G, true],
      [11, 28, 10, G, false],
      [17, 22, 17, G, false],
      [15, 22, 15, G, true],
    ],
    tail: [
      [9, 29],
      [14, 30 - (tail > 0 ? 1 : 0)],
      [20, 30],
      [23 + tail, 29 - Math.abs(tail)],
    ],
    eyes,
    paw,
    mouth,
    ears,
    chest: [18, 22, 2.4, 3],
  };
}

const frames = {};
const anim = {};
let DRAW = (p) => drawCat(p);
function add(name, fps, poses, loop = true) {
  anim[name] = { fps, loop, frames: [] };
  poses.forEach((p, i) => {
    const id = `${name}_${i}`;
    frames[id] = DRAW(p);
    anim[name].frames.push(id);
  });
}

function definePoses() {
  // idle 4: breathe + blink + tail sway
  add('idle', 4, [
    stand({ tail: 0 }),
    stand({ tail: 1, bob: 0 }),
    stand({ tail: 1, bob: 0, eyes: 'blink' }),
    stand({ tail: 0 }),
  ]);

  // walk 6: diagonal leg pairs alternate
  const W1 = [
    [-1, 1, 1, -1],
    [0, 0, 1, 0],
    [1, -1, 0, 1],
    [1, -1, -1, 1],
    [0, 0, -1, 0],
    [-1, 1, 0, -1],
  ];
  const L1 = [
    [0, 1, 1, 0],
    [0, 0, 0, 0],
    [1, 0, 0, 1],
    [0, 0, 0, 0],
    [0, 1, 1, 0],
    [0, 0, 0, 0],
  ];
  add(
    'walk',
    8,
    W1.map((o, i) =>
      stand({ legs: standLegs(o, L1[i]), bob: i % 3 === 1 ? 0 : 0, tail: i < 3 ? 0 : 1 }),
    ),
  );

  // run 6: stretched body, gallop
  const runPose = (k) => {
    const ext = [2, 1, -1, -2, -1, 1][k];
    const bob = [0, -1, -1, 0, 0, 0][k];
    return {
      body: [15, 22 + bob, 9, 3.6],
      head: [24, 16 + bob],
      legs: [
        [10, 23 + bob, 8 - ext, G - (k % 3 === 1 ? 2 : 0), true],
        [20, 23 + bob, 21 + ext, G - (k % 3 === 2 ? 2 : 0), true],
        [12, 23 + bob, 10 - ext + 1, G - (k % 3 === 0 ? 1 : 0), false],
        [21, 23 + bob, 23 + ext, G - (k % 3 === 0 ? 1 : 0), false],
      ],
      tail: [
        [7, 21 + bob],
        [4, 19 + bob],
        [1, 18 + bob - (k % 2)],
      ],
      ears: 'flat',
      chest: [21, 23 + bob, 2, 2.2],
    };
  };
  add('run', 12, [0, 1, 2, 3, 4, 5].map(runPose));

  // sit 2 (+ tail flick)
  add('sit', 2, [sit({ tail: 0 }), sit({ tail: 1 })]);

  // sleep 4: curled up, breathing
  const sleepPose = (k) => {
    const br = [0, 0.4, 0.6, 0.3][k];
    return {
      body: [15, 26 - br * 0.5, 9 + br * 0.3, 4 + br],
      head: [21, 25],
      headR: [5, 4],
      eyes: 'closed',
      ears: 'up',
      mouth: 'none',
      legs: [],
      tail: [
        [7, 29],
        [12, 30],
        [19, 30],
        [24, 29],
      ],
      chest: [0, 0, 0.1, 0.1],
    };
  };
  add('sleep', 2, [0, 1, 2, 3].map(sleepPose));

  // groom 6: sitting, paw to mouth, licking
  const groomPose = (k) => {
    const up = [0, 1, 2, 2, 2, 1][k];
    return sit({
      head: [0, [0, 1, 1, 1, 1, 0][k]],
      eyes: k >= 2 ? 'closed' : 'open',
      mouth: k === 3 || k === 5 ? 'tongue' : 'none',
      paw: [17, 22, 19 + (up > 1 ? 0 : 0), 22 - up * 2],
    });
  };
  add('groom', 6, [0, 1, 2, 3, 4, 5].map(groomPose));

  // look-around 4
  add('look', 2, [
    sit({ eyes: 'open' }),
    sit({ eyes: 'left', head: [-1, 0] }),
    sit({ eyes: 'up', head: [0, -1], ears: 'perk' }),
    sit({ eyes: 'open' }),
  ]);

  // jump 2+2+2: crouch, rise, apex/descend
  const crouch = (d) => ({
    body: [15, 24 + d, 8.5, 3.6],
    head: [23, 18 + d],
    legs: [
      [10, 25, 8, G, true],
      [19, 25, 19, G, true],
      [12, 25, 11, G, false],
      [21, 25, 21, G, false],
    ],
    tail: [
      [7, 24 + d],
      [4, 24],
      [2, 22],
    ],
    ears: 'flat',
    eyes: 'wide',
    chest: [21, 25 + d, 2, 2],
  });
  const rise = (k) => ({
    body: [15, 19 - k, 8.5, 3.6],
    head: [24, 12 - k],
    legs: [
      [10, 20 - k, 6, 27 - k, true],
      [19, 20 - k, 23, 16 - k, true],
      [12, 21 - k, 8, 28 - k, false],
      [21, 20 - k, 25, 17 - k, false],
    ],
    tail: [
      [7, 19 - k],
      [3, 21 - k],
      [0, 23 - k],
    ],
    eyes: 'wide',
    chest: [21, 20 - k, 2, 2],
  });
  const apex = (k) => ({
    body: [15, 18, 8, 4.2],
    head: [23, 12 + k],
    legs: [
      [10, 20, 9, 24, true],
      [19, 20, 20, 24 + k, true],
      [12, 20, 12, 25, false],
      [21, 20, 22, 25 + k, false],
    ],
    tail: [
      [7, 17],
      [4, 14],
      [2, 11 + k],
    ],
    eyes: 'open',
    chest: [20, 19, 2, 2.2],
  });
  add('jump', 8, [crouch(0), crouch(1), rise(0), rise(1), apex(0), apex(1)], false);

  // fall 4: legs out, tail up, eyes wide
  const fallPose = (k) => {
    const s = [0, 1, 0, -1][k];
    return {
      body: [15, 19, 8, 4],
      head: [23, 12],
      legs: [
        [10, 21, 7 - s, 27, true],
        [19, 21, 22 + s, 27, true],
        [12, 21, 9 + s, 28, false],
        [21, 21, 24 - s, 28, false],
      ],
      tail: [
        [7, 18],
        [5, 13],
        [6 + s, 8],
      ],
      eyes: 'wide',
      ears: 'perk',
      mouth: 'open',
      chest: [20, 20, 2, 2.2],
    };
  };
  add('fall', 8, [0, 1, 2, 3].map(fallPose));

  // land 2 (squash)
  add('land', 10, [crouch(1), crouch(0)], false);

  // wall-climb 4: vertical, facing up the wall (wall on the right)
  const climbPose = (k) => {
    // Hand-over-hand: the body hangs away from the wall (on the right); only the paws touch
    // it. Front paws take turns reaching up, hind paws push against it, the tail hangs down.
    const a = [0, 2, 0, -2][k];
    return {
      body: [17, 19, 4, 7.5],
      head: [20, 10],
      headR: [5, 4.5],
      legs: [
        [21, 14, 29, 4 + (a > 0 ? 3 : 0) + (a < 0 ? -1 : 0), false],
        [20, 14, 28, 9 - a, true],
        [18, 24, 28, 27 + a, false],
        [17, 24, 27, 29 - a, true],
      ],
      tail: [
        [14, 25],
        [11, 29],
        [7, 30 - (k % 2)],
      ],
      eyes: 'up',
      ears: 'perk',
      chest: [0, 0, 0.1, 0.1],
    };
  };
  add('climb', 8, [0, 1, 2, 3].map(climbPose));

  // pounce 4: butt-wiggle crouch, leap, stretch, land
  add(
    'pounce',
    8,
    [
      {
        ...crouch(1),
        body: [14, 23, 8.5, 3.8],
        tail: [
          [6, 22],
          [3, 20],
          [1, 20],
        ],
      },
      {
        ...crouch(1),
        body: [14, 23, 8.5, 3.8],
        tail: [
          [6, 22],
          [3, 21],
          [1, 22],
        ],
      },
      rise(0),
      crouch(0),
    ],
    false,
  );

  // stretch 4: front down, rear up (downward cat)
  const stretchPose = (k) => {
    const d = [0, 1, 2, 1][k];
    return {
      body: [15, 22 + d * 0.5, 8.5 + d * 0.3, 3.8],
      head: [24 + d, 17 + d * 1.5],
      legs: [
        [10, 23, 9, G, true],
        [19, 24 + d, 21 + d, G, true],
        [12, 23, 12, G, false],
        [21, 24 + d, 24 + d * 1.2, G, false],
      ],
      tail: [
        [7, 20 - d * 0.5],
        [4, 16],
        [5, 11 - d],
      ],
      eyes: d >= 2 ? 'closed' : 'half',
      mouth: d >= 2 ? 'open' : 'smile',
      chest: [21, 24, 2, 2],
    };
  };
  add('stretch', 4, [0, 1, 2, 3].map(stretchPose), false);

  // dizzy 3: wobbling stand with swirly eyes
  add('dizzy', 6, [
    stand({ eyes: 'dizzy', head: [-1, 0], ears: 'flat', mouth: 'open' }),
    stand({ eyes: 'dizzy', head: [0, 1], ears: 'flat', mouth: 'open' }),
    stand({ eyes: 'dizzy', head: [1, 0], ears: 'flat', mouth: 'open' }),
  ]);

  // picked-up 3: dangling from the scruff, legs hanging
  const heldPose = (k) => {
    const s = [0, 1, -1][k];
    return {
      body: [16, 19, 4.6, 7],
      head: [16, 8],
      headR: [5.5, 4.5],
      legs: [
        [14, 13, 12 + s, 18, true],
        [18, 13, 20 - s, 18, true],
        [14, 24, 13 + s, 29, false],
        [18, 24, 19 + s, 29, false],
      ],
      tail: [
        [16, 25],
        [15 - s, 29],
        [17 + s, 31],
      ],
      eyes: k === 2 ? 'blink' : 'wide',
      ears: 'flat',
      mouth: 'smile',
      chest: [16, 15, 2.4, 3],
    };
  };
  add('held', 4, [0, 1, 2].map(heldPose));

  // eat 4: head down at the bowl, chewing
  const eatPose = (k) => ({
    ...stand({ legs: standLegs([0, 1, 0, 1]) }),
    head: [24, 22 + (k % 2)],
    eyes: 'closed',
    mouth: k % 2 ? 'open' : 'smile',
    ears: 'up',
  });
  add('eat', 4, [0, 1, 2, 3].map(eatPose));
}

// =============================================================================================
// Bird: round body, head with beak, a wing that folds / flaps, thin legs.
/**
 * @typedef {{ bob?: number, head?: [number, number], eyes?: string, wing?: 'fold'|'up'|'down'|'out',
 *   legs?: 'stand'|'hop'|'hide'|'dangle', fluff?: number, beak?: 'shut'|'open', tilt?: number }} BirdPose
 */
function drawBird(p) {
  const g = new Grid();
  const bob = p.bob ?? 0;
  const fluff = p.fluff ?? 0;
  const bx = 15;
  const by = 25 + bob + fluff * 0.5;
  const [hx, hy] = p.head ?? [20, 20 + bob];
  // tail wedge
  g.tri([bx - 3, by - 1], [bx - 9, by - 4], [bx - 8, by - 1], 't', 'tail');
  g.tri([bx - 3, by], [bx - 9, by - 2], [bx - 8, by + 1], 't', 'tail');
  // legs
  const legs = p.legs ?? 'stand';
  if (legs !== 'hide') {
    const ly = legs === 'hop' ? 29 : 30;
    const dang = legs === 'dangle' ? 1 : 0;
    g.line(
      [
        [bx - 1, by + 3],
        [bx - 1 - dang, ly],
      ],
      0.5,
      'f',
      'leg',
    );
    g.line(
      [
        [bx + 1.5, by + 3],
        [bx + 1.5 + dang, ly],
      ],
      0.5,
      'f',
      'leg',
    );
    if (legs !== 'dangle') {
      g.set(bx, ly, 'f');
      g.set(bx + 2.5, ly, 'f');
    }
  }
  g.ellipse(bx, by, 5 + fluff * 0.6, 4 + fluff * 0.4, 'b', 'body');
  g.ellipse(bx + 1.5, by + 1.3, 3, 2.3, 'l', 'belly');
  g.ellipse(hx, hy, 3.4, 3.2, 'q', 'head');
  // beak
  const open = p.beak === 'open';
  g.tri(
    [hx + 2.6, hy - 0.4],
    [hx + 5, hy + 0.4 - (open ? 0.6 : 0)],
    [hx + 2.6, hy + 0.9],
    'n',
    'beak',
  );
  if (open) g.tri([hx + 2.6, hy + 1.1], [hx + 4.5, hy + 1.6], [hx + 2.6, hy + 1.8], 'n', 'beak');
  // wing
  const wing = p.wing ?? 'fold';
  if (wing === 'fold') g.ellipse(bx - 0.5, by - 0.5, 3.6, 2.2, 'k', 'wing');
  else if (wing === 'up') g.tri([bx - 3, by - 1], [bx + 2, by - 1], [bx - 3, by - 9], 'k', 'wing');
  else if (wing === 'down') g.tri([bx - 3, by], [bx + 2, by], [bx - 1, by + 6], 'k', 'wing');
  else g.tri([bx - 3, by - 1], [bx + 1, by - 1], [bx - 8, by - 6], 'k', 'wing');
  // wing feather line
  g.paint((x, y, part) => (part === 'wing' && (x + y) % 3 === 0 ? 'd' : null), 'k');
  // eye + cheek
  const eyes = p.eyes ?? 'open';
  const ex = Math.round(hx + 0.6);
  const ey = Math.round(hy - 0.8);
  if (eyes === 'closed' || eyes === 'blink') {
    g.set(ex - 1, ey + 1, 'o');
    g.set(ex, ey + 1, 'o');
  } else if (eyes === 'dizzy') {
    g.set(ex, ey, 'e');
    g.set(ex - 1, ey + 1, 'e');
    g.set(ex + 1, ey + 1, 'e');
  } else {
    g.set(ex, ey, 'e');
    g.set(ex, ey + 1, 'e');
    if (eyes === 'wide') g.set(ex + 1, ey, 'e');
  }
  g.set(ex - 1, ey + 2, 'm');
  g.outline();
  return g.rows();
}

function defineBird() {
  DRAW = drawBird;
  add('idle', 3, [{}, { bob: 0 }, { eyes: 'blink' }, { head: [20, 19] }]);
  add('walk', 8, [
    { bob: -1, legs: 'hop' },
    { bob: -2, legs: 'hop', wing: 'fold' },
    { bob: 0 },
    { bob: -1, legs: 'hop' },
    { bob: -2, legs: 'hop' },
    { bob: 0 },
  ]);
  add('run', 12, [
    { bob: -2, legs: 'hop', wing: 'up' },
    { bob: -3, legs: 'hop', wing: 'down' },
    { bob: -1, wing: 'up' },
    { bob: -2, legs: 'hop', wing: 'down' },
    { bob: -3, legs: 'hop', wing: 'up' },
    { bob: 0, wing: 'down' },
  ]);
  add('sit', 2, [
    { fluff: 2, legs: 'hide', bob: 2 },
    { fluff: 2.4, legs: 'hide', bob: 2, eyes: 'blink' },
  ]);
  add(
    'sleep',
    2,
    [0, 1, 2, 3].map((k) => ({
      fluff: 2.5 + (k % 2) * 0.4,
      legs: 'hide',
      bob: 2,
      head: [17.5, 21.5],
      eyes: 'closed',
    })),
  );
  add(
    'groom',
    6,
    [0, 1, 2, 3, 4, 5].map((k) => ({
      head: k % 2 ? [15, 21] : [16, 21],
      eyes: 'closed',
      beak: k % 3 ? 'shut' : 'open',
    })),
  );
  add('look', 2, [{}, { head: [19, 20], eyes: 'wide' }, { head: [20, 19], eyes: 'open' }, {}]);
  add(
    'jump',
    10,
    [
      { bob: 1 },
      { bob: 1, wing: 'out' },
      { wing: 'up', legs: 'dangle' },
      { wing: 'down', legs: 'dangle' },
      { wing: 'up', legs: 'dangle' },
      { wing: 'down', legs: 'dangle' },
    ],
    false,
  );
  add('fall', 10, [
    { wing: 'up', legs: 'dangle', eyes: 'wide' },
    { wing: 'out', legs: 'dangle' },
    { wing: 'down', legs: 'dangle' },
    { wing: 'out', legs: 'dangle' },
  ]);
  add('land', 10, [{ wing: 'out', bob: 1 }, {}], false);
  addCling('bird');
  add(
    'pounce',
    8,
    [{ head: [21, 23], beak: 'open' }, { head: [22, 26], beak: 'shut' }, { head: [21, 23] }, {}],
    false,
  );
  add(
    'stretch',
    4,
    [
      { wing: 'out' },
      { wing: 'out', eyes: 'closed' },
      { wing: 'up', eyes: 'closed', beak: 'open' },
      {},
    ],
    false,
  );
  add('dizzy', 6, [
    { eyes: 'dizzy', head: [19, 20] },
    { eyes: 'dizzy', head: [20, 21] },
    { eyes: 'dizzy', head: [21, 20] },
  ]);
  add('held', 6, [
    { wing: 'up', legs: 'dangle', eyes: 'wide' },
    { wing: 'down', legs: 'dangle', eyes: 'wide' },
    { wing: 'out', legs: 'dangle', eyes: 'blink' },
  ]);
  add('eat', 6, [
    { head: [22, 26] },
    { head: [22, 27], beak: 'open' },
    { head: [22, 26] },
    { head: [21, 24] },
  ]);
}

// =============================================================================================
// Snake: a thick wavy body along the ground, a round head with a flicking tongue.
function snakePath(phase, amp, x0 = 4, x1 = 22, y = 28) {
  const pts = [];
  for (let x = x0; x <= x1; x += 1)
    pts.push([x, y - Math.sin((x - x0) * 0.55 + phase) * amp * Math.min(1, (x - x0) / 6)]);
  return pts;
}
/** @typedef {{ path: number[][], head: [number, number], eyes?: string, tongue?: number, lift?: boolean }} SnakePose */
function drawSnake(p) {
  const g = new Grid();
  const pts = p.path;
  // tail tapers: thin first quarter
  const q = Math.max(2, Math.floor(pts.length * 0.25));
  g.line(pts.slice(0, q + 1), 0.6, 'b', 'body');
  g.line(pts.slice(q), 1.5, 'b', 'body', (n) => (n % 5 < 1.5 ? 's' : 'b'));
  // belly shade on the lower half of the body
  g.paint((x, y, part) => (part === 'body' && g.get(x, y + 1) === '.' ? 'd' : null), 'b');
  const [hx, hy] = p.head;
  g.ellipse(hx, hy, 3, 2.4, 'b', 'head');
  g.ellipse(hx + 0.5, hy + 1.2, 2, 1, 'd', 'head');
  const eyes = p.eyes ?? 'open';
  const ex = Math.round(hx + 1);
  const ey = Math.round(hy - 1);
  if (eyes === 'closed') {
    g.set(ex, ey + 1, 'o');
    g.set(ex - 1, ey + 1, 'o');
  } else if (eyes === 'dizzy') {
    g.set(ex, ey, 'e');
    g.set(ex - 1, ey + 1, 'e');
    g.set(ex + 1, ey + 1, 'e');
  } else {
    g.set(ex, ey, 'e');
    g.set(ex, ey + 1, 'e');
    if (eyes === 'wide') g.set(ex - 1, ey, 'e');
    g.set(ex, ey, 'w');
  }
  g.set(ex - 2, ey + 2, 'c');
  if (p.tongue) {
    const tx = Math.round(hx + 3);
    const ty = Math.round(hy + 0.5);
    for (let i = 0; i < p.tongue; i++) g.set(tx + i, ty, 'm');
    g.set(tx + p.tongue, ty - 1, 'm');
    g.set(tx + p.tongue, ty + 1, 'm');
  }
  g.outline();
  return g.rows();
}
const spiral = (cx, cy, r0, r1, turns, start = 0) => {
  const pts = [];
  const n = Math.round(turns * 28);
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const a = start + t * turns * Math.PI * 2;
    const r = r1 + (r0 - r1) * t;
    pts.push([cx + Math.cos(a) * r * 1.5, cy + Math.sin(a) * r * 0.7]);
  }
  return pts;
};
function defineSnake() {
  DRAW = drawSnake;
  const walk = (ph, amp, tongue = 0) => {
    const path = snakePath(ph, amp);
    const end = path[path.length - 1];
    return { path, head: [end[0] + 2.5, end[1] - 1.2], tongue };
  };
  add('idle', 3, [walk(0, 1.2), walk(0.2, 1.3, 2), walk(0.2, 1.3, 3), walk(0, 1.2)]);
  add(
    'walk',
    8,
    [0, 1, 2, 3, 4, 5].map((k) => walk(k * 1.05, 1.6)),
  );
  add(
    'run',
    14,
    [0, 1, 2, 3, 4, 5].map((k) => walk(k * 1.05, 2.2)),
  );
  const raised = (sway, tongue = 0, eyes = 'open') => {
    const base = spiral(13, 27.5, 4.5, 2, 1.1, Math.PI);
    const neck = [
      [base[base.length - 1][0], base[base.length - 1][1]],
      [17 + sway, 24],
      [18 + sway, 20],
    ];
    return { path: [...base, ...neck], head: [19.5 + sway, 17.5], tongue, eyes };
  };
  add('sit', 2, [raised(0), raised(0.5, 2)]);
  add(
    'sleep',
    2,
    [0, 1, 2, 3].map((k) => ({
      path: spiral(15, 27.5, 6, 1.5, 1.6 + (k % 2) * 0.05),
      head: [18, 25 + (k % 2) * 0.3],
      eyes: 'closed',
    })),
  );
  add('groom', 4, [raised(-0.5), raised(0, 3), raised(0.5), raised(0, 2)]);
  add('look', 2, [raised(0), raised(-1, 0, 'wide'), raised(1), raised(0, 2)]);
  const spring = (k) => ({ path: snakePath(k, 2.8, 6, 20, 27), head: [23, 23], eyes: 'wide' });
  const fly = (k) => {
    const path = [];
    for (let i = 0; i <= 14; i++) path.push([6 + i, 26 - i * 0.6 + Math.sin(i * 0.8 + k) * 1.2]);
    return { path, head: [23, 16.5], eyes: 'wide' };
  };
  add('jump', 8, [spring(0), spring(0.6), fly(0), fly(1), fly(2), fly(3)], false);
  const dangle = (k) => {
    const path = [];
    for (let i = 0; i <= 18; i++) path.push([16 + Math.sin(i * 0.5 + k) * 2, 30 - i]);
    return { path, head: [16, 9.5], eyes: 'wide', tongue: k % 2 ? 2 : 0 };
  };
  add('fall', 8, [0, 1, 2, 3].map(dangle));
  add('land', 10, [walk(0, 0.4), walk(0, 1)], false);
  add('climb', 8, [0, 1, 2, 3].map(dangle));
  add(
    'pounce',
    8,
    [spring(0), spring(0.4), { ...walk(0, 0.5), head: [26, 26.5], tongue: 2 }, walk(0, 1.2)],
    false,
  );
  add('stretch', 3, [walk(0, 0.8), walk(0, 0.4), walk(0, 0.2, 3), walk(0, 1)], false);
  add(
    'dizzy',
    6,
    [0, 1, 2].map((k) => ({ ...walk(k * 2, 2), eyes: 'dizzy' })),
  );
  add(
    'held',
    4,
    [0, 1, 2].map((k) => ({ ...dangle(k * 1.3), tongue: k === 1 ? 3 : 0 })),
  );
  add('eat', 4, [
    walk(0, 1),
    { ...walk(0, 1), head: [25.5, 27.5] },
    { ...walk(0, 1), head: [25.5, 27.5], tongue: 2 },
    walk(0, 1),
  ]);
}

// ---------------------------------------------------------------------------------------------
// Ghost: a floating sheet with a wavy hem. Letters: o b d l e w m (blush) k (mouth inside)
function drawGhost(p) {
  const g = new Grid();
  const { cx = 16, top = 9, h = 17, w = 7, wave = 0, lean = 0 } = p;
  const bottom = top + h;
  // Head dome + body; the body leans with movement.
  g.ellipse(cx, top + w * 0.95, w, w, 'b', 'body');
  for (let y = Math.round(top + w); y <= bottom - 2; y++) {
    const t = (y - top - w) / Math.max(1, bottom - top - w);
    const half = w + t * 1.2;
    const sx = cx - lean * t * 3;
    g.rect(sx - half, y, sx + half, y, 'b', 'body');
  }
  // Wavy hem: scallops that move with `wave`.
  const hx = cx - lean * 3;
  for (let x = Math.round(hx - w - 1); x <= Math.round(hx + w + 1); x++) {
    const d = Math.sin((x - hx) * 1.1 + wave) * 1.2;
    for (let y = bottom - 2; y <= bottom + d; y++) g.set(x, y, 'b', 'body');
  }
  // Little arms
  if (p.arms !== 'none') {
    const up = p.arms === 'up' ? -4 : p.arms === 'wave' ? -2 : 1;
    g.line(
      [
        [cx - w + 0.5, top + w + 3],
        [cx - w - 2.5, top + w + 3 + up],
      ],
      0.8,
      'b',
      'arm',
    );
    g.line(
      [
        [cx + w - 0.5, top + w + 3],
        [cx + w + 2.5, top + w + 3 + (p.arms === 'wave' ? 1 : up)],
      ],
      0.8,
      'b',
      'arm',
    );
  }
  // Shade on the back side, highlight on the head.
  g.paint((x, y, part) => (part === 'body' && x <= cx - w * 0.45 && y > top + w ? 'd' : null), 'b');
  g.set(cx + 2, top + 2, 'l');
  g.set(cx + 3, top + 3, 'l');
  // Face (faces right)
  const ey = Math.round(top + w - 0.5);
  const e1 = Math.round(cx + 0.5);
  const e2 = Math.round(cx + 4);
  const eyes = p.eyes ?? 'open';
  for (const ex of [e1, e2]) {
    if (eyes === 'closed' || eyes === 'blink') {
      g.set(ex - 1, ey + 1, 'e');
      g.set(ex, ey + 1, 'e');
    } else if (eyes === 'dizzy') {
      g.set(ex - 1, ey, 'e');
      g.set(ex, ey + 1, 'e');
      g.set(ex - 1, ey + 1, 'e');
      g.set(ex, ey, 'e');
    } else {
      const ox = eyes === 'left' ? -1 : 0;
      const oy = eyes === 'up' ? -1 : 0;
      g.set(ex + ox, ey + oy, 'e');
      g.set(ex + ox, ey + 1 + oy, 'e');
      if (eyes === 'wide') {
        g.set(ex - 1 + ox, ey + oy, 'e');
        g.set(ex - 1 + ox, ey + 1 + oy, 'e');
        g.set(ex - 1 + ox, ey + oy, 'w');
      }
    }
  }
  const mouth = p.mouth ?? 'smile';
  const mx = Math.round(cx + 2.2);
  if (mouth === 'open' || mouth === 'boo') {
    g.rect(mx, ey + 3, mx + 1, ey + (mouth === 'boo' ? 5 : 4), 'k', 'mouth');
  } else {
    g.set(mx, ey + 3, 'e');
    g.set(mx + 1, ey + 3, 'e');
  }
  g.set(e1 - 2, ey + 2, 'm');
  g.set(e2 + 1, ey + 2, 'm');
  g.outline();
  return g.rows();
}

function defineGhost() {
  DRAW = drawGhost;
  const f = (o = {}) => o;
  add(
    'idle',
    4,
    [0, 1, 2, 3].map((k) =>
      f({ top: 9 + [0, -1, -1.5, -1][k], wave: k * 0.8, eyes: k === 2 ? 'blink' : 'open' }),
    ),
  );
  add(
    'walk',
    8,
    [0, 1, 2, 3, 4, 5].map((k) => f({ top: 9 - (k % 3 === 1 ? 1 : 0), wave: k * 1.05, lean: 0.4 })),
  );
  add(
    'run',
    12,
    [0, 1, 2, 3, 4, 5].map((k) =>
      f({ top: 9, wave: k * 1.05, lean: 1, arms: 'none', eyes: 'wide' }),
    ),
  );
  add('sit', 2, [f({ top: 12, h: 15, wave: 0 }), f({ top: 12, h: 15, wave: 0.6 })]);
  add(
    'sleep',
    2,
    [0, 1, 2, 3].map((k) =>
      f({ top: 15 + (k % 2) * 0.5, h: 12, w: 7.5, wave: k * 0.4, eyes: 'closed', arms: 'none' }),
    ),
  );
  add(
    'groom',
    4,
    [0, 1, 2, 3].map((k) => f({ top: 11, h: 16, arms: k % 2 ? 'wave' : 'down', wave: k })),
  );
  add('look', 2, [
    f({ top: 10 }),
    f({ top: 10, eyes: 'left' }),
    f({ top: 10, eyes: 'up' }),
    f({ top: 10, eyes: 'wide' }),
  ]);
  add(
    'stretch',
    3,
    [
      f({ top: 12, h: 15 }),
      f({ top: 6, h: 20, arms: 'up' }),
      f({ top: 5, h: 21, arms: 'up', eyes: 'closed' }),
      f({ top: 9 }),
    ],
    false,
  );
  add(
    'pounce',
    8,
    [
      f({ top: 13, h: 14, eyes: 'wide' }),
      f({ top: 14, h: 13, eyes: 'wide' }),
      f({ top: 7, h: 19, arms: 'up', mouth: 'boo', lean: 0.8 }),
      f({ top: 9 }),
    ],
    false,
  );
  add(
    'jump',
    8,
    [
      f({ top: 13, h: 14 }),
      f({ top: 14, h: 13 }),
      f({ top: 6, h: 20, arms: 'up', eyes: 'wide' }),
      f({ top: 6, h: 20, arms: 'up', eyes: 'wide', wave: 1 }),
      f({ top: 8, h: 18, arms: 'wave' }),
      f({ top: 8, h: 18, arms: 'wave', wave: 1 }),
    ],
    false,
  );
  add(
    'fall',
    8,
    [0, 1, 2, 3].map((k) =>
      f({ top: 7, h: 19, arms: 'up', eyes: 'wide', mouth: 'open', wave: k * 1.4 }),
    ),
  );
  add('land', 10, [f({ top: 13, h: 14 }), f({ top: 9 })], false);
  add(
    'climb',
    8,
    [0, 1, 2, 3].map((k) => f({ top: 7, h: 19, arms: k % 2 ? 'up' : 'wave', wave: k })),
  );
  add(
    'dizzy',
    6,
    [0, 1, 2].map((k) => f({ top: 10, eyes: 'dizzy', wave: k * 2, lean: k === 1 ? 0.3 : -0.3 })),
  );
  add(
    'held',
    4,
    [0, 1, 2].map((k) =>
      f({
        top: 6,
        h: 19,
        arms: 'up',
        eyes: k === 1 ? 'wide' : 'open',
        mouth: 'open',
        wave: k * 1.5,
      }),
    ),
  );
  add('eat', 4, [
    f({ top: 10 }),
    f({ top: 11, mouth: 'open' }),
    f({ top: 11 }),
    f({ top: 10, mouth: 'open' }),
  ]);
}

// ---------------------------------------------------------------------------------------------
// Turtle: shell dome with a head and four stubby legs. Letters: o b (skin) d (skin shade)
// k (shell) q (shell plates) s (shell rim) e w m l (belly)
function drawTurtle(p) {
  const g = new Grid();
  const { bob = 0, head = 'out', legs = 0, eyes = 'open', tilt = 0, flip = false } = p;
  const by = 22 + bob;
  const cx = 15;
  const legY = flip ? by - 9 : 28;
  // legs (far ones first)
  if (!p.hide) {
    for (const [lx, far, ph] of [
      [10, true, 0],
      [19, true, 1],
      [12, false, 1],
      [21, false, 0],
    ]) {
      const step = legs ? Math.sin(legs + ph * Math.PI) * 1.2 : 0;
      g.line(
        [
          [lx + step * 0.3, by + 3],
          [lx + step, legY],
        ],
        1.1,
        far ? 'd' : 'b',
        'leg',
      );
    }
  }
  // head + neck
  if (head !== 'in') {
    const hx = head === 'up' ? 25 : head === 'long' ? 27 : 25.5;
    const hy = head === 'up' ? by - 6 : by - 2 + (head === 'down' ? 3 : 0);
    g.line(
      [
        [21, by],
        [hx - 1.5, hy + 1],
      ],
      1.6,
      'b',
      'neck',
    );
    g.ellipse(hx, hy, 3, 2.4, 'b', 'head');
    const ey = Math.round(hy - 0.8);
    const ex = Math.round(hx + 0.8);
    if (eyes === 'closed') {
      g.set(ex, ey + 1, 'e');
      g.set(ex + 1, ey + 1, 'e');
    } else {
      g.set(ex, ey, 'e');
      g.set(ex, ey + 1, 'e');
      if (eyes === 'wide') g.set(ex - 1, ey, 'w');
      if (eyes === 'dizzy') g.set(ex + 1, ey + 1, 'e');
    }
    g.set(Math.round(hx + 2), Math.round(hy + 1), p.mouth === 'open' ? 'm' : 'o');
  }
  // tail
  g.tri([7, by + 1], [4, by + 2.5], [7, by + 3], 'b', 'tail');
  // shell
  const sy = by - 3 + tilt;
  g.ellipse(cx, sy, 9, 6.5, 'k', 'shell');
  g.rect(cx - 9, sy + 2, cx + 9, by + 2, 'k', 'shell');
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) if (y > by + 2 && g.part[y][x] === 'shell') g.c[y][x] = '.';
  g.rect(cx - 9.5, by + 1, cx + 9.5, by + 2, 's', 'rim');
  // plates
  for (const [px, py] of [
    [cx - 4, sy - 1],
    [cx + 1, sy - 2],
    [cx + 5, sy + 1],
    [cx - 1, sy + 2],
  ])
    g.ellipse(px, py, 1.6, 1.2, 'q', 'plate');
  g.set(cx + 3, sy - 4, 'l');
  g.set(cx + 4, sy - 4, 'l');
  if (flip) {
    // Upside down (held/dizzy): show the belly.
    g.paint((x, y, part) => (part === 'shell' || part === 'plate' ? 'l' : null), 'kq');
  }
  g.outline();
  return g.rows();
}

function defineTurtle() {
  DRAW = drawTurtle;
  add('idle', 3, [{}, { bob: 0 }, { eyes: 'closed' }, {}]);
  add(
    'walk',
    5,
    [0, 1, 2, 3, 4, 5].map((k) => ({ legs: k * 1.05, bob: k % 3 === 0 ? -0.4 : 0 })),
  );
  add(
    'run',
    9,
    [0, 1, 2, 3, 4, 5].map((k) => ({ legs: k * 1.05, head: 'long', bob: k % 2 ? -0.5 : 0 })),
  );
  add('sit', 2, [{ head: 'up' }, { head: 'up', eyes: 'closed' }]);
  add(
    'sleep',
    2,
    [0, 1, 2, 3].map((k) => ({ head: 'in', hide: true, bob: 2 + (k % 2) * 0.3 })),
  );
  add('groom', 3, [
    { head: 'down' },
    { head: 'down', mouth: 'open' },
    { head: 'out' },
    { head: 'down' },
  ]);
  add('look', 2, [{ head: 'up' }, { head: 'long', eyes: 'wide' }, { head: 'up' }, {}]);
  add(
    'stretch',
    3,
    [{ head: 'long' }, { head: 'long', mouth: 'open' }, { head: 'up', eyes: 'closed' }, {}],
    false,
  );
  add(
    'pounce',
    8,
    [
      { head: 'in', hide: true, bob: 1 },
      { head: 'long', eyes: 'wide' },
      { head: 'long', mouth: 'open' },
      {},
    ],
    false,
  );
  add(
    'jump',
    8,
    [
      { bob: 1 },
      { bob: 1.5 },
      { legs: 1, eyes: 'wide' },
      { legs: 2, eyes: 'wide' },
      { legs: 1 },
      { legs: 2 },
    ],
    false,
  );
  add(
    'fall',
    8,
    [0, 1, 2, 3].map((k) => ({ legs: k * 1.6, eyes: 'wide', mouth: 'open' })),
  );
  add('land', 10, [{ bob: 1.5 }, {}], false);
  add(
    'climb',
    6,
    [0, 1, 2, 3].map((k) => ({ legs: k * 1.6, head: 'up' })),
  );
  add(
    'dizzy',
    6,
    [0, 1, 2].map((k) => ({ eyes: 'dizzy', tilt: k - 1 })),
  );
  add(
    'held',
    4,
    [0, 1, 2].map((k) => ({
      head: k === 1 ? 'in' : 'out',
      legs: k * 2,
      eyes: 'wide',
      mouth: k === 2 ? 'open' : 'smile',
    })),
  );
  add('eat', 4, [
    { head: 'down' },
    { head: 'down', mouth: 'open' },
    { head: 'down' },
    { head: 'down', mouth: 'open' },
  ]);
}

// ---------------------------------------------------------------------------------------------
// Penguin: upright egg body, white belly, flippers, orange feet and beak.
// Letters: o b (back) d (back shade) l (belly) n (beak) f (feet) e w m (blush) q (head patch)
function drawPenguin(p) {
  const g = new Grid();
  const { bob = 0, lean = 0, flip = 'down', feet = 0, eyes = 'open', beak = 'shut', low = 0 } = p;
  const cx = 16 + lean;
  const by = 21 + bob + low;
  const ry = 8 - low * 0.6;
  // feet
  if (!p.noFeet) {
    const f1 = feet ? Math.sin(feet) * 1.5 : 0;
    g.rect(cx - 3 + f1, 29, cx - 1 + f1, 29, 'f', 'feet');
    g.rect(cx + 1 - f1, 29, cx + 3 - f1, 29, 'f', 'feet');
  }
  g.ellipse(cx, by, 6, ry, 'b', 'body');
  g.ellipse(cx + 1.2, by + 1.2, 4, ry - 1.8, 'l', 'belly');
  // head
  const hx = cx + 1 + lean * 0.5;
  const hy = by - ry + 2;
  g.ellipse(hx, hy, 4.6, 4, 'b', 'head');
  g.ellipse(hx + 1.8, hy + 0.6, 2.3, 2.3, 'l', 'face');
  // flippers
  const fy = by - 2;
  if (flip === 'up') g.tri([cx - 5, fy], [cx - 3, fy + 2], [cx - 9, fy - 5], 'd', 'flip');
  else if (flip === 'out') g.tri([cx - 5, fy], [cx - 4, fy + 3], [cx - 10, fy + 2], 'd', 'flip');
  else g.tri([cx - 5.5, fy - 1], [cx - 3.5, fy], [cx - 6.5, fy + 6], 'd', 'flip');
  // beak
  const bx = hx + 4;
  g.tri([bx - 0.5, hy], [bx + 2.5, hy + 0.7], [bx - 0.5, hy + 1.4], 'n', 'beak');
  if (beak === 'open') g.set(bx + 1, hy + 1.6, 'n');
  // eye
  const ex = Math.round(hx + 1.5);
  const ey = Math.round(hy - 0.5);
  if (eyes === 'closed' || eyes === 'blink') {
    g.set(ex - 1, ey + 1, 'e');
    g.set(ex, ey + 1, 'e');
  } else if (eyes === 'dizzy') {
    g.set(ex, ey, 'e');
    g.set(ex - 1, ey + 1, 'e');
    g.set(ex, ey + 1, 'w');
  } else {
    g.set(ex, ey, 'e');
    g.set(ex, ey + 1, 'e');
    if (eyes === 'wide') g.set(ex - 1, ey, 'w');
  }
  g.set(ex + 1, ey + 2, 'm');
  g.paint((x, y, part) => (part === 'body' && x < cx - 2 && y > by ? 'd' : null), 'b');
  g.outline();
  return g.rows();
}

function definePenguin() {
  DRAW = drawPenguin;
  add('idle', 3, [{}, { bob: -0.5 }, { eyes: 'blink' }, { bob: -0.5 }]);
  add(
    'walk',
    7,
    [0, 1, 2, 3, 4, 5].map((k) => ({
      lean: k % 2 ? 0.7 : -0.7,
      feet: k * 1.05,
      flip: k % 2 ? 'out' : 'down',
    })),
  );
  add(
    'run',
    12,
    [0, 1, 2, 3, 4, 5].map((k) => ({
      lean: k % 2 ? 1 : -0.4,
      feet: k * 1.05,
      flip: 'up',
      eyes: 'wide',
    })),
  );
  add('sit', 2, [{ low: 2 }, { low: 2, eyes: 'blink' }]);
  add(
    'sleep',
    2,
    [0, 1, 2, 3].map((k) => ({ low: 3 + (k % 2) * 0.3, eyes: 'closed', noFeet: true })),
  );
  add('groom', 4, [{ flip: 'up' }, { flip: 'out', beak: 'open' }, { flip: 'up' }, {}]);
  add('look', 2, [{}, { eyes: 'wide' }, { lean: 0.5 }, {}]);
  add(
    'stretch',
    3,
    [
      { flip: 'out' },
      { flip: 'up', bob: -1 },
      { flip: 'up', bob: -1, eyes: 'closed', beak: 'open' },
      {},
    ],
    false,
  );
  add('pounce', 8, [{ low: 2 }, { low: 3 }, { flip: 'up', bob: -2, eyes: 'wide' }, {}], false);
  add(
    'jump',
    8,
    [
      { low: 2 },
      { low: 2.5 },
      { flip: 'up', bob: -1, eyes: 'wide' },
      { flip: 'out', bob: -1, eyes: 'wide' },
      { flip: 'up' },
      { flip: 'out' },
    ],
    false,
  );
  add(
    'fall',
    8,
    [0, 1, 2, 3].map((k) => ({ flip: k % 2 ? 'up' : 'out', eyes: 'wide', beak: 'open' })),
  );
  add('land', 10, [{ low: 2 }, {}], false);
  addCling('penguin');
  add(
    'dizzy',
    6,
    [0, 1, 2].map((k) => ({ eyes: 'dizzy', lean: k - 1 })),
  );
  add(
    'held',
    4,
    [0, 1, 2].map((k) => ({
      flip: k % 2 ? 'up' : 'out',
      eyes: 'wide',
      beak: k === 1 ? 'open' : 'shut',
      feet: k,
    })),
  );
  add('eat', 4, [
    { lean: 1 },
    { lean: 1.5, beak: 'open' },
    { lean: 1 },
    { lean: 1.5, beak: 'open' },
  ]);
}

// ---- Fowl: chicken, duck, owl (upright birds that walk) --------------------------------------
let FOWL = 'chicken';
function drawFowl(p) {
  const g = new Grid();
  const { bob = 0, lean = 0, wing = 'down', feet = 0, eyes = 'open', beak = 'shut', low = 0 } = p;
  const owl = FOWL === 'owl';
  const duck = FOWL === 'duck';
  const cx = 15 + lean;
  const by = (duck ? 23 : 22) + bob + low;
  const rx = owl ? 6 : duck ? 7.5 : 6.5;
  const ry = (owl ? 7.5 : duck ? 4.8 : 5.8) - low * 0.5;
  // legs
  if (!p.noFeet) {
    const f1 = feet ? Math.sin(feet) * 1.4 : 0;
    const top = Math.round(by + ry - 1);
    for (const [lx, d] of [
      [cx - 1.5, f1],
      [cx + 1.5, -f1],
    ]) {
      if (!duck) g.rect(lx + d, top, lx + d, 29, 'f', 'feet');
      g.rect(lx + d - (duck ? 1 : 0), 29, lx + d + (duck ? 2 : 1), 29, 'f', 'feet');
    }
  }
  // tail
  if (FOWL === 'chicken')
    g.tri([cx - 5, by - 1], [cx - 9.5, by - 7], [cx - 4, by - 4], 'd', 'tail');
  else if (duck) g.tri([cx - 6, by - 1], [cx - 10, by - 4], [cx - 6.5, by + 1.5], 'd', 'tail');
  else g.tri([cx - 4, by + 4], [cx - 7, by + 7], [cx - 3, by + 6], 'd', 'tail');
  g.ellipse(cx, by, rx, ry, 'b', 'body');
  g.ellipse(cx + 1.5, by + 1.5, rx - 2.5, ry - 2, 'l', 'belly');
  // head
  const hx = owl ? cx + 1 : cx + (duck ? 5 : 4) + lean * 0.4;
  const hy = owl ? by - ry + 1 : by - ry - (duck ? 1.5 : 1);
  const hr = owl ? 5.2 : duck ? 3.6 : 3.4;
  if (duck)
    g.line(
      [
        [cx + 3, by - 2],
        [hx, hy + 1],
      ],
      1.6,
      'b',
      'neck',
    );
  g.ellipse(hx, hy, hr, owl ? 4.4 : hr - 0.2, 'b', 'head');
  if (owl) {
    // ear tufts + facial disk
    g.tri([hx - 4, hy - 3], [hx - 2, hy - 3.5], [hx - 4.5, hy - 7], 'd', 'tuft');
    g.tri([hx + 3, hy - 3.5], [hx + 5, hy - 3], [hx + 5, hy - 7], 'd', 'tuft');
    g.ellipse(hx - 0.8, hy + 0.3, 2.2, 2.2, 'l', 'face');
    g.ellipse(hx + 2.8, hy + 0.3, 2.2, 2.2, 'l', 'face');
  }
  if (FOWL === 'chicken') {
    g.rect(hx - 1, hy - hr - 1, hx + 1, hy - hr, 'k', 'comb');
    g.set(hx, hy - hr - 2, 'k');
    g.set(hx - 2, hy - hr, 'k');
    g.rect(hx + 2, hy + 2, hx + 2, hy + 3, 'k', 'wattle');
  }
  // wing
  const wy = by - 1;
  if (wing === 'up') g.tri([cx - 2, wy], [cx + 3, wy], [cx - 6, wy - 7], 'd', 'wing');
  else if (wing === 'out') g.tri([cx - 2, wy], [cx + 3, wy + 1], [cx - 8, wy - 1], 'd', 'wing');
  else g.ellipse(cx - 1, wy + 0.5, owl ? 3.5 : 4, owl ? 4.5 : 2.6, 'd', 'wing');
  // beak
  if (owl) {
    g.tri([hx + 0.5, hy + 1.6], [hx + 2, hy + 1.6], [hx + 1.2, hy + 3.6], 'n', 'beak');
  } else if (duck) {
    g.rect(hx + 2, hy + 0.5, hx + 5.5, hy + 1.6, 'n', 'beak');
    if (beak === 'open') g.rect(hx + 3, hy + 2.4, hx + 5, hy + 2.4, 'n');
  } else {
    g.tri([hx + 2.5, hy - 0.4], [hx + 5.2, hy + 0.6], [hx + 2.5, hy + 1.5], 'n', 'beak');
    if (beak === 'open') g.set(hx + 4, hy + 1.6, 'n');
  }
  // eyes
  const eyeAt = owl
    ? [
        [Math.round(hx - 0.8), Math.round(hy)],
        [Math.round(hx + 2.8), Math.round(hy)],
      ]
    : [[Math.round(hx + 1.2), Math.round(hy - 0.8)]];
  for (const [ex, ey] of eyeAt) {
    if (eyes === 'closed' || eyes === 'blink') {
      g.set(ex - 1, ey + 1, 'e');
      g.set(ex, ey + 1, 'e');
      if (owl) g.set(ex + 1, ey + 1, 'e');
    } else if (eyes === 'dizzy') {
      g.set(ex, ey, 'e');
      g.set(ex - 1, ey + 1, 'e');
    } else if (owl) {
      g.rect(ex - 1, ey - 1, ex + 1, ey + 1, 'e');
      g.set(ex, ey, 'k');
      g.set(ex - 1, ey - 1, 'w');
    } else {
      g.set(ex, ey, 'e');
      if (eyes === 'wide') g.set(ex - 1, ey, 'w');
    }
  }
  g.paint((x, y, part) => (part === 'body' && x < cx - 2 && y > by ? 'd' : null), 'b');
  g.outline();
  return g.rows();
}

function defineFowl(kind) {
  return () => {
    FOWL = kind;
    DRAW = drawFowl;
    const peck = kind === 'owl' ? {} : { lean: 1.5, bob: 1.5 };
    add('idle', 3, [{}, { bob: -0.3 }, { eyes: 'blink' }, kind === 'owl' ? { lean: 0.4 } : peck]);
    add(
      'walk',
      kind === 'duck' ? 6 : 8,
      [0, 1, 2, 3, 4, 5].map((k) => ({ lean: k % 2 ? 0.6 : -0.4, feet: k * 1.05 })),
    );
    add(
      'run',
      12,
      [0, 1, 2, 3, 4, 5].map((k) => ({
        lean: k % 2 ? 1 : 0,
        feet: k * 1.05,
        wing: k % 2 ? 'up' : 'out',
        eyes: 'wide',
      })),
    );
    add('sit', 2, [
      { low: 2, noFeet: true },
      { low: 2, noFeet: true, eyes: 'blink' },
    ]);
    add(
      'sleep',
      2,
      [0, 1, 2, 3].map((k) => ({ low: 3 + (k % 2) * 0.3, eyes: 'closed', noFeet: true })),
    );
    add('groom', 4, [{ wing: 'out' }, { wing: 'out', lean: -1 }, { wing: 'up' }, {}]);
    add('look', 2, [{}, { eyes: 'wide' }, { lean: 0.6 }, {}]);
    add(
      'stretch',
      3,
      [{ wing: 'out' }, { wing: 'up', bob: -1 }, { wing: 'up', bob: -1, beak: 'open' }, {}],
      false,
    );
    add('pounce', 8, [{ low: 2 }, { low: 3 }, { wing: 'up', bob: -2, eyes: 'wide' }, {}], false);
    add(
      'jump',
      8,
      [
        { low: 2 },
        { low: 2.5 },
        { wing: 'up', bob: -1, eyes: 'wide' },
        { wing: 'out', bob: -1 },
        { wing: 'up' },
        { wing: 'out' },
      ],
      false,
    );
    add(
      'fall',
      10,
      [0, 1, 2, 3].map((k) => ({ wing: k % 2 ? 'up' : 'out', eyes: 'wide', beak: 'open' })),
    );
    add('land', 10, [{ low: 2 }, {}], false);
    addCling(kind);
    add(
      'dizzy',
      6,
      [0, 1, 2].map((k) => ({ eyes: 'dizzy', lean: k - 1 })),
    );
    add(
      'held',
      6,
      [0, 1, 2].map((k) => ({ wing: k % 2 ? 'up' : 'out', eyes: 'wide', beak: 'open', feet: k })),
    );
    add('eat', 5, [
      { lean: 1.5, bob: 2 },
      { lean: 2, bob: 3, beak: 'open' },
      { lean: 1.5, bob: 2 },
      {},
    ]);
  };
}

// ---- Frog --------------------------------------------------------------------------------------
function drawFrog(p) {
  const g = new Grid();
  const { bob = 0, stretch = 0, eyes = 'open', mouth = 'shut', low = 0, legOut = 0 } = p;
  const cx = 15;
  const by = 25 + bob + low - stretch;
  // back leg (folded or kicked out)
  if (legOut)
    g.line(
      [
        [cx - 4, by + 1],
        [cx - 8 - legOut, by + 3 + legOut * 0.4],
        [cx - 10 - legOut, 29],
      ],
      1.3,
      'd',
      'leg',
    );
  else {
    g.ellipse(cx - 5, by + 2, 3.2, 2.6, 'd', 'leg');
    g.rect(cx - 7, 29, cx - 3, 29, 'f', 'foot');
  }
  g.ellipse(cx, by, 7, 4 + stretch * 0.5 - low * 0.3, 'b', 'body');
  g.ellipse(cx + 1.5, by + 1.5, 4.5, 2, 'l', 'belly');
  // front leg
  g.line(
    [
      [cx + 4, by + 1],
      [cx + 5, 29],
    ],
    0.9,
    'b',
    'arm',
  );
  g.rect(cx + 4, 29, cx + 7, 29, 'f', 'foot');
  // eye bumps on top of the head
  const ex = cx + 4;
  const ey = Math.round(by - 4 - stretch * 0.5);
  g.ellipse(ex, ey, 2, 2, 'b', 'bump');
  g.ellipse(ex - 3.5, ey + 0.5, 1.6, 1.6, 'd', 'bump');
  if (eyes === 'closed' || eyes === 'blink') {
    g.rect(ex - 1, ey, ex + 1, ey, 'e');
  } else if (eyes === 'dizzy') {
    g.set(ex, ey, 'e');
    g.set(ex + 1, ey - 1, 'e');
  } else {
    g.rect(ex, ey - 1, ex + 1, ey, 'e');
    g.set(ex, ey - 1, 'w');
  }
  // spots
  g.paint((x, y, part) => (part === 'body' && (x * 7 + y * 3) % 11 === 0 ? 's' : null), 'b');
  // mouth
  if (mouth === 'open') g.rect(cx + 3, by, cx + 7, by + 1, 'm');
  else g.rect(cx + 3, by, cx + 6, by, 'o');
  g.paint((x, y, part) => (part === 'body' && x < cx - 3 && y > by ? 'd' : null), 'b');
  g.outline();
  return g.rows();
}

function defineFrog() {
  DRAW = drawFrog;
  add('idle', 2, [{}, { bob: 0.3 }, { eyes: 'blink' }, { mouth: 'open', bob: -0.3 }]);
  add('walk', 6, [
    {},
    { stretch: 1, legOut: 1 },
    { stretch: 2, legOut: 2 },
    { stretch: 1, legOut: 1 },
  ]);
  add('run', 10, [
    { stretch: 1, legOut: 2 },
    { stretch: 2, legOut: 3 },
    { stretch: 1, legOut: 1 },
    {},
  ]);
  add('sit', 2, [{ low: 1 }, { low: 1, eyes: 'blink' }]);
  add(
    'sleep',
    2,
    [0, 1, 2, 3].map((k) => ({ low: 2 + (k % 2) * 0.3, eyes: 'closed' })),
  );
  add('groom', 4, [{ mouth: 'open' }, {}, { mouth: 'open', bob: -0.5 }, {}]);
  add('look', 2, [{}, { eyes: 'wide', bob: -0.5 }, {}, {}]);
  add(
    'stretch',
    3,
    [{ stretch: 1 }, { stretch: 2, legOut: 2 }, { stretch: 2, legOut: 3, mouth: 'open' }, {}],
    false,
  );
  add('pounce', 8, [{ low: 1.5 }, { low: 2 }, { stretch: 2, legOut: 3 }, {}], false);
  add(
    'jump',
    8,
    [
      { low: 1.5 },
      { low: 2 },
      { stretch: 2, legOut: 3 },
      { stretch: 2, legOut: 2 },
      { stretch: 1, legOut: 2 },
      { legOut: 1 },
    ],
    false,
  );
  add('fall', 8, [
    { stretch: 1, legOut: 2, eyes: 'wide' },
    { stretch: 1, legOut: 3, eyes: 'wide', mouth: 'open' },
  ]);
  add('land', 10, [{ low: 1.5 }, {}], false);
  add('climb', 8, [
    { stretch: 1, legOut: 1 },
    { stretch: 2, legOut: 2 },
  ]);
  add(
    'dizzy',
    6,
    [0, 1, 2].map(() => ({ eyes: 'dizzy' })),
  );
  add('held', 4, [
    { legOut: 3, stretch: 2, eyes: 'wide' },
    { legOut: 2, stretch: 2, mouth: 'open' },
    { legOut: 3, stretch: 2 },
  ]);
  add('eat', 6, [{ mouth: 'open' }, {}, { mouth: 'open', bob: -0.5 }, {}]);
}

// ---- Octopus -----------------------------------------------------------------------------------
// Letters: o b (skin) d (shade) l (suckers / belly) s (spots) e w m (blush) k (mouth)
function drawOctopus(p) {
  const g = new Grid();
  const { bob = 0, phase = 0, squash = 0, eyes = 'open', mouth = 'smile', up = 0, low = 0 } = p;
  const cx = 16;
  const hy = 17 + bob + low + squash * 0.6 - up * 2;
  // Tentacles: five wavy arms from under the mantle; `up` lifts them (held / falling).
  const n = 5;
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    const x0 = cx - 6 + t * 12;
    const far = i % 2 === 1;
    const pts = [];
    for (let k = 0; k <= 5; k++) {
      const f = k / 5;
      const sway = Math.sin(phase * Math.PI * 2 + i * 1.3 + f * 3) * (1 + f * 1.6);
      const spread = (t - 0.5) * f * (8 + up * 4);
      const y = hy + 4 + f * (29 - hy - 4) - up * f * 7 * (1 - Math.abs(t - 0.5));
      pts.push([x0 + spread + sway * (1 - up * 0.5), Math.min(29.5, y)]);
    }
    // Arm tips curl up a little on the ground.
    g.line(pts, far ? 1.0 : 1.2, far ? 'd' : 'b', 'arm');
    const tip = pts[pts.length - 1];
    g.set(tip[0] + (t < 0.5 ? -1 : 1), tip[1] - 1, far ? 'd' : 'b', 'arm');
  }
  // Mantle (head).
  g.ellipse(cx, hy - 2, 7.5 + squash * 0.8, 7 - squash * 0.8 + up * 0.5, 'b', 'head');
  g.paint((x, y, part) => (part === 'head' && y > hy + 2 ? 'd' : null), 'b');
  g.paint(
    (x, y, part) => (part === 'head' && y < hy - 3 && (x * 5 + y * 3) % 13 === 0 ? 's' : null),
    'b',
  );
  // Suckers on the near arms.
  g.paint((x, y, part) => (part === 'arm' && (x + y) % 3 === 0 && y > hy + 6 ? 'l' : null), 'b');
  // Face.
  const ey = Math.round(hy);
  for (const ex of [cx - 3, cx + 2]) {
    if (eyes === 'closed' || eyes === 'blink') g.rect(ex, ey + 1, ex + 1, ey + 1, 'o');
    else if (eyes === 'dizzy') {
      g.set(ex, ey, 'e');
      g.set(ex + 1, ey + 1, 'e');
    } else {
      g.rect(ex, ey - (eyes === 'wide' ? 1 : 0), ex + 1, ey + 1, 'e');
      g.set(ex, ey - (eyes === 'wide' ? 1 : 0), 'w');
    }
  }
  g.set(cx - 5, ey + 2, 'm');
  g.set(cx + 5, ey + 2, 'm');
  if (mouth === 'open') g.rect(cx - 0.5, ey + 2, cx + 0.5, ey + 3, 'k');
  else if (mouth === 'smile') {
    g.set(cx - 1, ey + 2, 'o');
    g.set(cx, ey + 3, 'o');
    g.set(cx + 1, ey + 2, 'o');
  }
  g.outline();
  return g.rows();
}

function defineOctopus() {
  DRAW = drawOctopus;
  const wave = (k, extra = {}) => ({ phase: k / 4, ...extra });
  add(
    'idle',
    3,
    [0, 1, 2, 3].map((k) => wave(k, { bob: k % 2 ? 0.4 : 0, eyes: k === 2 ? 'blink' : 'open' })),
  );
  add(
    'walk',
    7,
    [0, 1, 2, 3].map((k) => wave(k, { bob: k % 2 ? -0.5 : 0 })),
  );
  add(
    'run',
    12,
    [0, 1, 2, 3].map((k) => wave(k, { bob: k % 2 ? -1 : 0, squash: k % 2 ? 0 : 0.6 })),
  );
  add(
    'sit',
    2,
    [0, 1].map((k) => wave(k, { low: 1.5, squash: 0.8 })),
  );
  add(
    'sleep',
    2,
    [0, 1, 2, 3].map((k) =>
      wave(k / 2, { low: 2, squash: 1 + (k % 2) * 0.3, eyes: 'closed', mouth: 'none' }),
    ),
  );
  add(
    'groom',
    4,
    [0, 1, 2, 3].map((k) => wave(k, { mouth: k % 2 ? 'open' : 'smile', up: k % 2 ? 0.4 : 0 })),
  );
  add(
    'look',
    2,
    [0, 1, 2, 3].map((k) => wave(k, { eyes: k === 1 ? 'wide' : 'open', bob: k === 1 ? -0.5 : 0 })),
  );
  add('stretch', 3, [{ squash: 1 }, { up: 0.6 }, { up: 1, mouth: 'open' }, {}], false);
  add('pounce', 8, [{ squash: 1.2 }, { squash: 1.5 }, { up: 1 }, {}], false);
  add(
    'jump',
    8,
    [{ squash: 1.2 }, { squash: 1.5 }, { up: 1 }, { up: 0.8 }, { up: 0.5 }, { up: 0.2 }],
    false,
  );
  add('fall', 8, [
    wave(0, { up: 1, eyes: 'wide' }),
    wave(2, { up: 1, eyes: 'wide', mouth: 'open' }),
  ]);
  add('land', 10, [{ squash: 1.5 }, {}], false);
  addCling('octopus');
  add(
    'dizzy',
    6,
    [0, 1, 2].map((k) => wave(k, { eyes: 'dizzy', mouth: 'open' })),
  );
  add(
    'held',
    4,
    [0, 1, 2].map((k) =>
      wave(k, { up: 1, eyes: k === 1 ? 'wide' : 'open', mouth: k === 1 ? 'open' : 'smile' }),
    ),
  );
  add(
    'eat',
    6,
    [0, 1, 2, 3].map((k) => wave(k, { mouth: k % 2 ? 'open' : 'smile', bob: k % 2 ? -0.5 : 0 })),
  );
}

// ---- Ant family: three ants marching in a row --------------------------------------------------
// Letters: o b (body) d (shade) l (shine) e w f (legs) m (blush) k (crumb they carry)
function drawAnt(g, x, y, step, opts) {
  const { eyes = 'open', crumb = false, up = 0, k = 1 } = opts;
  const Y = y - 2.2 * k; // bodies ride above the ground on their legs
  // legs first: three pairs, alternating with the step
  for (let i = 0; i < 3; i++) {
    const lx = x + (-2.2 + i * 1.6) * k;
    const sw = ((i + step) % 2 === 0 ? 1 : -1) * (up ? 0.3 : 1);
    g.line(
      [
        [lx, Y],
        [lx + sw * 0.6 * k, Y + 1],
        [lx + sw * 1.4 * k, y - up],
      ],
      0.4,
      'f',
      'leg',
    );
  }
  // abdomen, waist, thorax, head (facing right)
  g.ellipse(x - 4.4 * k, Y - 0.6 * k, 2.8 * k, 2.2 * k, 'b', 'abd');
  g.ellipse(x - 0.8 * k, Y - 0.8 * k, 1.5 * k, 1.2 * k, 'b', 'thx');
  g.ellipse(x + 2.4 * k, Y - 1.4 * k, 2.1 * k, 2 * k, 'b', 'head');
  g.set(x - 5.4 * k, Y - 2 * k, 'l');
  g.set(x - 4.6 * k, Y - 2.3 * k, 'l');
  // antennae
  g.line(
    [
      [x + 2.8 * k, Y - 3.2 * k],
      [x + 3.6 * k, Y - 5.2 * k + up * 0.5],
      [x + 5 * k, Y - 5.6 * k + up * 0.5],
    ],
    0.35,
    'f',
    'ant',
  );
  const ex = Math.round(x + 3.2 * k);
  const ey = Math.round(Y - 1.8 * k);
  if (eyes === 'closed') g.rect(ex, ey + 1, ex + 1, ey + 1, 'o');
  else if (eyes === 'dizzy') g.set(ex, ey, 'm');
  else {
    g.rect(ex, ey, ex + 1, ey + 1, 'e');
    g.set(ex, ey, 'w');
  }
  g.set(ex - 1, ey + 2, 'm');
  if (crumb) g.ellipse(x - 1.5 * k, Y - 4.5 * k, 1.8, 1.4, 'k', 'crumb');
}

function drawAnts(p) {
  const g = new Grid();
  const { step = 0, bob = 0, eyes = 'open', gap = 0, up = 0, low = 0, crumb = 0 } = p;
  const base = 30 + low;
  // Mum, dad and the little one, front to back.
  const ants = [
    { x: 26 + gap, k: 0.85 },
    { x: 14.6, k: 0.75 },
    { x: 4.9 - gap, k: 0.62 },
  ];
  ants.forEach(({ x, k }, i) => {
    const b = (i + step) % 2 ? bob : 0;
    drawAnt(g, x, base + b - up * (1 - i * 0.2), step + i, {
      eyes,
      crumb: i === crumb,
      up: up ? 1 : 0,
      k,
    });
  });
  g.paint((x, y, part) => (part === 'abd' && y > base - 3 ? 'd' : null), 'b');
  g.outline();
  return g.rows();
}

function defineAnts() {
  DRAW = drawAnts;
  const march = (k, e = {}) => ({ step: k, bob: -0.6, ...e });
  add('idle', 3, [{}, { eyes: 'closed' }, {}, { step: 1 }]);
  add(
    'walk',
    8,
    [0, 1, 2, 3].map((k) => march(k)),
  );
  add(
    'run',
    14,
    [0, 1, 2, 3].map((k) => march(k, { bob: -1 })),
  );
  add('sit', 2, [
    { low: 0.5, gap: -1 },
    { low: 0.5, gap: -1, step: 1 },
  ]);
  add(
    'sleep',
    2,
    [0, 1, 2, 3].map((k) => ({ eyes: 'closed', gap: -1, bob: k % 2 ? 0.3 : 0 })),
  );
  add('groom', 4, [{ step: 1 }, {}, { step: 1, crumb: -1 }, {}]);
  add('look', 2, [{}, { up: 0.5 }, {}, {}]);
  add('stretch', 3, [{ gap: 1 }, { gap: 1.5 }, { gap: 1 }, {}], false);
  add('pounce', 8, [{ low: 0.5 }, { up: 2 }, { up: 1 }, {}], false);
  add('jump', 8, [{ low: 0.5 }, { up: 2 }, { up: 3 }, { up: 3 }, { up: 2 }, { up: 1 }], false);
  add('fall', 8, [
    { up: 2, eyes: 'open' },
    { up: 3, eyes: 'open', step: 1 },
  ]);
  add('land', 10, [{ low: 0.5 }, {}], false);
  add('climb', 8, [march(0), march(1)]);
  add(
    'dizzy',
    6,
    [0, 1, 2].map((k) => ({ eyes: 'dizzy', step: k })),
  );
  add(
    'held',
    4,
    [0, 1, 2].map((k) => ({ up: 2, step: k, gap: -1 })),
  );
  add('eat', 6, [{ crumb: -1 }, { crumb: -1, step: 1 }, { crumb: -1 }, { crumb: -1, step: 1 }]);
}

// ---- Clinging to a wall (the wall is on the right) -------------------------------------------
/**
 * Upright birds, penguins and the octopus on a wall: the body keeps some distance, only the
 * feet (flippers, arms) touch it and take turns reaching up.
 */
const CLING = {
  //          body        belly head  tail   wing  beak  foot  size
  bird: { b: 'b', l: 'l', h: 'q', t: 't', w: 'k', rx: 4.2, ry: 5.6, hr: 3.4 },
  chicken: { b: 'b', l: 'l', h: 'b', t: 'd', w: 'd', rx: 5.2, ry: 6.4, hr: 3.4 },
  duck: { b: 'b', l: 'l', h: 'b', t: 'd', w: 'd', rx: 4.8, ry: 6.8, hr: 3.6 },
  owl: { b: 'b', l: 'l', h: 'b', t: 'd', w: 'd', rx: 5.4, ry: 6.8, hr: 4.8 },
  penguin: { b: 'b', l: 'l', h: 'b', t: 'd', w: 'd', rx: 5.2, ry: 7.6, hr: 4.3 },
};
function drawCling({ kind, k }) {
  const g = new Grid();
  const c = CLING[kind];
  const a = [0, 2, 0, -2][k];
  const up = k % 2 === 0;
  const cx = 18;
  const cy = 19 - (up ? 0 : 0.6);
  // tail hangs down, away from the wall
  if (kind === 'chicken') g.tri([cx - 4, cy + 2], [cx - 9, cy + 7], [cx - 2, cy + 6], c.t, 'tail');
  else g.tri([cx - 3, cy + 3], [cx - 5, cy + c.ry + 5], [cx + 1, cy + c.ry], c.t, 'tail');
  // feet: short legs straight to the wall, toes along it
  for (const [y, d] of [
    [cy + 1, a],
    [cy + 5.5, -a],
  ]) {
    const fy = y + d * 0.5;
    g.line(
      [
        [cx + 3, y + 0.5],
        [28, fy],
      ],
      0.5,
      'f',
      'leg',
    );
    g.rect(29, fy - 1, 29, fy, 'f', 'feet');
  }
  g.ellipse(cx, cy, c.rx, c.ry, c.b, 'body');
  g.ellipse(cx + 1.6, cy + 0.8, c.rx - 2, c.ry - 1.8, c.l, 'belly');
  // head, looking up the wall
  const hx = cx + 2.5;
  const hy = cy - c.ry - 1.5;
  if (kind === 'duck') g.rect(cx, hy + 1, hx + 1, cy - 4, c.b, 'neck');
  g.ellipse(hx, hy, c.hr, c.hr - 0.2, c.h, 'head');
  if (kind === 'penguin') g.ellipse(hx + 1.7, hy + 0.5, 2.2, 2.2, 'l', 'face');
  if (kind === 'chicken') {
    g.rect(hx - 1, hy - c.hr - 1, hx + 1, hy - c.hr, 'k', 'comb');
    g.set(hx, hy - c.hr - 2, 'k');
    g.rect(hx + 2, hy + 2, hx + 2, hy + 3, 'k', 'wattle');
  }
  if (kind === 'owl') {
    g.tri([hx - 4, hy - 3], [hx - 2, hy - 3.5], [hx - 4.5, hy - 6], 'd', 'tuft');
    g.tri([hx + 2, hy - 3.5], [hx + 4, hy - 3], [hx + 4, hy - 6], 'd', 'tuft');
    g.ellipse(hx - 0.6, hy + 0.3, 2, 2, 'l', 'face');
    g.ellipse(hx + 2.8, hy + 0.3, 1.8, 2, 'l', 'face');
  }
  // beak
  if (kind === 'duck') g.rect(hx + 2, hy - 0.4, hx + 5.5, hy + 0.8, 'n', 'beak');
  else if (kind === 'owl')
    g.tri([hx + 0.6, hy + 1.4], [hx + 2, hy + 1.4], [hx + 1.3, hy + 3.2], 'n');
  else g.tri([hx + c.hr - 0.8, hy - 1], [hx + c.hr + 2, hy - 0.8], [hx + c.hr - 0.8, hy + 1], 'n');
  // wing on the back flaps for balance; a penguin reaches for the wall with its flippers
  if (kind === 'penguin') {
    for (const [y, d] of [
      [cy - 4, -a],
      [cy - 2, a],
    ])
      g.line(
        [
          [cx + 2, y + 1],
          [25, y - 1 + d * 0.5],
          [29, y - 3 + d],
        ],
        0.9,
        'd',
        'flip',
      );
  } else if (up) g.tri([cx - 1, cy - 4], [cx - 2, cy + 2], [cx - 10, cy - 7], c.w, 'wing');
  else g.tri([cx - 1, cy - 3], [cx - 2, cy + 3], [cx - 10, cy + 3], c.w, 'wing');
  if (kind === 'bird')
    g.paint((x, y, part) => (part === 'wing' && (x + y) % 3 === 0 ? 'd' : null), 'k');
  // eyes
  if (kind === 'owl')
    for (const ex of [Math.round(hx - 0.6), Math.round(hx + 2.8)]) {
      g.rect(ex - 1, Math.round(hy) - 1, ex, Math.round(hy), 'e');
      g.set(ex - 1, Math.round(hy) - 1, 'w');
    }
  else {
    const ex = Math.round(hx + 1);
    const ey = Math.round(hy - 1);
    g.set(ex, ey, 'e');
    if (kind === 'penguin' || kind === 'bird') g.set(ex, ey + 1, 'e');
  }
  g.outline();
  return g.rows();
}

/** The octopus sticks to the wall with its arms, one after the other. */
function drawClingOctopus({ k }) {
  const g = new Grid();
  const cx = 12;
  const hy = 14 + (k % 2 ? -0.5 : 0);
  for (let i = 0; i < 5; i++) {
    const far = i % 2 === 1;
    const a = [0, 1.5, 0, -1.5][(k + i) % 4];
    const y1 = 6 + i * 5 + a;
    g.line(
      [
        [cx + 2 - i * 0.6, hy + 2 + i * 0.9],
        [cx + 9, (hy + 4 + y1) / 2 + i],
        [28, y1],
        [29, y1 - 2],
      ],
      far ? 0.9 : 1.1,
      far ? 'd' : 'b',
      'arm',
    );
  }
  g.paint((x, y, part) => (part === 'arm' && x > 20 && (x + y) % 3 === 0 ? 'l' : null), 'b');
  g.ellipse(cx, hy, 7, 7.5, 'b', 'head');
  g.paint((x, y, part) => (part === 'head' && x < cx - 4 ? 'd' : null), 'b');
  g.paint(
    (x, y, part) => (part === 'head' && y < hy - 3 && (x * 5 + y * 3) % 13 === 0 ? 's' : null),
    'b',
  );
  const ey = Math.round(hy);
  for (const ex of [cx - 1, cx + 4]) {
    g.rect(ex, ey - 1, ex + 1, ey, 'e');
    g.set(ex, ey - 1, 'w');
  }
  g.set(cx + 2, ey + 2, 'o');
  g.set(cx + 3, ey + 2, 'o');
  g.outline();
  return g.rows();
}
/** Adds the climb animation with its own drawing, then goes back to the species' normal one. */
function addCling(kind) {
  const normal = DRAW;
  DRAW = kind === 'octopus' ? drawClingOctopus : drawCling;
  add(
    'climb',
    7,
    [0, 1, 2, 3].map((k) => ({ kind, k })),
  );
  DRAW = normal;
}

const CRITTERS = {
  bird: defineBird,
  snake: defineSnake,
  ghost: defineGhost,
  turtle: defineTurtle,
  penguin: definePenguin,
  chicken: defineFowl('chicken'),
  duck: defineFowl('duck'),
  owl: defineFowl('owl'),
  frog: defineFrog,
  octopus: defineOctopus,
  ants: defineAnts,
};
for (const [id, define] of Object.entries(CRITTERS)) {
  for (const k of Object.keys(frames)) delete frames[k];
  for (const k of Object.keys(anim)) delete anim[k];
  define();
  writeFileSync(
    join(root, 'packs', id, 'sprites.json'),
    JSON.stringify({ size: W, frames, animations: anim }) + '\n',
  );
  console.log(
    `${id}: ${Object.keys(frames).length} frames, ${Object.keys(anim).length} animations`,
  );
}
DRAW = (p) => drawCat(p);

for (const [id, spec] of Object.entries(SPECIES)) {
  SPEC = spec;
  for (const k of Object.keys(frames)) delete frames[k];
  for (const k of Object.keys(anim)) delete anim[k];
  definePoses();
  const out = { size: W, frames, animations: anim };
  const file = join(root, 'packs', id, 'sprites.json');
  writeFileSync(file, JSON.stringify(out) + '\n');
  console.log(
    `${id}: ${Object.keys(frames).length} frames, ${Object.keys(anim).length} animations`,
  );
}
