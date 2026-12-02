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
      'd',
      'leg',
    );
  g.line(p.tail, SPEC.tailR, 'b', 'tail', SPEC.stripes ? (n) => (n % 6 < 2 ? 's' : 'b') : null);
  // tail tip
  const tip = p.tail[p.tail.length - 1];
  const pre = p.tail[p.tail.length - 2];
  g.line(
    [[pre[0] + (tip[0] - pre[0]) * 0.55, pre[1] + (tip[1] - pre[1]) * 0.55], tip],
    SPEC.tailR,
    't',
    'tail',
  );

  g.ellipse(bcx, bcy, brx, bry, 'b', 'body');
  for (const [x0, y0, x1, y1] of p.legs.filter((l) => !l[4]))
    g.line(
      [
        [x0, y0],
        [x1, y1],
      ],
      0.9,
      'b',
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
    g.ellipse(hcx - hrx + 1.2, top - 0.5 - lift, r, r, 'b', 'ear');
    g.ellipse(hcx + hrx - 1.8, top - 0.8 - lift, r, r, 'b', 'ear');
    g.ellipse(hcx - hrx + 1.2, top - 0.3 - lift, r - 1, r - 1, 'i', 'ear');
    g.ellipse(hcx + hrx - 1.8, top - 0.6 - lift, r - 1, r - 1, 'i', 'ear');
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
  g.paint((x, y, part) => {
    const a =
      ((x - (bcx - brx * 0.25)) / (brx * 0.55)) ** 2 + ((y - (bcy - bry * 0.4)) / (bry * 0.8)) ** 2;
    if (part === 'body' && a <= 1) return 'k';
    const b =
      ((x - (hcx - hrx * 0.45)) / (hrx * 0.6)) ** 2 + ((y - (hcy - hry * 0.6)) / (hry * 0.75)) ** 2;
    if (part === 'head' && b <= 1) return 'q';
    if (part === 'tail') return 'k';
    return null;
  }, 'bds');

  // Eyes (3/4 view: two eyes, the far one a bit closer to the muzzle)
  const ey = Math.round(hcy - 0.5);
  const e1 = Math.round(hcx - 2);
  const e2 = Math.round(hcx + 2.5);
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
      if (eyes === 'wide') g.set(ex + ox, ey + oy, 'w');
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
function add(name, fps, poses, loop = true) {
  anim[name] = { fps, loop, frames: [] };
  poses.forEach((p, i) => {
    const id = `${name}_${i}`;
    frames[id] = drawCat(p);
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
    const r = [0, 2, 0, -2][k];
    return {
      body: [22, 20, 3.6, 7],
      head: [22, 9],
      headR: [5, 4.5],
      legs: [
        [24, 15, 27, 12 - r, false],
        [24, 25, 27, 28 + r, false],
        [20, 15, 18, 13 + r, true],
        [20, 25, 19, 28 - r, true],
      ],
      tail: [
        [21, 27],
        [18, 30],
        [13, 30 - (k % 2)],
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
