/**
 * Light ambient weather drawn across the whole overlay: snow, rain, autumn leaves or spring
 * petals. A few dozen pixels at most; nothing when off.
 */
export type WeatherKind = 'snow' | 'rain' | 'leaves' | 'petals';

interface Drop {
  x: number;
  y: number;
  vy: number;
  vx: number;
  phase: number;
  color: string;
  size: number;
}

const COLORS: Record<WeatherKind, string[]> = {
  snow: ['#ffffff', '#eef4ff'],
  rain: ['#8fc4ff', '#a9d2ff'],
  leaves: ['#e8743a', '#d9a13a', '#b8432c', '#f2c14e'],
  petals: ['#ffc8de', '#ffe0ec', '#ffb3cf'],
};

/** Which weather a month brings in "seasonal" mode (northern hemisphere). */
export function seasonalWeather(month: number): WeatherKind | null {
  if (month === 11 || month <= 1) return 'snow';
  if (month >= 2 && month <= 4) return 'petals';
  if (month >= 8 && month <= 10) return 'leaves';
  return null;
}

export class Weather {
  kind: WeatherKind | null = null;
  private drops: Drop[] = [];
  /** 0..1 density multiplier (battery saver halves it). */
  density = 1;

  set(kind: WeatherKind | null): void {
    if (kind === this.kind) return;
    this.kind = kind;
    this.drops = [];
  }

  private spawn(width: number, top: boolean, rand: () => number): Drop {
    const k = this.kind!;
    const colors = COLORS[k];
    const fast = k === 'rain';
    return {
      x: rand() * width,
      y: top ? -10 - rand() * 40 : rand() * 800,
      vy: fast ? 520 + rand() * 180 : k === 'snow' ? 28 + rand() * 30 : 38 + rand() * 30,
      vx: fast ? -60 : 0,
      phase: rand() * Math.PI * 2,
      color: colors[Math.floor(rand() * colors.length)]!,
      size: k === 'rain' ? 1 : rand() < 0.3 ? 2 : 1,
    };
  }

  update(dt: number, width: number, height: number, rand: () => number): void {
    if (!this.kind) return;
    const per = this.kind === 'rain' ? 60 : 55;
    const want = Math.round((width / 1000) * per * this.density);
    while (this.drops.length < want) this.drops.push(this.spawn(width, false, rand));
    if (this.drops.length > want) this.drops.length = want;
    for (const d of this.drops) {
      d.phase += dt * (this.kind === 'leaves' ? 2.2 : 1.4);
      d.y += d.vy * dt;
      d.x += (d.vx + (this.kind === 'rain' ? 0 : Math.sin(d.phase) * 18)) * dt;
      if (d.y > height + 10 || d.x < -20 || d.x > width + 20)
        Object.assign(d, this.spawn(width, true, rand));
    }
  }

  draw(ctx: CanvasRenderingContext2D, dpr: number, px: number): void {
    if (!this.kind) return;
    const p = Math.max(1, Math.round(px * 0.85));
    ctx.globalAlpha = this.kind === 'rain' ? 0.55 : 0.85;
    for (const d of this.drops) {
      ctx.fillStyle = d.color;
      const x = Math.round(d.x * dpr);
      const y = Math.round(d.y * dpr);
      if (this.kind === 'rain') ctx.fillRect(x, y, p, p * 4);
      else if (this.kind === 'leaves') {
        // Tumbling leaf: wide or tall depending on its spin.
        const wide = Math.sin(d.phase) > 0;
        ctx.fillRect(x, y, p * (wide ? 2 : 1) * d.size, p * (wide ? 1 : 2) * d.size);
      } else ctx.fillRect(x, y, p * d.size, p * d.size);
    }
    ctx.globalAlpha = 1;
  }
}
