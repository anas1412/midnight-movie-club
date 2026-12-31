import type { Mesh, Object3D } from 'three';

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

export function handfuls(root: Object3D, size: number, always: (o: Object3D) => boolean = () => false): (() => () => void)[] {
  const all: Object3D[] = [];
  root.traverse((o) => { if (((o as Mesh).isMesh || (o as { isSprite?: boolean }).isSprite || (o as { isPoints?: boolean }).isPoints || (o as { isLine?: boolean }).isLine) && !always(o)) all.push(o); });
  return Array.from({ length: Math.ceil(all.length / size) }, (_, k) => () => {
    const masks = all.map((o) => o.layers.mask);
    all.forEach((o, i) => { if (Math.floor(i / size) !== k) o.layers.mask = 0; });
    return () => all.forEach((o, i) => { o.layers.mask = masks[i]; });
  });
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

const SMOOTH = 34;
const CRAWL = 80;
const LONGEST = 10000;

export class Breather {
  private began = 0;
  private until = 0;
  private drawing = false;

  rests(now: number): boolean {
    return now < this.until || (this.drawing && now - this.began > SMOOTH);
  }

  drew(now: number, finished: Promise<void> | undefined, clock: () => number): void {
    this.began = now; this.drawing = true;
    void (finished ?? Promise.resolve()).then(() => {
      if (this.began !== now) return;
      const done = clock(), took = done - now;
      this.drawing = false;
      if (took > SMOOTH) this.until = done + Math.min(LONGEST, took * (took > CRAWL ? 8 : 2));
    });
  }
}
