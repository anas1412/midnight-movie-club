export class Engine {
  time = 0;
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
