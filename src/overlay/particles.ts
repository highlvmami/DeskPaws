/**
 * Tiny pooled particle system (D2/D3 share it later: dust, hearts, Z, notes, snow…).
 * Particles are drawn as crisp pixel squares; no allocation per frame after warm-up.
 */
export type ParticleKind = 'dust' | 'heart' | 'spark' | 'note';

interface Particle {
  alive: boolean;
  kind: ParticleKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
}

const NOTE = ['..##', '..#.', '..#.', '###.', '##..'];
const NOTE_COLORS = ['#ffd65c', '#6bd0ff', '#ff8fb1', '#9be37a'];
const HEART = ['.##.##.', '#######', '#######', '.#####.', '..###..', '...#...'];

export class Particles {
  private pool: Particle[] = [];

  get activeCount(): number {
    return this.pool.reduce((n, p) => n + (p.alive ? 1 : 0), 0);
  }

  private take(): Particle {
    const free = this.pool.find((p) => !p.alive);
    if (free) return free;
    const p: Particle = {
      alive: false,
      kind: 'dust',
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      life: 0,
      maxLife: 1,
      size: 1,
    };
    if (this.pool.length < 400) this.pool.push(p);
    return p;
  }

  emit(
    kind: ParticleKind,
    x: number,
    y: number,
    vx: number,
    vy: number,
    life: number,
    size = 1,
  ): void {
    const p = this.take();
    Object.assign(p, { alive: true, kind, x, y, vx, vy, life, maxLife: life, size });
  }

  /** Dust puff on both sides of the feet; `strength` 0..1. */
  dust(x: number, y: number, strength: number, rand: () => number): void {
    const n = Math.round(4 + strength * 8);
    for (let i = 0; i < n; i++) {
      const dir = i % 2 === 0 ? -1 : 1;
      this.emit(
        'dust',
        x + dir * rand() * 10,
        y - 2,
        dir * (30 + rand() * 90 * strength),
        -20 - rand() * 50,
        0.35 + rand() * 0.35,
        1 + Math.round(rand()),
      );
    }
  }

  heart(x: number, y: number): void {
    this.emit('heart', x, y, 0, -40, 1.1, 1);
  }

  /** A music note drifting up and sideways (dancing animals). */
  note(x: number, y: number, rand: () => number): void {
    this.emit('note', x, y, (rand() - 0.5) * 30, -30 - rand() * 20, 1.4, Math.floor(rand() * 4));
  }

  update(dt: number): void {
    for (const p of this.pool) {
      if (!p.alive) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.alive = false;
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.kind === 'dust') {
        p.vx *= Math.pow(0.05, dt);
        p.vy += 60 * dt;
      }
    }
  }

  /** `px` is the device-pixel size of one art pixel; coordinates are DIP × dpr. */
  draw(ctx: CanvasRenderingContext2D, dpr: number, px: number): void {
    for (const p of this.pool) {
      if (!p.alive) continue;
      const a = Math.min(1, p.life / (p.maxLife * 0.5));
      const x = Math.round(p.x * dpr);
      const y = Math.round(p.y * dpr);
      if (p.kind === 'heart') {
        ctx.fillStyle = `rgba(255, 92, 122, ${a})`;
        const s = Math.max(1, Math.round(px * 0.75));
        HEART.forEach((row, ry) =>
          [...row].forEach((c, rx) => {
            if (c === '#') ctx.fillRect(x + (rx - 3) * s, y + ry * s, s, s);
          }),
        );
      } else if (p.kind === 'note') {
        ctx.globalAlpha = a;
        ctx.fillStyle = NOTE_COLORS[p.size % NOTE_COLORS.length]!;
        const s = Math.max(1, Math.round(px * 0.75));
        NOTE.forEach((row, ry) =>
          [...row].forEach((c, rx) => {
            if (c === '#') ctx.fillRect(x + (rx - 2) * s, y + ry * s, s, s);
          }),
        );
        ctx.globalAlpha = 1;
      } else {
        ctx.fillStyle =
          p.kind === 'dust' ? `rgba(214, 200, 182, ${a * 0.9})` : `rgba(255, 214, 92, ${a})`;
        const s = px * p.size;
        ctx.fillRect(x - s / 2, y - s / 2, s, s);
      }
    }
  }
}
