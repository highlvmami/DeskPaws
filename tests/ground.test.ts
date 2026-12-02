import { describe, expect, it } from 'vitest';
import { computeWorldBounds } from '@world/ground';
import type { OverlayDisplay } from '@core/geometry';

const disp = (
  bounds: OverlayDisplay['bounds'],
  workArea: OverlayDisplay['workArea'],
): OverlayDisplay => ({
  displayId: 1,
  bounds,
  workArea,
  scaleFactor: 1.5,
  primary: true,
});

describe('computeWorldBounds', () => {
  it('bottom taskbar → floor is the taskbar top', () => {
    const w = computeWorldBounds(
      disp({ x: 0, y: 0, width: 1920, height: 1080 }, { x: 0, y: 0, width: 1920, height: 1032 }),
    );
    expect(w.groundY).toBe(1032);
    expect(w.left).toBe(0);
    expect(w.right).toBe(1920);
  });
  it('left taskbar → floor is the screen bottom, left wall moves', () => {
    const w = computeWorldBounds(
      disp({ x: 0, y: 0, width: 1920, height: 1080 }, { x: 62, y: 0, width: 1858, height: 1080 }),
    );
    expect(w.groundY).toBe(1080);
    expect(w.left).toBe(62);
    expect(w.right).toBe(1920);
  });
  it('top taskbar → top moves, floor is screen bottom', () => {
    const w = computeWorldBounds(
      disp({ x: 0, y: 0, width: 1920, height: 1080 }, { x: 0, y: 48, width: 1920, height: 1032 }),
    );
    expect(w.top).toBe(48);
    expect(w.groundY).toBe(1080);
  });
  it('auto-hide taskbar (work area = bounds) → floor is screen bottom', () => {
    const b = { x: 0, y: 0, width: 2560, height: 1440 };
    expect(computeWorldBounds(disp(b, b)).groundY).toBe(1440);
  });
  it('secondary monitor with negative origin uses local coordinates', () => {
    const w = computeWorldBounds(
      disp(
        { x: -1280, y: -200, width: 1280, height: 1024 },
        { x: -1280, y: -200, width: 1280, height: 984 },
      ),
    );
    expect(w.groundY).toBe(984);
    expect(w.left).toBe(0);
    expect(w.right).toBe(1280);
  });
});
