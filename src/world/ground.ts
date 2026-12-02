import type { OverlayDisplay } from '@core/geometry';

/** Playable area of one monitor in overlay-local coordinates (DIP, origin = display top-left). */
export interface WorldBounds {
  /** y of the floor (top edge of the taskbar, or the bottom of the screen). */
  groundY: number;
  /** Left wall x. */
  left: number;
  /** Right wall x. */
  right: number;
  /** Top of the playable area. */
  top: number;
  width: number;
  height: number;
}

/**
 * The floor is the bottom of the work area: with a bottom taskbar that is its top edge;
 * with a left/right/top or auto-hidden taskbar the work area reaches the screen bottom,
 * so the floor becomes the screen bottom. Walls follow the work area too so animals never
 * walk underneath a side taskbar.
 */
export function computeWorldBounds(d: OverlayDisplay): WorldBounds {
  const { bounds, workArea } = d;
  const left = Math.max(0, workArea.x - bounds.x);
  const top = Math.max(0, workArea.y - bounds.y);
  const right = Math.min(bounds.width, workArea.x + workArea.width - bounds.x);
  const groundY = Math.min(bounds.height, workArea.y + workArea.height - bounds.y);
  return {
    groundY,
    left,
    right,
    top,
    width: bounds.width,
    height: bounds.height,
  };
}
