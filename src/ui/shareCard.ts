import { accessoryPos, ACCESSORY_ART, headAnchors } from '@core/accessories';
import { ICONS } from '@core/careArt';
import type { AnimalSpec } from '@core/ipc';
import type { AnimalPack } from '@core/pack';
import { frameArt } from '@core/packArt';
import type { PixelArt } from '@core/pixelArt';
import { favouriteFood } from '@core/profile';

export interface CardText {
  name: string;
  kind: string;
  trait: string;
  traitLabel: string;
  days: string;
  daysLabel: string;
  food: string;
  foodLabel: string;
  counts: { label: string; value: number }[];
}

function blit(ctx: CanvasRenderingContext2D, art: PixelArt, x: number, y: number, s: number): void {
  art.pixels.forEach((row, py) => {
    for (let px = 0; px < row.length; px++) {
      const c = art.palette[row[px]!];
      if (!c) continue;
      ctx.fillStyle = c;
      ctx.fillRect(x + px * s, y + py * s, s, s);
    }
  });
}

/**
 * Draws a shareable animal card (only the animal and its stats: nothing from the desktop).
 * Returns a PNG data URL.
 */
export async function renderCard(
  spec: AnimalSpec,
  pack: AnimalPack,
  text: CardText,
): Promise<string> {
  await document.fonts.ready;
  const W = 600;
  const H = 340;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  const g = ctx.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, '#2b2142');
  g.addColorStop(1, '#4a2f5c');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  // Little stars.
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  for (let i = 0; i < 40; i++) {
    const h = Math.imul(i + 7, 2654435761) >>> 0;
    ctx.fillRect(h % W, (h >>> 12) % H, 3, 3);
  }
  ctx.strokeStyle = '#ff9f43';
  ctx.lineWidth = 6;
  ctx.strokeRect(9, 9, W - 18, H - 18);
  // Portrait with floor.
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.fillRect(30, 40, 230, 260);
  const frame = pack.sprites.frames.idle_0 ? 'idle_0' : Object.keys(pack.sprites.frames)[0]!;
  const art = frameArt(pack, spec.variant, frame, spec.color);
  const size = pack.sprites.size;
  const s = Math.floor(200 / size);
  const ox = 30 + (230 - size * s) / 2;
  const oy = 40 + 240 - size * s;
  blit(ctx, art, ox, oy, s);
  const acc = spec.accessory;
  const anchor = headAnchors(pack.sprites).get(frame);
  if (acc && acc !== 'none' && anchor) {
    const a = ACCESSORY_ART[acc];
    const p = accessoryPos(a, anchor);
    blit(ctx, a, ox + p.x * s, oy + p.y * s, s);
  }
  // Text.
  const font = (px: number, bold = false): string =>
    `${bold ? 'bold ' : ''}${px}px 'Pixelify Sans', monospace`;
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#ffffff';
  ctx.font = font(34, true);
  ctx.fillText(text.name.slice(0, 20), 285, 44, W - 310);
  ctx.fillStyle = '#c9bde6';
  ctx.font = font(18);
  ctx.fillText(text.kind, 287, 86);
  const rows: [string, string][] = [
    [text.traitLabel, text.trait],
    [text.daysLabel, text.days],
    [text.foodLabel, text.food],
  ];
  rows.forEach(([k, v], i) => {
    const y = 124 + i * 32;
    ctx.fillStyle = '#a99ccb';
    ctx.font = font(16);
    ctx.fillText(k, 287, y + 2, 160);
    ctx.fillStyle = '#ffffff';
    ctx.font = font(20, true);
    if (i === 2) {
      blit(ctx, ICONS[favouriteFood(spec.species)], 458, y + 3, 2);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(v, 484, y, 90);
    } else ctx.fillText(v, 458, y, 116);
  });
  text.counts.forEach((cn, i) => {
    const x = 287 + i * 95;
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fillRect(x, 232, 85, 56);
    ctx.fillStyle = '#ff9f43';
    ctx.font = font(24, true);
    ctx.fillText(String(cn.value), x + 10, 238, 70);
    ctx.fillStyle = '#c9bde6';
    ctx.font = font(13);
    ctx.fillText(cn.label, x + 10, 268, 70);
  });
  ctx.fillStyle = '#ff9f43';
  ctx.font = font(14, true);
  ctx.textAlign = 'right';
  ctx.fillText('DeskPaws', W - 28, H - 36);
  return c.toDataURL('image/png');
}
