/**
 * Tiny pooled particle system (D2/D3 share it later: dust, hearts, Z, notes, snow…).
 * Particles are drawn as crisp pixel squares; no allocation per frame after warm-up.
 */
export type ParticleKind = 'dust' | 'heart' | 'spark' | 'note' | 'fire' | 'confetti';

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
const CONFETTI = ['#ff5c8a', '#ffd65c', '#6bd0ff', '#5fe08a', '#b58cff', '#ff9f43'];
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

  /** Dragon breath: a short cone of flame pixels toward `dir`. */
  fire(x: number, y: number, dir: 1 | -1, rand: () => number): void {
    for (let i = 0; i < 3; i++)
      this.emit(
        'fire',
        x,
        y + (rand() - 0.5) * 4,
        dir * (110 + rand() * 90),
        (rand() - 0.6) * 40,
        0.35 + rand() * 0.25,
        1 + Math.round(rand()),
      );
  }

  /** A burst of party confetti falling from (x, y). */
  confetti(x: number, y: number, rand: () => number, n = 40): void {
    for (let i = 0; i < n; i++)
      this.emit(
        'confetti',
        x + (rand() - 0.5) * 60,
        y,
        (rand() - 0.5) * 260,
        -120 - rand() * 220,
        2.2 + rand() * 1.5,
        Math.floor(rand() * 6),
      );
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
      if (p.kind === 'confetti') {
        p.vx *= Math.pow(0.3, dt);
        p.vy = Math.min(p.vy + 260 * dt, 70);
      } else if (p.kind === 'fire') p.vy -= 30 * dt;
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
      } else if (p.kind === 'confetti') {
        ctx.globalAlpha = a;
        ctx.fillStyle = CONFETTI[p.size % CONFETTI.length]!;
        const s = Math.max(1, Math.round(px * 0.8));
        const flip = Math.sin(p.life * 9 + p.size) > 0;
        ctx.fillRect(x, y, s * (flip ? 2 : 1), s * (flip ? 1 : 2));
        ctx.globalAlpha = 1;
      } else if (p.kind === 'fire') {
        const k = p.life / p.maxLife;
        ctx.fillStyle = k > 0.6 ? '#fff3a0' : k > 0.3 ? '#ffb13b' : '#ff5c3a';
        ctx.globalAlpha = Math.min(1, k * 1.6);
        const s = px * p.size;
        ctx.fillRect(x - s / 2, y - s / 2, s, s);
        ctx.globalAlpha = 1;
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
