import type { Material, Mesh, Object3D } from 'three';

const isLight = (o: Object3D): boolean => (o as { isLight?: boolean }).isLight === true;

export function reveal(roots: Object3D[]): () => void {
  const shown: Object3D[] = [], unculled: Object3D[] = [];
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
  const were: Object3D[] = [];
  const away = (o: Object3D): void => {
    if (!o.visible || isLight(o)) return;
    let lit = false;
    o.traverse((one) => { lit ||= isLight(one); });
    if (lit) { for (const child of o.children) away(child); return; }
    o.visible = false;
    were.push(o);
  };
  for (const o of things) away(o);
  return () => { for (const o of were) o.visible = true; };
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

export function handfuls(root: Object3D, size: number, always: (o: Object3D) => boolean = NONE): Hidden[] {
  const all = drawables(root, always);
  return Array.from({ length: Math.ceil(all.length / size) }, (_, k) => only(all, (_o, i) => Math.floor(i / size) === k));
}

const QUICK = 100;
const TIRING = 250;
const MOST = 16;

export async function bySurface(root: Object3D, prepare: (some: Hidden) => Promise<void>, clock = (): number => performance.now(), always: (o: Object3D) => boolean = NONE): Promise<void> {
  const all = drawables(root, always), kindOf = (o: Object3D): Material | Material[] => (o as Mesh).material;
  const kinds = [...new Set(all.map(kindOf))];
  for (let size = 1; kinds.length;) {
    const some = new Set(kinds.splice(0, size)), from = clock();
    await prepare(only(all, (o) => some.has(kindOf(o))));
    const took = clock() - from;
    if (took < QUICK) size = Math.min(MOST, size * 2);
    else if (took > TIRING) size = Math.max(1, size >> 1);
  }
}

type Chore = () => boolean | void;

export class Chores {
  private lots: { left: Chore[]; done: () => void; failed: (why: unknown) => void }[] = [];

  get busy(): boolean { return this.lots.length > 0; }

  add(chores: Chore[]): Promise<void> {
    if (!chores.length) return Promise.resolve();
    return new Promise((done, failed) => { this.lots.push({ left: [...chores], done, failed }); });
  }

  one(): void {
    const lot = this.lots[0];
    if (!lot) return;
    try {
      if (lot.left[0]() === false) return;
      lot.left.shift();
      if (lot.left.length) return;
      lot.done();
    } catch (why) { lot.failed(why); }
    this.lots.shift();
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

export class Settled {
  private last = Infinity;
  private seen = 0;
  ready = false;

  saw(took: number): void {
    this.seen++;
    this.ready = this.seen >= 3 && (took <= SMOOTH || took > this.last * 0.7 || this.seen >= 12);
    this.last = took;
  }
}

const SMOOTH = 34;
const CRAWL = 80;
const LONGEST = 1000;
const PROVEN = 3;
const AHEAD = 2;

export class Breather {
  private until = 0;
  private waiting = 0;
  private slow = 0;
  private free = 0;
  longest = 0;

  rests(now: number): boolean {
    return now < this.until || this.waiting >= AHEAD;
  }

  drew(now: number, finished: Promise<void> | undefined, clock: () => number): void {
    this.waiting++;
    void (finished ?? Promise.resolve()).then(() => {
      const done = clock(), took = done - Math.max(now, this.free);
      this.waiting--;
      this.longest = Math.max(this.longest, done - now);
      this.free = done;
      this.slow = took > SMOOTH ? this.slow + 1 : 0;
      if (this.slow >= PROVEN) this.until = done + Math.min(LONGEST, took * (took > CRAWL ? 8 : 2));
    }, () => { this.waiting--; });
  }
}
