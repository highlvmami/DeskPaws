import type { PixelArt } from '@core/pixelArt';

/** 12x12 single-colour pixel icons, used as CSS masks so hover can recolour them. */
const W = { w: '#ffffff' };
const art = (pixels: string[]): PixelArt => ({ palette: W, pixels });

export const ICONS = {
  paw: art([
    '............',
    '..ww....ww..',
    '.wwww..wwww.',
    '.wwww..wwww.',
    '..ww....ww..',
    'ww........ww',
    'ww..wwww..ww',
    '...wwwwww...',
    '..wwwwwwww..',
    '..wwwwwwww..',
    '..www..www..',
    '............',
  ]),
  pause: art([
    '............',
    '..www..www..',
    '..www..www..',
    '..www..www..',
    '..www..www..',
    '..www..www..',
    '..www..www..',
    '..www..www..',
    '..www..www..',
    '..www..www..',
    '..www..www..',
    '............',
  ]),
  play: art([
    '............',
    '...w........',
    '...ww.......',
    '...www......',
    '...wwww.....',
    '...wwwww....',
    '...wwwwww...',
    '...wwwww....',
    '...wwww.....',
    '...www......',
    '...ww.......',
    '...w........',
  ]),
  gear: art([
    '.....ww.....',
    '..w..ww..w..',
    '.wwwwwwwwww.',
    '..wwwwwwww..',
    '..www..www..',
    'wwww....wwww',
    'wwww....wwww',
    '..www..www..',
    '..wwwwwwww..',
    '.wwwwwwwwww.',
    '..w..ww..w..',
    '.....ww.....',
  ]),
} as const;
export type IconName = keyof typeof ICONS;
