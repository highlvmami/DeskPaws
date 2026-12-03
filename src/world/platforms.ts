import type { WorldBounds } from './ground';

/**
 * A walkable surface: a horizontal one-way segment (you can only land on it from above).
 * The floor, desktop icon tops and visible window top edges all use this type.
 */
export interface Platform {
  id: string;
  kind: 'ground' | 'icon' | 'window';
  x1: number;
  x2: number;
  y: number;
  /** Window handle / icon index the segment belongs to (one window can give several). */
  owner?: string;
  /** Left edge of the owner, to carry a standing animal along when a window is dragged. */
  ox?: number;
  /** Width and bottom of the owner window (windows only): its sides can be climbed. */
  ow?: number;
  bottom?: number;
}

export const GROUND_ID = 'ground';

export function groundPlatform(world: WorldBounds): Platform {
  return { id: GROUND_ID, kind: 'ground', x1: world.left, x2: world.right, y: world.groundY };
}

/** Highest platform at or below `y` under horizontal position `x` (what a shadow falls on). */
export function platformBelow(
  x: number,
  y: number,
  platforms: readonly Platform[],
): Platform | null {
  let best: Platform | null = null;
  for (const p of platforms) {
    if (x < p.x1 || x > p.x2 || p.y < y - 0.5) continue;
    if (!best || p.y < best.y) best = p;
  }
  return best;
}
