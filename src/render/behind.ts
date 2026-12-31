import { BackSide, DoubleSide, FrontSide, type Material, type Mesh, type Object3D } from 'three';

const isLight = (o: Object3D): boolean => (o as { isLight?: boolean }).isLight === true;

export function reveal(roots: Object3D[]): () => void {
  const shown: Object3D[] = [], unculled: Object3D[] = [];
  for (const root of roots) for (let o = root.parent; o; o = o.parent) if (!o.visible) { o.visible = true; shown.push(o); }
  for (const root of roots) root.traverse((o) => {
    if (isLight(o) || o.userData.drawsAScene) return;
    if (!o.visible) { o.visible = true; shown.push(o); }
    if (o.frustumCulled) { o.frustumCulled = false; unculled.push(o); }
  });
  return () => {
    for (const o of shown) o.visible = false;
    for (const o of unculled) o.frustumCulled = true;
  };
}

export function putAway(things: Object3D[]): () => void {
  const were: Object3D[] = [], masks = new Map<Object3D, number>();
  const away = (o: Object3D): void => {
    if (!o.visible || isLight(o)) return;
    let lit = false;
    o.traverse((one) => { lit ||= isLight(one); });
    if (lit) {
      if ((o as Mesh).isMesh) { masks.set(o, o.layers.mask); o.layers.mask = 0; }
      for (const child of o.children) away(child);
      return;
    }
    o.visible = false;
    were.push(o);
  };
  for (const o of things) away(o);
  return () => { for (const o of were) o.visible = true; for (const [o, mask] of masks) o.layers.mask = mask; };
}

type Hidden = () => () => void;
const NONE = (): boolean => false;

function drawables(root: Object3D, always: (o: Object3D) => boolean): Object3D[] {
  const all: Object3D[] = [];
  root.traverse((o) => { if (((o as Mesh).isMesh || (o as { isSprite?: boolean }).isSprite || (o as { isPoints?: boolean }).isPoints || (o as { isLine?: boolean }).isLine) && !always(o)) all.push(o); });
  return all;
}

const only = (all: Object3D[], some: (o: Object3D, i: number) => boolean): Hidden => () => {
  const masks = all.map((o) => o.layers.mask);
  all.forEach((o, i) => { if (!some(o, i)) o.layers.mask = 0; });
  return () => all.forEach((o, i) => { o.layers.mask = masks[i]; });
};

export function handfuls(scene: Object3D, size: number, always: (o: Object3D) => boolean = NONE, roots = [scene]): Hidden[] {
  const all = drawables(scene, always), wanted = roots.flatMap((root) => drawables(root, always));
  return Array.from({ length: Math.ceil(wanted.length / size) }, (_, k) => { const some = new Set(wanted.slice(k * size, (k + 1) * size)); return only(all, (o) => some.has(o)); });
}

export function byShadow(scene: Object3D, roots = [scene]): Hidden[] {
  const all = drawables(scene, NONE), casting = roots.flatMap((root) => drawables(root, NONE)).filter((o) => o.castShadow), first = new Map<string, Object3D>();
  for (const o of casting) {
    const { geometry, material } = o as Mesh, m = (Array.isArray(material) ? material[0] : material);
    const side = m.shadowSide ?? [BackSide, FrontSide, DoubleSide][m.side];
    const like = [Object.entries(geometry.attributes).map(([name, a]) => name + a.itemSize), (o as { isInstancedMesh?: boolean }).isInstancedMesh, (o as { isSkinnedMesh?: boolean }).isSkinnedMesh, side, side !== DoubleSide && o.matrixWorld.determinant() < 0].join();
    if (!first.has(like)) first.set(like, o);
  }
  return [...first.values()].map((one) => only(all, (o) => o === one));
}

export async function bySurface(scene: Object3D, roots: Object3D[], prepare: (some: Hidden) => Promise<void>, atOnce: () => number, always: (o: Object3D) => boolean = NONE): Promise<void> {
  const all = drawables(scene, always), kindOf = (o: Object3D): Material | Material[] => (o as Mesh).material;
  const wanted = new Set(roots.flatMap((root) => drawables(root, always))), kinds = [...new Set([...wanted].map(kindOf))];
  while (kinds.length) {
    const some = new Set(kinds.splice(0, Math.max(1, atOnce())));
    await prepare(only(all, (o) => wanted.has(o) && some.has(kindOf(o))));
  }
}

type Chore = () => boolean | void;

export function paced(steps: Chore[], finished: () => Promise<void> | undefined, most = 1): Chore[] {
  let waiting = 0;
  const free = (): void => { waiting--; };
  return steps.map((step) => () => {
    if (waiting >= most) return false;
    if (step() === false) return false;
    waiting++;
    void (finished() ?? Promise.resolve()).then(free, free);
    return true;
  });
}

export class Chores {
  private lots: { left: Chore[]; done: () => void; failed: (why: unknown) => void }[] = [];

  get busy(): boolean { return this.lots.length > 0; }

  add(chores: Chore[]): Promise<void> {
    if (!chores.length) return Promise.resolve();
    return new Promise((done, failed) => { this.lots.push({ left: [...chores], done, failed }); });
  }

  one(): boolean {
    const lot = this.lots[0];
    if (!lot) return false;
    try {
      if (lot.left[0]() === false) return false;
      lot.left.shift();
      if (lot.left.length) return true;
      lot.done();
    } catch (why) { lot.failed(why); }
    this.lots.shift();
    return true;
  }
}

export function drawnOut(gl: WebGL2RenderingContext, later: (again: () => void) => unknown = requestAnimationFrame): Promise<void> {
  const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
  if (!fence) return Promise.resolve();
  gl.flush();
  return new Promise((done) => {
    const look = (): void => {
      if (gl.clientWaitSync(fence, 0, 0) === gl.TIMEOUT_EXPIRED) { later(look); return; }
      gl.deleteSync(fence);
      done();
    };
    later(look);
  });
}

interface Making { getForRender(thing: { object: { isQuadMesh?: boolean } }, promises?: Promise<void>[] | null): unknown }

export class Meanwhile {
  how: 'at once' | 'things' | 'everything' = 'at once';
  onMade: ((made: number, asked: number) => void) | null = null;
  private made = 0;
  private asked = 0;
  private making = new Set<Promise<void>>();

  constructor(pipelines: Making) {
    const get = pipelines.getForRender.bind(pipelines);
    pipelines.getForRender = (thing, promises = null) => {
      if (promises) {
        const from = promises.length, pipeline = get(thing, promises);
        for (const one of promises.slice(from)) { this.asked++; const over = (): void => { this.made++; this.onMade?.(this.made, this.asked); }; one.then(over, over); }
        return pipeline;
      }
      if (this.how === 'at once' || (this.how === 'things' && thing.object.isQuadMesh)) return get(thing, promises);
      const started: Promise<void>[] = [], pipeline = get(thing, started);
      for (const one of started) { const over = (): void => { this.making.delete(one); }; this.making.add(one); one.then(over, over); }
      return pipeline;
    };
  }

  get busy(): boolean { return this.making.size > 0; }

  async ready(): Promise<void> { while (this.making.size) await Promise.allSettled(this.making); }

  during(how: Meanwhile['how'], draw: () => void): void {
    const was = this.how;
    this.how = how;
    try { draw(); } finally { this.how = was; }
  }
}

const PICTURES = 5;
const PICTURES_IF_SLOW = 3;
const ABLE = 500;

export class Settled {
  private last = Infinity;
  private seen = 0;
  ready = false;

  saw(took: number): void {
    this.seen++;
    this.ready = this.seen >= (took <= ABLE ? PICTURES : PICTURES_IF_SLOW) && (took <= SMOOTH || took > this.last * 0.7 || this.seen >= 12);
    this.last = took;
  }
}

const SMOOTH = 34;

export class Waits {
  longest = 0;

  drew(now: number, finished: Promise<void> | undefined, clock: () => number): void {
    const over = (): void => { this.longest = Math.max(this.longest, clock() - now); };
    void (finished ?? Promise.resolve()).then(over, () => {});
  }
}
