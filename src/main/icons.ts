import { nativeImage, type NativeImage } from 'electron';
import art from '@core/appIconArt.json';
import { rasterize } from '@core/pixelArt';

/** Electron bitmaps are BGRA. */
function toImage(scale: number): NativeImage {
  const { width, height, data } = rasterize(art, scale);
  const bgra = Buffer.alloc(data.length);
  for (let i = 0; i < data.length; i += 4) {
    bgra[i] = data[i + 2]!;
    bgra[i + 1] = data[i + 1]!;
    bgra[i + 2] = data[i]!;
    bgra[i + 3] = data[i + 3]!;
  }
  return nativeImage.createFromBitmap(bgra, { width, height });
}

let tray: NativeImage | null = null;
let appIcon: NativeImage | null = null;

/** 16px base + 32px @2x representation so the tray stays crisp at 200% DPI. */
export function trayIconImage(): NativeImage {
  if (tray) return tray;
  const img = toImage(1);
  const x2 = toImage(2);
  img.addRepresentation({ scaleFactor: 2, width: 32, height: 32, buffer: x2.toBitmap() });
  tray = img;
  return img;
}

export function appIconImage(): NativeImage {
  appIcon ??= toImage(16);
  return appIcon;
}
