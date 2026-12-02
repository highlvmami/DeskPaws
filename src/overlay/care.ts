import { ACCESSORIES, ACCESSORY_ART, type Accessory } from '@core/accessories';
import { ICONS, type BubbleIcon } from '@core/careArt';
import { bakeArt } from './art';

export { moodIcon, type BubbleIcon } from '@core/careArt';

export const icons = new Map<BubbleIcon, ImageBitmap>();
export const accessories = new Map<Accessory, ImageBitmap>();

export async function bakeCareArt(): Promise<void> {
  for (const [k, art] of Object.entries(ICONS)) icons.set(k as BubbleIcon, await bakeArt(art));
  for (const a of ACCESSORIES)
    if (a !== 'none') accessories.set(a, await bakeArt(ACCESSORY_ART[a]));
}

/**
 * A pixel speech bubble with an icon, centred above (cx, bottom) in device pixels.
 * `t` 0..1 drives a small pop-in.
 */
export function drawBubble(
  ctx: CanvasRenderingContext2D,
  icon: ImageBitmap,
  cx: number,
  bottom: number,
  px: number,
  t: number,
): void {
  const p = Math.max(1, Math.round(px * 0.75));
  const pop = t < 0.12 ? t / 0.12 : 1;
  const iw = icon.width * p;
  const ih = icon.height * p;
  const w = iw + 4 * p;
  const h = ih + 4 * p;
  const x = Math.round(cx - w / 2);
  const y = Math.round(bottom - h - 3 * p - (1 - pop) * 4 * p);
  ctx.globalAlpha = pop;
  ctx.fillStyle = '#2b1d2a';
  ctx.fillRect(x + p, y, w - 2 * p, h);
  ctx.fillRect(x, y + p, w, h - 2 * p);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(x + p, y + p, w - 2 * p, h - 2 * p);
  // Tail
  const tx = Math.round(cx - p);
  ctx.fillStyle = '#2b1d2a';
  ctx.fillRect(tx - p, y + h - p, 4 * p, p);
  ctx.fillRect(tx, y + h, 2 * p, 2 * p);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(tx, y + h - p, 2 * p, p);
  ctx.fillRect(tx, y + h, p, p);
  ctx.drawImage(icon, x + 2 * p, y + 2 * p, iw, ih);
  ctx.globalAlpha = 1;
}
