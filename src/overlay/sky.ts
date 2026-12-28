/**
 * Quiet extras over the desktop: twinkling stars in the evening, fireflies near the floor on
 * summer nights and a rainbow after the rain. All tiny pixels, nothing when not in season.
 */
interface Star {
  x: number;
  y: number;
  phase: number;
  speed: number;
  big: boolean;
}
interface Fly {
  x: number;
  y: number;
  vx: number;
  vy: number;
  phase: number;
}

const RAINBOW = ['#ff5c6c', '#ff9f43', '#ffd65c', '#5fe08a', '#6bb8ff', '#9b7bff'];

/** Evening and night hours (local): stars come out. */
export const isEvening = (d: Date): boolean => d.getHours() >= 20 || d.getHours() < 6;
/** Summer evenings: fireflies. */
export const isFireflySeason = (d: Date): boolean =>
  d.getMonth() >= 5 && d.getMonth() <= 7 && (d.getHours() >= 20 || d.getHours() < 2);

export class Sky {
  stars = false;
  fireflies = false;
  /** 0..1 rainbow opacity target; the drawn value eases toward it. */
  rainbow = 0;
  private rainbowNow = 0;
  private starList: Star[] = [];
  private flies: Fly[] = [];
  private t = 0;
  density = 1;

  /** Something in the sky is moving. */
  get busy(): boolean {
    return this.starList.length > 0 || this.flies.length > 0 || this.rainbowNow > 0.01;
  }

  update(dt: number, width: number, groundY: number, rand: () => number): void {
    this.t += dt;
    this.rainbowNow += (this.rainbow - this.rainbowNow) * Math.min(1, dt * 0.4);
    const wantStars = this.stars ? Math.round((width / 1000) * 40 * this.density) : 0;
    while (this.starList.length < wantStars)
      this.starList.push({
        x: rand() * width,
        y: rand() * groundY * 0.4,
        phase: rand() * Math.PI * 2,
        speed: 0.6 + rand() * 1.4,
        big: rand() < 0.15,
      });
    if (this.starList.length > wantStars) this.starList.length = wantStars;
    const wantFlies = this.fireflies ? Math.round((width / 1000) * 9 * this.density) : 0;
    while (this.flies.length < wantFlies)
      this.flies.push({
        x: rand() * width,
        y: groundY - 20 - rand() * 140,
        vx: (rand() - 0.5) * 30,
        vy: (rand() - 0.5) * 16,
        phase: rand() * Math.PI * 2,
      });
    if (this.flies.length > wantFlies) this.flies.length = wantFlies;
    for (const f of this.flies) {
      f.phase += dt;
      f.vx += (rand() - 0.5) * 40 * dt;
      f.vy += (rand() - 0.5) * 30 * dt;
      f.vx = Math.max(-25, Math.min(25, f.vx));
      f.vy = Math.max(-14, Math.min(14, f.vy));
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      if (f.x < 0 || f.x > width) f.vx = -f.vx;
      if (f.y > groundY - 8 || f.y < groundY - 200) f.vy = -f.vy;
    }
  }

  draw(ctx: CanvasRenderingContext2D, dpr: number, px: number, width: number): void {
    const p = Math.max(1, Math.round(px * 0.7));
    for (const s of this.starList) {
      const a = 0.35 + 0.65 * Math.max(0, Math.sin(s.phase + this.t * s.speed));
      ctx.globalAlpha = a * 0.9;
      ctx.fillStyle = '#fff6d8';
      const x = Math.round(s.x * dpr);
      const y = Math.round(s.y * dpr);
      ctx.fillRect(x, y, p, p);
      if (s.big && a > 0.8) {
        ctx.fillRect(x - p, y, p, p);
        ctx.fillRect(x + p, y, p, p);
        ctx.fillRect(x, y - p, p, p);
        ctx.fillRect(x, y + p, p, p);
      }
    }
    for (const f of this.flies) {
      const glow = Math.max(0, Math.sin(f.phase * 2.3));
      if (glow < 0.15) continue;
      const x = Math.round(f.x * dpr);
      const y = Math.round(f.y * dpr);
      ctx.globalAlpha = glow * 0.35;
      ctx.fillStyle = '#d8ff7a';
      ctx.fillRect(x - p, y - p, p * 3, p * 3);
      ctx.globalAlpha = glow;
      ctx.fillStyle = '#f4ffb0';
      ctx.fillRect(x, y, p, p);
    }
    if (this.rainbowNow > 0.02) {
      // A pixel arc in the top-right corner.
      const r0 = Math.round(Math.min(width * 0.18, 260) * dpr);
      const cx = Math.round(width * dpr - r0 * 0.6);
      const cy = Math.round(r0 * 1.05);
      const band = Math.max(p, Math.round(px * 1.5));
      const step = band;
      RAINBOW.forEach((c, i) => {
        const r = r0 - i * band;
        ctx.fillStyle = c;
        ctx.globalAlpha = this.rainbowNow * 0.55;
        for (let a = Math.PI; a <= Math.PI * 2; a += step / r) {
          const x = Math.round((cx + Math.cos(a) * r) / band) * band;
          const y = Math.round((cy + Math.sin(a) * r) / band) * band;
          ctx.fillRect(x, y, band, band);
        }
      });
    }
    ctx.globalAlpha = 1;
  }
}
