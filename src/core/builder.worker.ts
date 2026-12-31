import { Bench, buildCharacter } from '../characters/body';
import { dressed } from '../characters/wardrobe';
import { stockSpec } from '../characters/stock';
import { lighterReady } from '../characters/lighter';
import { Rig } from '../characters/rig';
import { packCharacter } from '../characters/transfer';
import { TEXTURES } from '../render/textures';
import type { BuildJob, BuildResult } from './builder';
import { lightWork } from '../render/light-work';
import { keep, recall, written } from './store';

const scope = self as unknown as { postMessage(m: BuildResult, transfer: Transferable[]): void; onmessage: ((e: MessageEvent<BuildJob | 'close'>) => void) | null; close(): void };
const post = (result: BuildResult, transfer: Transferable[]): void => scope.postMessage(result, transfer);

const VERSION = import.meta.env.DEV ? null : (self as unknown as { location: { pathname: string } }).location.pathname;

function buffersIn(value: unknown, into = new Set<ArrayBuffer>()): ArrayBuffer[] {
  if (ArrayBuffer.isView(value)) into.add(value.buffer as ArrayBuffer);
  else if (value && typeof value === 'object') for (const v of Object.values(value)) buffersIn(v, into);
  return [...into];
}

const bench = new Bench();

async function made<T>(key: string, build: () => T, store = true): Promise<T> {
  const kept = VERSION ? await recall<T>(VERSION, key) : undefined;
  if (kept !== undefined) return kept;
  const value = build();
  if (VERSION && store) keep(VERSION, key, value);
  return value;
}

async function run(job: BuildJob | 'close'): Promise<void> {
  await lighterReady;
  if (job === 'close') { await written(); scope.close(); return; }
  if (job.kind === 'texture') {
    const baked = await made(`texture:${job.name}`, () => TEXTURES[job.name]());
    post({ id: job.id, kind: 'texture', baked }, buffersIn(baked));
  } else if (job.kind === 'light') {
    const done = lightWork(job.job);
    post({ id: job.id, kind: 'light', done }, buffersIn(done));
  } else if (job.kind === 'stock') {
    const built = await made(`stock:${job.what}:${job.cell}`, () => { const spec = stockSpec(job.what); return packCharacter(buildCharacter(spec, new Rig(spec.bones), job.cell)).packed; });
    post({ id: job.id, kind: 'stock', built }, buffersIn(built));
  } else {
    const built = await made(`guest:${job.index}:${job.look.join('.')}:${job.cell}`, () => {
      const spec = dressed(job.index, job.look);
      return packCharacter(buildCharacter(spec, new Rig(spec.bones), job.cell, job.keep ? undefined : bench)).packed;
    }, job.keep);
    post({ id: job.id, kind: 'guest', built }, buffersIn(built));
  }
}

let queue = Promise.resolve();
scope.onmessage = (e) => { queue = queue.then(() => run(e.data)); };
