import { Vector3 } from 'three';
import type { V3 } from '../sdf';
import { mirrored, type Border, type Cloth, type Cover, type Pt, type Pull, type SheetOptions } from './cloth';
import type { Figure } from './form';
import type { Fabric } from './wear';

/** Asks for more of a cloth. */
export type Bolt = (f: Fabric) => Cloth;

export const ramp = (a: number, b: number, v: number): number => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
export const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
export const line = (n: number): number[] => Array.from({ length: n + 1 }, (_, i) => i / n);
const { PI, sin, cos, exp, abs, max, min, hypot } = Math;
const QUARTER = PI / 2;

/** A small disc sewn on: where, facing which way, on which bone. */
export interface Button { at: V3; out: V3; w: Pull; size: number; color: number; on?: [number, number] }

/** How a garment for the body is cut. Heights are places on the form. */
export interface TorsoCut {
  /** How far out from the form it is worn. */
  e: number;
  hem(th: number): number;
  /** Half the opening at height `y`: negative where the fronts overlap. Without it the front is closed. */
  edge?: (y: number) => number;
  /** How deep the armhole is cut into the front and the back, as angles; where it ends on the shoulder and under the arm. */
  scye: { front: number; back: number; tip: number; under: number };
  /** The armhole takes a sleeve, or is finished as an edge. */
  armhole: Border;
  /** The neck is finished as an edge, or a collar is sewn over it. */
  neckline: Border;
  /** Extra shape, out from the form. */
  shape?: (s: number, th: number) => number;
  middle?: Border;
  /** How far past the middle the fronts lie over each other, where that is further than a buttonhole's worth. */
  lapped?: number;
  /** Below this height the fronts are one piece, with no opening. */
  joined?: number;
}

/** Lays pieces of cloth on a guest's form. `cell` is about how far apart the points of the finest cloth are. */
export class Cutter {
  constructor(readonly fig: Figure, readonly cell: number) {}
  /** How many steps cover `d` metres. */
  steps(d: number, least = 2, size = this.cell): number { return max(least, Math.round(d / size)); }

  /** Which bones move the cloth over the body. It depends only on the place, so every layer moves as one. */
  body(p: V3): Pull {
    const { rig, leg } = this.fig, [x, y, z] = p, hy = rig.rest('hips').y, sy = rig.rest('spine').y, cy = rig.rest('chest').y;
    const up = ramp(hy + 0.3 * (sy - hy), sy + 0.3 * (cy - sy), y), top = ramp(cy - 0.5 * (cy - sy), cy + 0.02, y);
    // The point of the shoulder goes part of the way with the arm.
    const t = this.fig.tipAt, arm = 0.42 * exp(-((hypot(abs(x) - t[0], y - t[1], z - t[2]) / 0.05) ** 2));
    const thigh = ramp(leg.hip + 0.045, leg.hip - 0.06, y), left = ramp(-0.05, 0.05, x), k = 1 - arm;
    return [['hips', (1 - up) * (1 - thigh) * k], ['spine', up * (1 - top) * k], ['chest', up * top * k], [x > 0 ? 'armL' : 'armR', arm], ['thighL', thigh * left * (1 - up)], ['thighR', thigh * (1 - left) * (1 - up)]];
  }

  /** A point on the form, `e` out from it. */
  lay(s: number, th: number, e: number, uv: [number, number]): Pt {
    const { p, n } = this.fig.form.point(s, th, e);
    return { p, n, uv, w: this.body(p), on: [s, th] };
  }
  /** The same, given as seen from the front: `x` to the wearer's left, at height `y`. */
  front(x: number, y: number, e: number, uv: [number, number] = [x, y]): Pt {
    const s = this.fig.form.at(y);
    return this.lay(s, this.fig.form.round(s, x), e, uv);
  }

  /** The same on the back, `x` still to the wearer's left. */
  behind(x: number, y: number, e: number, uv: [number, number] = [x, y]): Pt {
    const s = this.fig.form.at(y), want = min(abs(x), this.fig.form.level(s).a * 0.999);
    let lo = 0, hi = QUARTER;
    for (let i = 0; i < 20; i++) { const mid = (lo + hi) / 2; if (this.fig.form.point(s, PI - mid, 0).p[0] < want) lo = mid; else hi = mid; }
    return this.lay(s, (x < 0 ? -1 : 1) * (PI - lo), e, uv);
  }

  /** Both sides at once. */
  pair(c: Cloth, grid: Pt[][], o?: SheetOptions): void { c.sheet(grid, o); c.sheet(mirrored(grid), o); }

  /**
   * The body of a garment: two fronts and a back, sewn at the sides and along the shoulders.
   * Returns the left armhole, from under the arm up the front to the shoulder and down the back.
   */
  torso(front: Cloth, back: Cloth, c: TorsoCut): Pt[] {
    const { form } = this.fig, { scye } = c, top = this.fig.neck, NB = this.steps(0.13, c.armhole === 'free' ? 16 : 10), NC = this.steps(top - scye.tip, 3), NA = this.steps(scye.under - c.hem(QUARTER), 6, this.cell * 1.15);
    const rows: { s(th: number): number; dip: number; arm: boolean }[] = [];
    for (let i = 0; i < NA; i++) rows.push({ s: (th) => mix(c.hem(th), scye.under, i / NA), dip: 0, arm: false });
    for (let i = 0; i <= NB; i++) { const f = (PI * i) / NB, s = mix(scye.under, scye.tip, (1 - cos(f)) / 2); rows.push({ s: () => s, dip: sin(f) ** 0.8, arm: i > 0 && i < NB }); }
    for (let i = 1; i <= NC; i++) { const s = mix(scye.tip, top, i / NC); rows.push({ s: () => s, dip: 0, arm: false }); }
    const arc = (s: number, a: number, b: number): number => {
      let d = 0, q = form.point(s, a, c.e).p;
      for (let i = 1; i <= 6; i++) { const r = form.point(s, a + ((b - a) * i) / 6, c.e).p; d += hypot(r[0] - q[0], r[2] - q[2]); q = r; }
      return b < a ? -d : d;
    };
    const NU = this.steps(0.26, 8, this.cell * 1.15), shape = c.shape ?? ((): number => 0);
    const whole = (y: number): boolean => c.joined !== undefined && y < c.joined;
    const piece = (isBack: boolean, lap: number): Pt[][] => rows.map((row) => {
      const mid = row.s(isBack ? PI : 0);
      let from = isBack ? PI : 0;
      if (!isBack && c.edge) {
        // The edge is found where it is: the hem may dip or curve away there.
        let th = 0, s = mid;
        for (let k = 0; k < 4; k++) { th = form.round(s, min(c.edge(form.level(s).y), form.level(s).a)); s = row.s(abs(th)); }
        from = th;
      }
      const to = QUARTER + (isBack ? scye.back : -scye.front) * row.dip, start = arc(mid, isBack ? PI : 0, from);
      let u = start, last: V3 | null = null;
      return line(NU).map((t) => {
        const th = mix(from, to, t), s = row.s(abs(th)), at = form.level(s), over = whole(at.y) ? 0 : lap * exp(-((max(0, abs(at.a * sin(th)) - (c.lapped ?? 0)) / 0.03) ** 2));
        const { p, n } = form.draped(s, th, (a, b) => c.e + over + shape(a, abs(b))), q: Pt = { p, n, uv: [0, s], w: this.body(p), on: [s, th] };
        if (last) u += hypot(q.p[0] - last[0], q.p[1] - last[1], q.p[2] - last[2]) * (isBack ? -1 : 1);
        last = q.p; q.uv = [u, s];
        return q;
      });
    });
    const outer = (i: number): Border => (rows[i].arm ? c.armhole : 'seam');
    const f = piece(false, c.edge ? (c.lapped ? 0.0022 : 0.0016) : 0), b = piece(true, 0);
    const fo: SheetOptions = { faced: true, borders: ['free', c.edge ? 'none' : c.neckline, c.edge ? (i): Border => (whole(form.level(rows[i].s(0)).y) ? 'none' : 'free') : c.middle ?? 'none', outer] };
    front.sheet(f, fo);
    front.sheet(mirrored(c.edge ? piece(false, -0.0012) : f), fo);
    this.pair(back, b, { faced: true, borders: ['free', c.neckline, c.middle ?? 'none', outer] });
    const hole = rows.map((_, i) => i).filter((i) => i >= NA && i <= NA + NB);
    return [...hole.map((i) => f[i][NU]), ...hole.slice(1, -1).reverse().map((i) => b[i][NU])];
  }

  /** What a garment cut like this hides of the layers under it. */
  cover(c: TorsoCut): Cover {
    const { form } = this.fig, m = 0.012;
    return (s, th) => {
      const a = abs(th) > PI ? 2 * PI - abs(th) : abs(th);
      if (s < c.hem(a) + m || s > this.fig.neck - m) return false;
      const k = form.level(s), x = form.point(s, a, 0).p[0];
      if (a < QUARTER && c.edge) { const e = c.edge(k.y); if (e > -0.004 && x < e + 0.045) return false; }
      if (c.armhole === 'seam') return true;
      if (s > c.scye.tip - m) return a > QUARTER ? s > c.scye.tip + m : s > c.scye.tip + m;
      const f = Math.acos(1 - 2 * max(0, min(1, (s - c.scye.under) / (c.scye.tip - c.scye.under)))), dip = s > c.scye.under - m ? max(sin(f) ** 0.8, 0.25) : 0;
      return dip === 0 || (a < QUARTER ? a < QUARTER - c.scye.front * dip - 0.16 : a > QUARTER + c.scye.back * dip + 0.16);
    };
  }

  /** The middle of the left arm `d` metres down from the shoulder, and which way it runs there. The elbow is a bend, not a corner. */
  private axis(d: number): { c: Vector3; t: Vector3 } {
    const { shoulder: S, elbow: E, wrist: W } = this.fig.arm, l1 = S.distanceTo(E), u = E.clone().sub(S).normalize(), v = W.clone().sub(E).normalize(), b = 0.05;
    if (d <= l1 - b) return { c: S.clone().addScaledVector(u, d), t: u };
    if (d >= l1 + b) return { c: E.clone().addScaledVector(v, d - l1), t: v };
    const k = (d - l1 + b) / (2 * b), p = E.clone().addScaledVector(u, -b), q = E.clone().addScaledVector(v, b);
    return { c: p.multiplyScalar((1 - k) ** 2).addScaledVector(E, 2 * k * (1 - k)).addScaledVector(q, k * k), t: u.clone().lerp(v, k).normalize() };
  }
  get armLength(): number { const a = this.fig.arm; return a.shoulder.distanceTo(a.elbow) + a.elbow.distanceTo(a.wrist); }
  bare(d: number): number {
    const a = this.fig.arm, l1 = a.shoulder.distanceTo(a.elbow), l2 = a.elbow.distanceTo(a.wrist);
    return d < l1 ? mix(a.r[0], a.r[1], d / l1) : mix(a.r[1], a.r[2], min(1.2, (d - l1) / l2));
  }
  /** How wide a cuff is `d` metres down: it has to go over the hand. */
  cuff(d: number): number { return max(this.bare(d) + 0.0085, d > this.armLength * 0.9 ? this.fig.arm.hand + 0.0055 : 0); }
  private armPull(d: number): Pull {
    const l1 = this.fig.arm.shoulder.distanceTo(this.fig.arm.elbow), k = ramp(l1 - 0.045, l1 + 0.045, d);
    return [['armL', 1 - k], ['foreL', k]];
  }

  /** A point round the left arm: `d` down it, `r` out, and `g` round: 0 against the body, a quarter turn to the front, a half outside. */
  round(d: number, g: number, r: number, e: number): Pt {
    const { c, t } = this.axis(d), o = new Vector3(1, 0, 0).addScaledVector(t, -t.x).normalize(), f = new Vector3(0, 0, 1).addScaledVector(t, -t.z);
    f.addScaledVector(o, -f.dot(o)).normalize();
    const n = o.multiplyScalar(-cos(g)).addScaledVector(f, sin(g)), p = c.addScaledVector(n, r);
    // Where the arm hangs against the body, the sleeve is pressed flat between them.
    const deep = e - this.fig.form.depth([p.x, p.y, p.z]), h = hypot(p.x, p.z) || 1;
    if (deep > 0 && deep < 0.09) { p.x += (p.x / h) * deep; p.z += (p.z / h) * deep; }
    return { p: [p.x, p.y, p.z], n: [n.x, n.y, n.z], uv: [(g - PI) * 0.06, -d], w: this.armPull(d) };
  }

  /**
   * A sleeve, set into the armhole `hole`: it leaves the shoulder the way the shoulder was going, turns over the
   * top of the arm and falls. `radius` is how wide it is, `d` metres down. It ends at `end`.
   */
  sleeve(c: Cloth, hole: Pt[], e: number, end: number, radius: (d: number, g: number) => number, last: Border): void {
    const n = hole.length, NB = n / 2, form = this.fig.form, axisDrop = -this.axis(0).t.y;
    const under = (this.fig.arm.shoulder.y - form.level(form.at(hole[0].p[1])).y) / axisDrop + 0.022, CAP = this.steps(0.1, 6, this.cell * 0.9);
    const ring = (d: number): Pt[] => Array.from({ length: n }, (_, j) => { const g = (PI * j) / NB; const q = this.round(d, g, radius(d, g), e); q.uv = [(g - PI) * radius(d, PI) * 1.0, -d]; return q; });
    const first = ring(under), t = this.axis(under).t, grid: Pt[][] = [];
    for (let i = 0; i < CAP; i++) {
      const k = i / CAP, k2 = k * k, k3 = k2 * k;
      grid.push(hole.map((h, j) => {
        const g = (PI * j) / NB, high = (1 - cos(g)) / 2, q = first[j], L = hypot(q.p[0] - h.p[0], q.p[1] - h.p[1], q.p[2] - h.p[2]) * 1.15;
        const out = new Vector3(high ** 0.6 * 1.0, -(1 - high) * 0.9 - 0.12, sin(g) * 0.35).normalize();
        const h00 = 2 * k3 - 3 * k2 + 1, h10 = k3 - 2 * k2 + k, h01 = 3 * k2 - 2 * k3, h11 = k3 - k2;
        const at = (a: 0 | 1 | 2): number => h00 * h.p[a] + h10 * L * out.getComponent(a) + h01 * q.p[a] + h11 * L * t.getComponent(a);
        // A little wadding rolls the top of the sleeve up over the seam.
        const rope = 0.003 * high * high * sin(PI * min(1, k * 2.5)) * (i ? 1 : 0);
        const w = new Map(h.w.map(([b, x]) => [b, x * (1 - ramp(0, 1, k * 1.25))]));
        w.set('armL', (w.get('armL') ?? 0) + ramp(0, 1, k * 1.25));
        return { p: [at(0), at(1) + rope, at(2)] as V3, n: [mix(h.n[0], q.n[0], k), mix(h.n[1], q.n[1], k), mix(h.n[2], q.n[2], k)] as V3, uv: [q.uv[0], -under * k - (1 - k) * (under - L)] as [number, number], w: [...w] };
      }));
    }
    const N = this.steps(end - under, 8, this.cell * 0.72);
    for (let i = 0; i <= N; i++) grid.push(ring(mix(under, end, i / N)));
    this.pair(c, grid, { tube: true, borders: ['seam', last, 'none', 'none'] });
  }

  /** A band round the arm: a cuff or a roll. */
  band(c: Cloth, from: number, to: number, radius: (d: number, g: number) => number, e: number, borders: [Border, Border] = ['free', 'free']): void {
    const N = this.steps(to - from, 3, this.cell * 0.7), M = this.steps(0.36, 16);
    this.pair(c, line(N).map((k) => Array.from({ length: M }, (_, j) => { const g = (2 * PI * j) / M, d = mix(from, to, k); const q = this.round(d, g, radius(d, g), e); q.uv = [(g - PI) * radius(d, PI), -d]; return q; })), { tube: true, borders: [...borders, 'none', 'none'], thick: 0.0022 });
  }

  /** How sleeve cloth gathers: squeezed in the crook of the elbow, dragged slack above it, resting on the cuff. */
  crumple(d: number, g: number, end: number, deep = 1): number {
    const a = this.fig.arm, el = a.shoulder.distanceTo(a.elbow), crook = max(0, sin(g)), x = d - el;
    const pleat = (v: number): number => (0.5 + 0.5 * cos(v)) ** 1.6 - 0.4;
    return deep * (0.0062 * exp(-((x / 0.05) ** 2)) * crook * pleat(x * 150 + 2.2 * cos(g) + 0.6)
      + 0.0028 * exp(-(((x + 0.075) / 0.06) ** 2)) * pleat(x * 95 + 3.4 * g) * (0.4 + 0.6 * crook)
      + 0.0030 * exp(-(((d - end + 0.035) / 0.03) ** 2)) * pleat(d * 170 + 1.3 * sin(g * 2)));
  }

  /** A flat piece laid on the front, given as a grid of (x, y) spots. */
  patch(c: Cloth, at: (u: number, v: number) => [number, number], e: (u: number, v: number) => number, size: [number, number], o: SheetOptions = {}, both = true): void {
    const U = this.steps(size[0], 3, this.cell * 0.8), V = this.steps(size[1], 2, this.cell * 0.7);
    const grid = line(V).map((v) => line(U).map((u) => { const [x, y] = at(u, v); return this.front(x, y, e(u, v), [x, y]); }));
    const opts: SheetOptions = { borders: ['free', 'free', 'free', 'free'], thick: 0.0022, ...o };
    if (both) this.pair(c, grid, opts); else c.sheet(grid, opts);
  }

  /** A button on the front of the body. */
  button(x: number, y: number, e: number, size: number, color: number): Button {
    const q = this.front(x, y, e);
    return { at: q.p, out: q.n, w: q.w, size, color, on: q.on };
  }

  /** Links or beads threaded along `path`, hanging in front of the cloth. */
  thread(c: Cloth, path: Pt[], gap: number, bead: number, link: boolean): void {
    let carry = 0, count = 0;
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1], b = path[i], d = hypot(b.p[0] - a.p[0], b.p[1] - a.p[1], b.p[2] - a.p[2]);
      for (; carry <= d; carry += gap, count++) {
        const k = d ? carry / d : 0, at = a.p.map((v, j) => mix(v, b.p[j], k)) as V3, n = new Vector3(...a.n).normalize();
        const t = new Vector3(b.p[0] - a.p[0], b.p[1] - a.p[1], b.p[2] - a.p[2]).normalize(), x = new Vector3().crossVectors(n, t).normalize();
        if (link) this.ring(c, at, t, count % 2 ? x : n, a.w, bead * 1.25, bead * 0.72, bead * 0.3);
        else c.sheet(line(6).map((q) => Array.from({ length: 8 }, (_, j) => {
          const u = (PI * 2 * j) / 8, s = sin(PI * q), v = t.clone().multiplyScalar(-cos(PI * q)).addScaledVector(x, s * cos(u)).addScaledVector(n, s * sin(u));
          return { p: [at[0] + v.x * bead, at[1] + v.y * bead, at[2] + v.z * bead] as V3, n: [v.x, v.y, v.z] as V3, uv: [0, 0] as [number, number], w: a.w };
        })), { tube: true, faced: true });
      }
      carry -= d;
    }
  }

  /** An oval ring of wire: `long` half-length along `t`, `wide` half-width along `x`. */
  ring(c: Cloth, at: V3, t: Vector3, x: Vector3, w: Pull, long: number, wide: number, thick: number, around = 10): void {
    const z = new Vector3().crossVectors(t, x).normalize();
    c.sheet(line(around).map((q) => Array.from({ length: 5 }, (_, j) => {
      const a = PI * 2 * q, u = (PI * 2 * j) / 5, r = t.clone().multiplyScalar(cos(a)).addScaledVector(x, sin(a));
      const n = r.clone().multiplyScalar(cos(u)).addScaledVector(z, sin(u)), p = t.clone().multiplyScalar(cos(a) * long).addScaledVector(x, sin(a) * wide).addScaledVector(n, thick);
      return { p: [at[0] + p.x, at[1] + p.y, at[2] + p.z] as V3, n: [n.x, n.y, n.z] as V3, uv: [0, 0] as [number, number], w };
    })), { tube: true, faced: true });
  }
}
