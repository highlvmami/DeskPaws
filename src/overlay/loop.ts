/**
 * requestAnimationFrame loop with a fixed-step update (60 Hz) and free-rate render.
 * stop() cancels the rAF entirely so a paused/hidden world costs ~0 CPU.
 */
export class GameLoop {
  private raf = 0;
  private last = 0;
  private acc = 0;
  private running = false;
  static readonly STEP = 1 / 60;

  constructor(
    private readonly update: (dt: number) => void,
    private readonly render: (alpha: number) => void,
  ) {}

  get isRunning(): boolean {
    return this.running;
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.last = performance.now();
    this.acc = 0;
    this.raf = requestAnimationFrame(this.frame);
  }

  stop(): void {
    this.running = false;
    cancelAnimationFrame(this.raf);
  }

  private frame = (now: number): void => {
    if (!this.running) return;
    // Clamp long gaps (sleep, debugger) so the world does not fast-forward.
    this.acc += Math.min(0.25, (now - this.last) / 1000);
    this.last = now;
    while (this.acc >= GameLoop.STEP) {
      this.update(GameLoop.STEP);
      this.acc -= GameLoop.STEP;
    }
    this.render(this.acc / GameLoop.STEP);
    this.raf = requestAnimationFrame(this.frame);
  };
}
