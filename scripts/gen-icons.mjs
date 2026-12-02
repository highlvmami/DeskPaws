// Generates build/icon.png (256x256) from src/core/appIconArt.json for electron-builder,
// plus Store (AppX) tile assets in build/appx/. No external images are used.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

const art = JSON.parse(readFileSync(new URL('../src/core/appIconArt.json', import.meta.url)));

function hex(h) {
  const n = parseInt(h.slice(1, 7), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 255];
}

/** Draws the art scaled by `scale`, centred on a canvas of w x h with optional bg colour. */
function render(w, h, scale, bg) {
  const buf = Buffer.alloc(w * h * 4);
  if (bg) for (let i = 0; i < w * h; i++) buf.set(hex(bg), i * 4);
  const aw = art.pixels[0].length * scale;
  const ah = art.pixels.length * scale;
  const ox = Math.floor((w - aw) / 2);
  const oy = Math.floor((h - ah) / 2);
  art.pixels.forEach((row, y) => {
    [...row].forEach((ch, x) => {
      if (ch === '.') return;
      const c = hex(art.palette[ch]);
      for (let sy = 0; sy < scale; sy++)
        for (let sx = 0; sx < scale; sx++) {
          const px = ox + x * scale + sx;
          const py = oy + y * scale + sy;
          if (px >= 0 && py >= 0 && px < w && py < h) buf.set(c, (py * w + px) * 4);
        }
    });
  });
  return buf;
}

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(b) {
  let c = 0xffffffff;
  for (const x of b) c = crcTable[(c ^ x) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function png(w, h, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) rgba.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4);
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

mkdirSync(new URL('../build/appx/', import.meta.url), { recursive: true });
writeFileSync(new URL('../build/icon.png', import.meta.url), png(256, 256, render(256, 256, 16)));

/** 32-bit DIB icon entry (BMP), the most compatible format (NSIS, old shells). */
function dib(size, rgba) {
  const header = Buffer.alloc(40);
  header.writeUInt32LE(40, 0);
  header.writeInt32LE(size, 4);
  header.writeInt32LE(size * 2, 8);
  header.writeUInt16LE(1, 12);
  header.writeUInt16LE(32, 14);
  const pixels = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const s = (y * size + x) * 4;
      const d = ((size - 1 - y) * size + x) * 4;
      pixels[d] = rgba[s + 2];
      pixels[d + 1] = rgba[s + 1];
      pixels[d + 2] = rgba[s];
      pixels[d + 3] = rgba[s + 3];
    }
  const mask = Buffer.alloc(Math.ceil(size / 32) * 4 * size);
  return Buffer.concat([header, pixels, mask]);
}

// build/icon.ico: 16/32/48 as BMP + 256 as PNG.
const entries = [
  [16, 1],
  [32, 2],
  [48, 3],
  [256, 16],
].map(([size, scale]) => {
  const rgba = render(size, size, scale);
  return { size, data: size === 256 ? png(size, size, rgba) : dib(size, rgba) };
});
const dir = Buffer.alloc(6 + 16 * entries.length);
dir.writeUInt16LE(1, 2);
dir.writeUInt16LE(entries.length, 4);
let offset = dir.length;
entries.forEach((e, i) => {
  const o = 6 + i * 16;
  dir[o] = e.size === 256 ? 0 : e.size;
  dir[o + 1] = e.size === 256 ? 0 : e.size;
  dir.writeUInt16LE(1, o + 4);
  dir.writeUInt16LE(32, o + 6);
  dir.writeUInt32LE(e.data.length, o + 8);
  dir.writeUInt32LE(offset, o + 12);
  offset += e.data.length;
});
writeFileSync(
  new URL('../build/icon.ico', import.meta.url),
  Buffer.concat([dir, ...entries.map((e) => e.data)]),
);

// Microsoft Store / AppX assets (names expected by electron-builder's appx target).
const bg = '#2b1d3a';
const appx = [
  ['StoreLogo.png', 50, 50, 3],
  ['Square44x44Logo.png', 44, 44, 2],
  ['Square150x150Logo.png', 150, 150, 8],
  ['Wide310x150Logo.png', 310, 150, 8],
  ['LargeTile.png', 310, 310, 16],
  ['SmallTile.png', 71, 71, 4],
];
for (const [name, w, h, s] of appx) {
  writeFileSync(new URL(`../build/appx/${name}`, import.meta.url), png(w, h, render(w, h, s, bg)));
}
console.warn('icons written to build/');
