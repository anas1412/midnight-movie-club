/**
 * Runs the game loop. The step is the real frame time, capped so a stall cannot fling things across the room, and
 * never less than nothing: a browser may give a frame an earlier time than the one before it, and whatever eases or
 * swings toward its place would run away from it instead, the further the longer the step back, until a guest's bones
 * are no numbers any more and they are not drawn.
 */
export class Engine {
  time = 0;
  /** Smoothed frame time in milliseconds. */
  frameMs = 16.7;
  private last = 0;
  private running = false;

  constructor(private frame: (dt: number, time: number) => void) {}

  start(): void {
    if (this.running) return;
    this.running = true;
    this.last = performance.now();
    const tick = (now: number): void => {
      if (!this.running) return;
      const raw = Math.max(0, now - this.last) / 1000;
      this.last = now;
      this.frameMs += (raw * 1000 - this.frameMs) * 0.05;
      const dt = Math.min(raw, 1 / 20);
      this.time += dt;
      this.frame(dt, this.time);
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  stop(): void {
    this.running = false;
  }
}
