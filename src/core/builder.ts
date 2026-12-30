import { buildCharacter, type BuiltCharacter } from '../characters/body';
import { dressed, type Look } from '../characters/wardrobe';
import { stockSpec, type StockName } from '../characters/stock';
import { lighterReady } from '../characters/lighter';
import { Rig } from '../characters/rig';
import { unpackCharacter, type PackedCharacter } from '../characters/transfer';
import type { Baked } from '../render/textures/bake';
import { TEXTURES, type TextureName } from '../render/textures';

export type BuildJob = { id: number } & ({ kind: 'texture'; name: TextureName } | { kind: 'guest'; index: number; look: Look; cell: number; keep: boolean } | { kind: 'stock'; what: StockName; cell: number });
export type BuildResult = { id: number } & ({ kind: 'texture'; baked: Baked } | { kind: 'guest'; built: PackedCharacter } | { kind: 'stock'; built: PackedCharacter });

export class Builder {
  private workers: { worker: Worker; busy: number }[] = [];
  private waiting = new Map<number, (r: BuildResult) => void>();
  private next = 0;

  constructor(most = 3) {
    const count = Math.max(1, Math.min(most, (navigator.hardwareConcurrency || 2) - 1));
    try {
      for (let i = 0; i < count; i++) {
        const worker = new Worker(new URL('./builder.worker.ts', import.meta.url), { type: 'module' });
        const slot = { worker, busy: 0 };
        worker.onmessage = (e: MessageEvent<BuildResult>) => {
          slot.busy--;
          this.waiting.get(e.data.id)?.(e.data);
          this.waiting.delete(e.data.id);
        };
        this.workers.push(slot);
      }
    } catch {
      this.workers = [];
    }
  }

  private run(job: BuildJob): Promise<BuildResult> {
    const slot = job.kind === 'guest' && !job.keep ? this.workers[job.index % this.workers.length] : this.workers.reduce((a, b) => (b.busy < a.busy ? b : a));
    slot.busy++;
    return new Promise((done) => {
      this.waiting.set(job.id, done);
      slot.worker.postMessage(job);
    });
  }

  texture(name: TextureName): Promise<Baked> {
    if (!this.workers.length) return nextFrame(() => TEXTURES[name]());
    return this.run({ id: this.next++, kind: 'texture', name }).then((r) => (r as Extract<BuildResult, { kind: 'texture' }>).baked);
  }

  guest(index: number, look: Look, cell: number, keep = true): Promise<BuiltCharacter> {
    if (!this.workers.length) return lighterReady.then(() => nextFrame(() => { const spec = dressed(index, look); return buildCharacter(spec, new Rig(spec.bones), cell); }));
    return this.run({ id: this.next++, kind: 'guest', index, look, cell, keep }).then((r) => unpackCharacter((r as Extract<BuildResult, { kind: 'guest' }>).built));
  }

  stock(what: StockName, cell: number): Promise<BuiltCharacter> {
    if (!this.workers.length) return lighterReady.then(() => nextFrame(() => { const spec = stockSpec(what); return buildCharacter(spec, new Rig(spec.bones), cell); }));
    return this.run({ id: this.next++, kind: 'stock', what, cell }).then((r) => unpackCharacter((r as Extract<BuildResult, { kind: 'stock' }>).built));
  }

  close(): void {
    for (const w of this.workers) w.worker.postMessage('close');
    this.workers = [];
  }
}

function nextFrame<T>(work: () => T): Promise<T> {
  return new Promise((done) => requestAnimationFrame(() => done(work())));
}
