import type { WebGPURenderer } from 'three/webgpu';

export class GpuTimer {
  private pending = false;
  private ms: number | null = null;
  active = false;

  constructor(private renderer: WebGPURenderer) {}

  get available(): boolean {
    return this.renderer.hasFeature('timestamp-query');
  }

  collect(): void {
    if (!this.active || this.pending || !this.available) return;
    this.pending = true;
    this.renderer.resolveTimestampsAsync('render').then((ms) => {
      this.pending = false;
      if (typeof ms !== 'number' || !Number.isFinite(ms)) return;
      this.ms = this.ms === null ? ms : this.ms + (ms - this.ms) * 0.1;
    }, () => { this.pending = false; });
  }

  report(): string {
    if (!this.available) return 'GPU timestamps not offered here';
    return this.ms === null ? 'GPU measuring…' : `GPU ${this.ms.toFixed(1)} ms`;
  }
}
