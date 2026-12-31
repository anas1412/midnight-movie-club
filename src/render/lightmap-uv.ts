import { BufferAttribute, Matrix4, Vector3, type Mesh } from 'three';

export const PAD = 1;

const LEAN = 0.5;

export interface Atlas {
  width: number;
  height: number;
  density: number;
  key: string;
}

interface Chart {
  mesh: number;
  from: number;
  to: number;
  u0: number; v0: number; u1: number; v1: number;
  su: number; sv: number;
  x: number; y: number;
}

const PLANES: [number, number][] = [[2, 1], [2, 1], [0, 2], [0, 2], [0, 1], [0, 1]];

function dominant(x: number, y: number, z: number): number {
  const ax = Math.abs(x), ay = Math.abs(y), az = Math.abs(z);
  if (ay >= ax && ay >= az) return y >= 0 ? 2 : 3;
  if (ax >= az) return x >= 0 ? 0 : 1;
  return z >= 0 ? 4 : 5;
}

const tableFor = (n: number): number => 2 ** Math.ceil(Math.log2(Math.max(8, n * 2)));

function places(wp: Float64Array): Int32Array {
  const n = wp.length / 3, size = tableFor(n), mask = size - 1, table = new Int32Array(size).fill(-1), id = new Int32Array(n), q = new Int32Array(n * 3);
  for (let i = 0; i < n * 3; i++) q[i] = Math.round(wp[i] * 1e4);
  let count = 0;
  for (let i = 0; i < n; i++) {
    const x = q[i * 3], y = q[i * 3 + 1], z = q[i * 3 + 2];
    let h = Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791);
    h = (h ^ (h >>> 15)) & mask;
    for (;;) {
      const j = table[h];
      if (j < 0) { table[h] = i; id[i] = count++; break; }
      if (q[j * 3] === x && q[j * 3 + 1] === y && q[j * 3 + 2] === z) { id[i] = id[j]; break; }
      h = (h + 1) & mask;
    }
  }
  return id;
}

function edges(id: Int32Array): { next: Int32Array; first: Int32Array } {
  const n = id.length, size = tableFor(n), mask = size - 1, table = new Int32Array(size).fill(-1), next = new Int32Array(n).fill(-1), first = new Int32Array(n), last = new Int32Array(n);
  for (let s = 0; s < n; s++) {
    const a = id[s], b = id[s % 3 === 2 ? s - 2 : s + 1], p = Math.min(a, b), q = Math.max(a, b);
    let h = Math.imul(p, 73856093) ^ Math.imul(q, 19349663);
    h = (h ^ (h >>> 15)) & mask;
    for (;;) {
      const f = table[h];
      if (f < 0) { table[h] = s; first[s] = s; last[s] = s; break; }
      const c = id[f], d = id[f % 3 === 2 ? f - 2 : f + 1];
      if (Math.min(c, d) === p && Math.max(c, d) === q) { first[s] = f; next[last[f]] = s; last[f] = s; break; }
      h = (h + 1) & mask;
    }
  }
  return { next, first };
}

class Covered {
  private size = 1 << 16;
  private keys = new Int32Array(this.size);
  private chart = new Int32Array(this.size);
  private now = 0;
  private held = 0;
  clear(): void { this.now++; this.held = 0; }
  has(key: number): boolean { return this.chart[this.slot(key)] === this.now; }
  add(key: number): void {
    const h = this.slot(key);
    if (this.chart[h] === this.now) return;
    this.keys[h] = key; this.chart[h] = this.now;
    if (++this.held * 2 > this.size) this.grow();
  }
  private slot(key: number): number {
    let h = Math.imul(key, 0x9e3779b1);
    h = (h ^ (h >>> 16)) & (this.size - 1);
    while (this.chart[h] === this.now && this.keys[h] !== key) h = (h + 1) & (this.size - 1);
    return h;
  }
  private grow(): void {
    const { keys, chart, now } = this;
    this.size *= 2; this.keys = new Int32Array(this.size); this.chart = new Int32Array(this.size); this.now = 1;
    for (let i = 0; i < keys.length; i++) if (chart[i] === now) { const h = this.slot(keys[i]); this.keys[h] = keys[i]; this.chart[h] = 1; }
  }
}

function texelsOf(ax: number, ay: number, bx: number, by: number, cx: number, cy: number, out: number[]): number {
  const area = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
  if (Math.abs(area) < 1e-9) return 0;
  const x0 = Math.floor(Math.min(ax, bx, cx)), x1 = Math.ceil(Math.max(ax, bx, cx)), y0 = Math.floor(Math.min(ay, by, cy)), y1 = Math.ceil(Math.max(ay, by, cy)), s = Math.sign(area);
  let n = 0;
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    const px = x + 0.5, py = y + 0.5;
    if (s * ((bx - ax) * (py - ay) - (by - ay) * (px - ax)) > 0 && s * ((cx - bx) * (py - by) - (cy - by) * (px - bx)) > 0 && s * ((ax - cx) * (py - cy) - (ay - cy) * (px - cx)) > 0) out[n++] = ((x + 0x8000) << 16) | ((y + 0x8000) & 0xffff);
  }
  return n;
}

export interface Flat { position: ArrayLike<number>; matrix: number[]; detail: number }

export function flatten(meshes: Mesh[], detail: (mesh: Mesh) => number = () => 1): Flat[] {
  return meshes.map((mesh) => {
    if (mesh.geometry.index) throw new Error('unwrap: the meshes must be unindexed (render/merge.ts)');
    mesh.updateWorldMatrix(true, false);
    return { position: mesh.geometry.getAttribute('position').array, matrix: mesh.matrixWorld.toArray(), detail: detail(mesh) };
  });
}

export function unwrap(meshes: Mesh[], texelsPerMetre: number, maxSize = 4096, detail?: (mesh: Mesh) => number): Atlas {
  const { atlas, uvs } = spread(flatten(meshes, detail), texelsPerMetre, maxSize);
  meshes.forEach((m, i) => m.geometry.setAttribute('uv1', new BufferAttribute(uvs[i], 2)));
  return atlas;
}

export function spread(shapes: Flat[], texelsPerMetre: number, maxSize = 4096): { atlas: Atlas; uvs: Float32Array[] } {
  const world = new Matrix4(), charts: Chart[] = [], covered = new Covered(), cells: number[] = [], v = new Vector3();
  const laid = shapes.map(({ position: pos, matrix, detail: more }, mi) => {
    world.fromArray(matrix);
    const corners = pos.length / 3, triCount = corners / 3;
    const wp = new Float64Array(corners * 3), flat = new Float64Array(corners * 2), axis = new Uint8Array(triCount), face = new Float64Array(corners);
    for (let i = 0; i < corners; i++) { v.fromArray(pos, i * 3).applyMatrix4(world); wp[i * 3] = v.x; wp[i * 3 + 1] = v.y; wp[i * 3 + 2] = v.z; }
    for (let t = 0; t < triCount; t++) {
      const o = t * 9, ux = wp[o + 3] - wp[o], uy = wp[o + 4] - wp[o + 1], uz = wp[o + 5] - wp[o + 2], wx = wp[o + 6] - wp[o], wy = wp[o + 7] - wp[o + 1], wz = wp[o + 8] - wp[o + 2];
      const nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx, l = Math.hypot(nx, ny, nz);
      axis[t] = dominant(nx, ny, nz);
      if (l > 1e-12) { face[t * 3] = nx / l; face[t * 3 + 1] = ny / l; face[t * 3 + 2] = nz / l; }
    }
    const lay = (t: number, ax: number): void => {
      const [pu, pv] = PLANES[ax], way = ax % 2 === 0 ? more : -more;
      for (let c = t * 3; c < t * 3 + 3; c++) { flat[c * 2] = wp[c * 3 + pu] * way; flat[c * 2 + 1] = wp[c * 3 + pv] * more; }
    };
    const suits = (t: number, ax: number): boolean => {
      const along = face[t * 3 + (ax >> 1)] * (ax % 2 === 0 ? 1 : -1);
      return along >= LEAN || (face[t * 3] === 0 && face[t * 3 + 1] === 0 && face[t * 3 + 2] === 0);
    };
    const { next, first } = edges(places(wp));
    const taken = new Uint8Array(triCount), grown = new Int32Array(triCount), queue: number[] = [];
    let done = 0;
    for (let seed = 0; seed < triCount; seed++) {
      if (taken[seed]) continue;
      const ax = axis[seed], chart: Chart = { mesh: mi, from: done, to: done, u0: Infinity, v0: Infinity, u1: -Infinity, v1: -Infinity, su: 1, sv: 1, x: 0, y: 0 };
      covered.clear();
      queue.length = 0;
      queue.push(seed);
      taken[seed] = 1;
      for (let q = 0; q < queue.length; q++) {
        const t = queue[q], f = t * 6, d = texelsPerMetre;
        lay(t, ax);
        const n = texelsOf(flat[f] * d, flat[f + 1] * d, flat[f + 2] * d, flat[f + 3] * d, flat[f + 4] * d, flat[f + 5] * d, cells);
        let folds = false;
        if (done > chart.from) for (let i = 0; i < n && !folds; i++) folds = covered.has(cells[i]);
        if (folds) { taken[t] = 0; continue; }
        for (let i = 0; i < n; i++) covered.add(cells[i]);
        grown[done++] = t;
        for (let i = f; i < f + 6; i += 2) {
          chart.u0 = Math.min(chart.u0, flat[i]); chart.v0 = Math.min(chart.v0, flat[i + 1]);
          chart.u1 = Math.max(chart.u1, flat[i]); chart.v1 = Math.max(chart.v1, flat[i + 1]);
        }
        for (let s = t * 3; s < t * 3 + 3; s++) for (let e = first[s]; e >= 0; e = next[e]) {
          const o = (e / 3) | 0;
          if (!taken[o] && suits(o, ax)) { taken[o] = 1; queue.push(o); }
        }
      }
      chart.to = done;
      charts.push(chart);
    }
    return { flat, grown };
  });

  let density = texelsPerMetre, width = 0, height = 0;
  for (;;) {
    const sizes = charts.map((k) => [Math.ceil((k.u1 - k.u0) * density) + 1 + 2 * PAD, Math.ceil((k.v1 - k.v0) * density) + 1 + 2 * PAD]);
    for (const k of charts) { k.su = 1 / Math.min(1, Math.max(1e-6, (k.u1 - k.u0) * density)); k.sv = 1 / Math.min(1, Math.max(1e-6, (k.v1 - k.v0) * density)); }
    let area = 0, widest = 0;
    for (const [w, h] of sizes) { area += w * h; widest = Math.max(widest, Math.ceil(w / 4) * 4); }
    width = Math.max(Math.ceil(Math.sqrt(area * 1.1) / 4) * 4, widest);
    const order = charts.map((_, i) => i).sort((p, q) => sizes[q][1] - sizes[p][1] || p - q);
    let x = 0, y = 0, row = 0;
    for (const i of order) {
      const [w, h] = sizes[i];
      if (x + w > width) { x = 0; y += row; row = 0; }
      charts[i].x = x; charts[i].y = y;
      x += w;
      row = Math.max(row, h);
    }
    height = Math.ceil((y + row) / 4) * 4;
    if (Math.max(width, height) <= maxSize) break;
    density *= 0.9 * maxSize / Math.max(width, height);
  }

  const uvs = shapes.map((s) => new Float32Array((s.position.length / 3) * 2));
  for (const k of charts) {
    const out = uvs[k.mesh], { flat, grown } = laid[k.mesh];
    for (let i = k.from; i < k.to; i++) for (let c = grown[i] * 3; c < grown[i] * 3 + 3; c++) {
      out[c * 2] = (k.x + PAD + 0.5 + (flat[c * 2] - k.u0) * density * k.su) / width;
      out[c * 2 + 1] = (k.y + PAD + 0.5 + (flat[c * 2 + 1] - k.v0) * density * k.sv) / height;
    }
  }
  const key = `${width}x${height}@${density.toFixed(3)}:${charts.length}:${shapes.map((s) => s.position.length / 3).join(',')}`;
  return { atlas: { width, height, density, key }, uvs };
}
