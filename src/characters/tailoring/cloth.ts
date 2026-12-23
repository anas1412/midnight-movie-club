import { BufferAttribute, BufferGeometry, Matrix4, Vector3 } from 'three';
import type { V3 } from '../sdf';
import type { Figure } from './form';

/** How much each bone pulls on a point. */
export type Pull = [string, number][];

/** A point of cloth on the standing guest. */
export interface Pt {
  p: V3;
  /** Which way the outside of the cloth faces here, near enough to tell in from out. */
  n: V3;
  /** Metres along the cloth: across the grain, and down it. */
  uv: [number, number];
  w: Pull;
  /** Where on the form it lies, for cloth laid on it: what is worn over it hides it there. */
  on?: [number, number];
}

/** An edge of a piece: cut and turned under, sewn to its neighbour, or neither. */
export type Border = 'free' | 'seam' | 'none';
type Along = Border | ((k: number) => Border);

export interface SheetOptions {
  /** The first and last rows, then the first and last columns. */
  borders?: [Along, Along, Along, Along];
  /** The last column joins the first: a tube. */
  tube?: boolean;
  /** Columns with a seam running down them. */
  seams?: number[];
  /** The points already face the right way: keep that, instead of working it out from their neighbours. */
  faced?: boolean;
  /** How thick the turned edge is. */
  thick?: number;
}

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a: V3): V3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const swap = (bone: string): string => (/[a-z]L$/.test(bone) ? `${bone.slice(0, -1)}R` : /[a-z]R$/.test(bone) ? `${bone.slice(0, -1)}L` : bone);

/** The same piece for the wearer's other side. */
export const mirrored = (grid: Pt[][]): Pt[][] => grid.map((row) => row.map((q) => ({
  p: [-q.p[0], q.p[1], q.p[2]], n: [-q.n[0], q.n[1], q.n[2]], uv: [-q.uv[0], q.uv[1]], w: q.w.map(([b, v]) => [swap(b), v]), on: q.on && [q.on[0], -q.on[1]],
})));

/** Whether a garment covers a place on the form with cloth to spare all round. */
export type Cover = (s: number, th: number) => boolean;

/** How much of the light a point of cloth gets where the arm hangs against the side: 1 in the open, less in the fold between them. */
function openness(fig: Figure, p: V3, n: V3, arm: number): number {
  const { shoulder: S, elbow: E, wrist: W, r } = fig.arm, x = Math.abs(p[0]), nx = p[0] < 0 ? -n[0] : n[0];
  // How far a spot is from the sleeve, past the round of the shoulder.
  const sleeve = (q: V3): number => {
    let best = 1;
    for (const [a, b, r0, r1, from] of [[S, E, r[0], r[1], 0.3], [E, W, r[1], r[2], 0]] as const) {
      const d: V3 = [b.x - a.x, b.y - a.y, b.z - a.z], t = Math.max(from, Math.min(1, ((q[0] - a.x) * d[0] + (q[1] - a.y) * d[1] + (q[2] - a.z) * d[2]) / dot(d, d)));
      best = Math.min(best, Math.hypot(q[0] - a.x - d[0] * t, q[1] - a.y - d[1] * t, q[2] - a.z - d[2] * t) - (r0 + (r1 - r0) * t) - 0.015);
    }
    return best;
  };
  let shut = 0;
  for (const [d, k] of [[0.008, 0.45], [0.018, 0.33], [0.034, 0.22]]) {
    const q: V3 = [x + nx * d, p[1] + n[1] * d, p[2] + n[2] * d], gap = arm > 0.5 ? fig.form.depth(q) - 0.012 : sleeve(q);
    shut += k * Math.max(0, Math.min(1, 0.5 - gap / 0.012));
  }
  return 1 - 0.8 * shut;
}

/** All the pieces of a guest's clothes that are cut from one cloth, sewn into one mesh as they are added. */
export class Cloth {
  private pos: number[] = []; private nor: number[] = []; private uv: number[] = []; private sew: number[] = [];
  private pull: Pull[] = []; private on: ([number, number] | undefined)[] = []; private idx: number[] = [];

  /** Adds a piece given as rows of points. */
  sheet(grid: Pt[][], o: SheetOptions = {}): void {
    const R = grid.length, C = grid[0].length, first = this.pos.length / 3, tube = o.tube ?? false;
    const [bi0, bi1, bj0, bj1] = (o.borders ?? ['none', 'none', 'none', 'none']).map((b) => (typeof b === 'function' ? b : () => b));
    const at = (i: number, j: number): V3 => grid[Math.max(0, Math.min(R - 1, i))][tube ? (j + C) % C : Math.max(0, Math.min(C - 1, j))].p;
    const normals: V3[] = [];
    // A piece has one outside. Where it folds under itself, as a sleeve does beneath the arm, its points still
    // agree on which side that is, though some then face away from the wearer: it is settled for all of them at once.
    let agree = 0;
    const thin: number[] = [];
    for (let i = 0; i < R; i++) for (let j = 0; j < C; j++) {
      if (o.faced) { normals.push(grid[i][j].n); continue; }
      let n = cross(sub(at(i, j + 1), at(i, j - 1)), sub(at(i + 1, j), at(i - 1, j)));
      // Where a piece comes to a point its rows close up: take the way the form faces.
      if (Math.hypot(...n) < 1e-9) { thin.push(normals.length); n = grid[i][j].n; } else n = unit(n);
      agree += thin[thin.length - 1] === normals.length ? 0 : dot(n, grid[i][j].n);
      normals.push(n);
    }
    if (!o.faced && agree < 0) normals.forEach((n, k) => { normals[k] = [-n[0], -n[1], -n[2]]; });
    for (const k of thin) normals[k] = grid[Math.floor(k / C)][k % C].n;
    // How far each point is from the nearest sewn line and the nearest cut edge.
    const far = (): number[] => new Array<number>(R * C).fill(1);
    const seam = far(), edge = far(), mark = (k: number, d: number, b: Border): void => {
      if (b === 'seam') seam[k] = Math.min(seam[k], d); else if (b === 'free') edge[k] = Math.min(edge[k], d);
    };
    const gap = (a: V3, b: V3): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    for (let j = 0; j < C; j++) {
      let d = 0;
      for (let i = 0; i < R; i++) { if (i) d += gap(at(i, j), at(i - 1, j)); mark(i * C + j, d, bi0(j)); }
      d = 0;
      for (let i = R - 1; i >= 0; i--) { if (i < R - 1) d += gap(at(i, j), at(i + 1, j)); mark(i * C + j, d, bi1(j)); }
    }
    for (let i = 0; i < R; i++) {
      const from = (j0: number, step: number, b: Border): void => {
        if (b === 'none') return;
        for (let j = j0, d = 0, k = 0; k < C && (tube || (j >= 0 && j < C)); j += step, k++) { if (k) d += gap(at(i, j), at(i, j - step)); mark(i * C + ((j % C) + C) % C, d, b); }
      };
      if (!tube) { from(0, 1, bj0(i)); from(C - 1, -1, bj1(i)); }
      for (const j of o.seams ?? []) { from(j, 1, 'seam'); from(j, -1, 'seam'); }
    }
    for (let i = 0; i < R; i++) for (let j = 0; j < C; j++) {
      const q = grid[i][j], k = i * C + j;
      this.add(q.p, normals[k], q.uv, [seam[k], edge[k]], q.w, q.on);
    }
    const quad = (a: number, b: number, c: number, d: number): void => { this.tri(a, b, c); this.tri(b, d, c); };
    for (let i = 0; i < R - 1; i++) for (let j = 0; j < (tube ? C : C - 1); j++) {
      const k = first + i * C, j1 = (j + 1) % C;
      quad(k + j, k + j1, k + C + j, k + C + j1);
    }
    // Every free edge is turned under: rounded over, as thick as the cloth, and a little way back up inside.
    const t = o.thick ?? 0.0026;
    const turn = (line: [number, number][], open: Along, inner: (i: number, j: number) => [number, number], ring: boolean): void => {
      const f = typeof open === 'function' ? open : (): Border => open;
      let before: number | null = null, start: number | null = null;
      line.forEach(([i, j], k) => {
        if (f(k) !== 'free') { before = null; return; }
        const [ii, jj] = inner(i, j), P = at(i, j), N = normals[i * C + j], q = grid[i][j];
        let T = sub(P, at(ii, jj));
        const along = dot(T, N);
        T = unit([T[0] - N[0] * along, T[1] - N[1] * along, T[2] - N[2] * along]);
        const base = this.pos.length / 3;
        for (const a of [0, 1.05, 2.1, Math.PI]) {
          const c = Math.cos(a), s = Math.sin(a), n: V3 = [N[0] * c + T[0] * s, N[1] * c + T[1] * s, N[2] * c + T[2] * s];
          this.add([P[0] + (n[0] - N[0]) * t / 2, P[1] + (n[1] - N[1]) * t / 2, P[2] + (n[2] - N[2]) * t / 2], n, q.uv, [1, 0], q.w, q.on);
        }
        this.add([P[0] - N[0] * t - T[0] * 0.009, P[1] - N[1] * t - T[1] * 0.009, P[2] - N[2] * t - T[2] * 0.009], [-N[0], -N[1], -N[2]], q.uv, [1, 0.009], q.w, q.on);
        if (before !== null) for (let r = 0; r < 4; r++) quad(before + r, base + r, before + r + 1, base + r + 1);
        start ??= base; before = base;
      });
      if (ring && before !== null && start !== null) for (let r = 0; r < 4; r++) quad(before + r, start + r, before + r + 1, start + r + 1);
    };
    const cols = Array.from({ length: C }, (_, j) => j), rows = Array.from({ length: R }, (_, i) => i);
    turn(cols.map((j) => [0, j]), bi0, (i, j) => [i + 1, j], tube);
    turn(cols.map((j) => [R - 1, j]), bi1, (i, j) => [i - 1, j], tube);
    if (!tube) {
      turn(rows.map((i) => [i, 0]), bj0, (i, j) => [i, j + 1], false);
      turn(rows.map((i) => [i, C - 1]), bj1, (i, j) => [i, j - 1], false);
    }
  }

  private add(p: V3, n: V3, uv: [number, number], sew: [number, number], w: Pull, on?: [number, number]): void {
    this.pos.push(...p); this.nor.push(...n); this.uv.push(...uv); this.sew.push(...sew); this.pull.push(w); this.on.push(on);
  }

  /** A triangle, turned to face the way its corners do. */
  private tri(a: number, b: number, c: number): void {
    const P = (i: number): V3 => [this.pos[i * 3], this.pos[i * 3 + 1], this.pos[i * 3 + 2]], N = (i: number): V3 => [this.nor[i * 3], this.nor[i * 3 + 1], this.nor[i * 3 + 2]];
    const n = cross(sub(P(b), P(a)), sub(P(c), P(a)));
    if (Math.hypot(...n) < 1e-10) return;
    const na = N(a), nb = N(b), nc = N(c);
    if (dot(n, [na[0] + nb[0] + nc[0], na[1] + nb[1] + nc[1], na[2] + nb[2] + nc[2]]) >= 0) this.idx.push(a, b, c); else this.idx.push(a, c, b);
  }

  get empty(): boolean { return this.idx.length === 0; }

  /**
   * The finished mesh, taken off the standing guest and put back to the pose the skeleton was built in, so that
   * standing up again puts every point exactly where it was cut. Cloth hidden under what is worn `over` it is left out.
   */
  finish(fig: Figure, over: Cover[]): BufferGeometry {
    const count = this.pos.length / 3;
    // Pieces that meet are shaded as one surface where they lie flat to each other.
    const at = new Map<string, number[]>(), key = (i: number): string => `${Math.round(this.pos[i * 3] * 4000)},${Math.round(this.pos[i * 3 + 1] * 4000)},${Math.round(this.pos[i * 3 + 2] * 4000)}`;
    for (let i = 0; i < count; i++) { const k = key(i), l = at.get(k); if (l) l.push(i); else at.set(k, [i]); }
    const nor = this.nor.slice();
    for (const same of at.values()) if (same.length > 1) for (const i of same) {
      const n: V3 = [this.nor[i * 3], this.nor[i * 3 + 1], this.nor[i * 3 + 2]], sum: V3 = [0, 0, 0];
      for (const j of same) { const m: V3 = [this.nor[j * 3], this.nor[j * 3 + 1], this.nor[j * 3 + 2]]; if (dot(n, m) > 0.6) { sum[0] += m[0]; sum[1] += m[1]; sum[2] += m[2]; } }
      const u = unit(sum); nor[i * 3] = u[0]; nor[i * 3 + 1] = u[1]; nor[i * 3 + 2] = u[2];
    }
    const hidden = this.on.map((o) => !!o && over.some((c) => c(o[0], o[1])));
    const kept: number[] = [];
    for (let t = 0; t < this.idx.length; t += 3) if (!(hidden[this.idx[t]] && hidden[this.idx[t + 1]] && hidden[this.idx[t + 2]])) kept.push(this.idx[t], this.idx[t + 1], this.idx[t + 2]);
    const remap = new Map<number, number>(), index = new Uint32Array(kept.map((i) => { let k = remap.get(i); if (k === undefined) remap.set(i, (k = remap.size)); return k; }));

    const n = remap.size, position = new Float32Array(n * 3), normal = new Float32Array(n * 3), uv = new Float32Array(n * 2), sew = new Float32Array(n * 3);
    // Whole numbers, kept as floats: a shader built ahead expects floats (ANGLE, on Windows), and was built again for anything else.
    const skinIndex = new Float32Array(n * 4), skinWeight = new Float32Array(n * 4);
    const m = new Matrix4(), v = new Vector3(), still = new Matrix4();
    for (const [i, k] of remap) {
      const w = this.pull[i].filter(([, x]) => x > 1e-3).sort((a, b) => b[1] - a[1]).slice(0, 4), total = w.reduce((s, [, x]) => s + x, 0);
      m.elements.fill(0);
      w.forEach(([bone, x], q) => {
        skinIndex[k * 4 + q] = fig.rig.indexOf(bone); skinWeight[k * 4 + q] = x / total;
        const e = (fig.pose.get(bone) ?? still).elements;
        for (let c = 0; c < 16; c++) m.elements[c] += (e[c] * x) / total;
      });
      m.invert();
      v.fromArray(this.pos, i * 3).applyMatrix4(m).toArray(position, k * 3);
      v.fromArray(nor, i * 3);
      const e = m.elements;
      v.set(e[0] * v.x + e[4] * v.y + e[8] * v.z, e[1] * v.x + e[5] * v.y + e[9] * v.z, e[2] * v.x + e[6] * v.y + e[10] * v.z).normalize().toArray(normal, k * 3);
      uv[k * 2] = this.uv[i * 2]; uv[k * 2 + 1] = this.uv[i * 2 + 1];
      const arms = this.pull[i].reduce((s, [b, x]) => s + (/^(arm|fore|hand)/.test(b) ? x : 0), 0);
      sew[k * 3] = this.sew[i * 2]; sew[k * 3 + 1] = this.sew[i * 2 + 1];
      sew[k * 3 + 2] = openness(fig, [this.pos[i * 3], this.pos[i * 3 + 1], this.pos[i * 3 + 2]], [nor[i * 3], nor[i * 3 + 1], nor[i * 3 + 2]], arms);
    }
    const g = new BufferGeometry();
    for (const [name, array, size] of [['position', position, 3], ['normal', normal, 3], ['uv', uv, 2], ['sew', sew, 3], ['skinIndex', skinIndex, 4], ['skinWeight', skinWeight, 4]] as const) g.setAttribute(name, new BufferAttribute(array, size));
    g.setIndex(new BufferAttribute(index, 1));
    return g;
  }
}
