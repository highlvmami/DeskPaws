import type { Platform } from './platforms';

/**
 * Turns what the Win32 worker sees (windows top-to-bottom, desktop icons) into walkable
 * platforms. Pure geometry in global DIP so it can be unit-tested:
 *   - a window's top edge is walkable where no window above it covers that line
 *   - an icon's top edge is walkable where no window covers it (icons are under every window)
 */
export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface SeenWindow {
  /** Stable id (HWND as string). */
  id: string;
  rect: Rect;
}

export interface SeenIcon {
  id: string;
  rect: Rect;
}

export interface Surfaces {
  /** Top-most first, as EnumWindows returns them. */
  windows: SeenWindow[];
  icons: SeenIcon[];
}

/** Narrower segments than this are dropped: nothing can stand on them comfortably. */
export const MIN_SEGMENT = 28;

type Span = [number, number];

function subtract(spans: Span[], cut: Span): Span[] {
  const out: Span[] = [];
  for (const [a, b] of spans) {
    if (cut[1] <= a || cut[0] >= b) out.push([a, b]);
    else {
      if (cut[0] > a) out.push([a, cut[0]]);
      if (cut[1] < b) out.push([cut[1], b]);
    }
  }
  return out;
}

/** Parts of the horizontal line y in [x1, x2] not hidden by `covers`. */
function visibleSpans(x1: number, x2: number, y: number, covers: readonly Rect[]): Span[] {
  let spans: Span[] = [[x1, x2]];
  for (const r of covers) {
    // A window covers the line if the line passes through it (a little margin on top so
    // an animal's body would not be inside the window either).
    if (y > r.y - 2 && y < r.y + r.height) spans = subtract(spans, [r.x, r.x + r.width]);
    if (!spans.length) break;
  }
  return spans;
}

export function surfacesToPlatforms(
  s: Surfaces,
  opts: { minY: number; maxY: number } = { minY: -Infinity, maxY: Infinity },
): Platform[] {
  const out: Platform[] = [];
  const above: Rect[] = [];
  for (const w of s.windows) {
    const y = Math.round(w.rect.y);
    if (y > opts.minY && y < opts.maxY) {
      visibleSpans(w.rect.x, w.rect.x + w.rect.width, y, above).forEach(([a, b], i) => {
        if (b - a >= MIN_SEGMENT)
          out.push({
            id: `w${w.id}.${i}`,
            kind: 'window',
            x1: a,
            x2: b,
            y,
            owner: w.id,
            ox: w.rect.x,
            ow: w.rect.width,
            bottom: Math.round(w.rect.y + w.rect.height),
          });
      });
    }
    above.push(w.rect);
  }
  for (const ic of s.icons) {
    const y = Math.round(ic.rect.y);
    if (y <= opts.minY || y >= opts.maxY) continue;
    visibleSpans(ic.rect.x, ic.rect.x + ic.rect.width, y, above).forEach(([a, b], i) => {
      if (b - a >= MIN_SEGMENT * 0.75)
        out.push({
          id: `i${ic.id}.${i}`,
          kind: 'icon',
          x1: a,
          x2: b,
          y,
          owner: ic.id,
          ox: ic.rect.x,
        });
    });
  }
  return out;
}

/** Moves global platforms into a display's local coordinates, clipped to its bounds. */
export function toLocal(platforms: readonly Platform[], bounds: Rect): Platform[] {
  const out: Platform[] = [];
  for (const p of platforms) {
    if (p.y < bounds.y || p.y > bounds.y + bounds.height) continue;
    const x1 = Math.max(p.x1, bounds.x);
    const x2 = Math.min(p.x2, bounds.x + bounds.width);
    if (x2 - x1 < MIN_SEGMENT * 0.75) continue;
    out.push({
      ...p,
      x1: x1 - bounds.x,
      x2: x2 - bounds.x,
      y: p.y - bounds.y,
      ox: (p.ox ?? p.x1) - bounds.x,
      ...(p.bottom !== undefined ? { bottom: p.bottom - bounds.y } : {}),
    });
  }
  return out;
}

/**
 * Keeps an animal on a platform that moved (window dragged): returns how far the platform it
 * stands on shifted, matched by owner so a split/merged segment still carries it along.
 */
export function platformShift(
  oldList: readonly Platform[],
  newList: readonly Platform[],
  standingOn: string,
  x: number,
): { id: string; dx: number } | null {
  const old = oldList.find((p) => p.id === standingOn);
  if (!old?.owner) return null;
  const sameOwner = newList.filter((p) => p.owner === old.owner);
  if (!sameOwner.length) return null;
  const dx = (sameOwner[0]!.ox ?? sameOwner[0]!.x1) - (old.ox ?? old.x1);
  // Prefer the segment that now contains the shifted position.
  const nx = x + dx;
  const hit = sameOwner.find((p) => nx >= p.x1 && nx <= p.x2) ?? sameOwner[0]!;
  return { id: hit.id, dx };
}
