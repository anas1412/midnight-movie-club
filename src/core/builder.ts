import { buildCharacter, type BuiltCharacter } from '../characters/body';
import { dressed, type Look } from '../characters/wardrobe';
import { stockSpec, type StockName } from '../characters/stock';
import { lighterReady } from '../characters/lighter';
import { Rig } from '../characters/rig';
import { unpackCharacter, type PackedCharacter } from '../characters/transfer';
import type { Baked } from '../render/textures/bake';
import { TEXTURES, type TextureName } from '../render/textures';
import { lightWork, type LightDone, type LightJob } from '../render/light-work';

export type BuildJob = { id: number } & ({ kind: 'texture'; name: TextureName } | { kind: 'guest'; index: number; look: Look; cell: number; keep: boolean } | { kind: 'stock'; what: StockName; cell: number } | { kind: 'light'; job: LightJob });
export type BuildResult = { id: number } & ({ kind: 'texture'; baked: Baked } | { kind: 'guest'; built: PackedCharacter } | { kind: 'stock'; built: PackedCharacter } | { kind: 'light'; done: LightDone });

interface Slot { worker: Worker; busy: boolean }
interface Order { job: BuildJob; hands: Transferable[]; done: (r: BuildResult) => void; only: Slot | null }

export class Builder {
  private workers: Slot[] = [];
  private queue: Order[] = [];
  private next = 0;
  private closing = false;

  constructor(most = 3) {
    const count = Math.max(1, Math.min(most, (navigator.hardwareConcurrency || 2) - 1));
    try {
      for (let i = 0; i < count; i++) this.workers.push({ worker: new Worker(new URL('./builder.worker.ts', import.meta.url), { type: 'module' }), busy: false });
    } catch {
      this.workers = [];
    }
  }

  private run(job: BuildJob, hands: Transferable[] = []): Promise<BuildResult> {
    const only = job.kind === 'guest' && !job.keep ? this.workers[job.index % this.workers.length] : null;
    return new Promise((done) => {
      if (job.kind === 'light') this.queue.unshift({ job, hands, done, only }); else this.queue.push({ job, hands, done, only });
      this.handOut();
    });
  }

  private handOut(): void {
    for (const slot of this.workers) {
      if (slot.busy) continue;
      const at = this.queue.findIndex(({ only }) => !only || only === slot);
      if (at < 0) { if (this.closing && !this.queue.length) slot.worker.postMessage('close'); continue; }
      const [{ job, hands, done }] = this.queue.splice(at, 1);
      slot.busy = true;
      slot.worker.onmessage = (e: MessageEvent<BuildResult>) => { slot.busy = false; this.handOut(); done(e.data); };
      slot.worker.postMessage(job, hands);
    }
    if (this.closing) this.workers = this.workers.filter((slot) => slot.busy);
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

  light(job: LightJob): Promise<LightDone> {
    if (!this.workers.length) return nextFrame(() => lightWork(job));
    return this.run({ id: this.next++, kind: 'light', job }, [...new Set(job.sides.flatMap((side) => Object.values(side).map(({ array }) => array.buffer as ArrayBuffer)))]).then((r) => (r as Extract<BuildResult, { kind: 'light' }>).done);
  }

  close(): void {
    this.closing = true;
    this.handOut();
  }
}

function nextFrame<T>(work: () => T): Promise<T> {
  return new Promise((done) => requestAnimationFrame(() => done(work())));
}
