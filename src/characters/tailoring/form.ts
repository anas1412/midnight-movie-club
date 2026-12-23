import { Matrix4, Quaternion, Euler, Vector3 } from 'three';
import { HANG } from '../pose';
import type { Rig } from '../rig';
import { fieldAt, type Field, type Prim, type V3 } from '../sdf';
import type { CharacterSpec } from '../spec';

/** One level of a dress form: its height, half its width, its depth in front and behind, and how square it is (2 is an oval). */
interface Knot { y: number; a: number; f: number; b: number; n: number }

/** Slopes for a curve through points that never overshoots them (Fritsch and Carlson). */
function slopes(s: number[], v: number[]): number[] {
  const n = s.length, d = Array.from({ length: n - 1 }, (_, i) => (v[i + 1] - v[i]) / (s[i + 1] - s[i]));
  return v.map((_, i) => {
    if (i === 0) return d[0];
    if (i === n - 1) return d[n - 2];
    if (d[i - 1] * d[i] <= 0) return 0;
    const h0 = s[i] - s[i - 1], h1 = s[i + 1] - s[i], w1 = 2 * h1 + h0, w2 = h1 + 2 * h0;
    return (w1 + w2) / (w1 / d[i - 1] + w2 / d[i]);
  });
}

const CHANNELS = ['y', 'a', 'f', 'b', 'n'] as const;

/**
 * A tailor's form: a smooth, shaped torso from the thighs to the top of the neck, that clothes are laid on.
 * A place on it is `s`, metres up its side (along the shoulder too), and `th`, the way round from the
 * middle of the front (0) by the wearer's left (a quarter turn) to the middle of the back (a half turn).
 */
export class Form {
  private s: number[] = [0];
  private m: Record<(typeof CHANNELS)[number], number[]>;
  /** `bust`: how far it stands out, the height of its fullest part, and how far round to each side that is. */
  constructor(private knots: Knot[], private bust: { out: number; y: number; th: number } | null = null) {
    for (let i = 1; i < knots.length; i++) this.s.push(this.s[i - 1] + Math.hypot(knots[i].y - knots[i - 1].y, knots[i].a - knots[i - 1].a));
    this.m = Object.fromEntries(CHANNELS.map((c) => [c, slopes(this.s, knots.map((k) => k[c]))])) as Form['m'];
  }

  /** The top of the form. */
  get length(): number { return this.s[this.s.length - 1]; }
  /** How far up the side knot `i` is. */
  knot(i: number): number { return this.s[i]; }

  level(s: number): Knot {
    const S = this.s, t = Math.max(0, Math.min(this.length, s));
    let i = 0;
    while (i < S.length - 2 && t > S[i + 1]) i++;
    const h = S[i + 1] - S[i], u = (t - S[i]) / h, u2 = u * u, u3 = u2 * u;
    const out = {} as Knot;
    for (const c of CHANNELS) {
      const p = this.knots[i][c], q = this.knots[i + 1][c], m = this.m[c];
      out[c] = (2 * u3 - 3 * u2 + 1) * p + (u3 - 2 * u2 + u) * h * m[i] + (3 * u2 - 2 * u3) * q + (u3 - u2) * h * m[i + 1];
    }
    return out;
  }

  /** How far up the side the height `y` is. */
  at(y: number): number {
    let lo = 0, hi = this.length;
    for (let i = 0; i < 26; i++) { const mid = (lo + hi) / 2; if (this.level(mid).y < y) lo = mid; else hi = mid; }
    return (lo + hi) / 2;
  }

  private bare(s: number, th: number): V3 {
    const k = this.level(s), si = Math.sin(th), co = Math.cos(th), d = co >= 0 ? k.f : k.b;
    let r = (Math.abs(si / k.a) ** k.n + Math.abs(co / d) ** k.n) ** (-1 / k.n);
    if (this.bust && co > 0) {
      // Rounded, sloping in gently from above and more quickly below. Cloth bridges the middle instead of dipping into it.
      const { out, y, th: at } = this.bust, up = k.y - y, turn = Math.abs(Math.atan2(si, co)), across = turn < at ? 0.72 + 0.28 * Math.exp(-(((turn - at) / 0.3) ** 2)) : Math.exp(-(((turn - at) / 0.46) ** 2));
      r += out * across * Math.exp(-((up / (up > 0 ? 0.058 : 0.04)) ** 2));
    }
    return [r * si, k.y, r * co];
  }

  /** The place itself, `e` metres out from the form, and the way the surface faces there. */
  point(s: number, th: number, e: number): { p: V3; n: V3 } {
    const h = 0.003, p = this.bare(s, th);
    const u0 = this.bare(Math.max(0, s - h), th), u1 = this.bare(Math.min(this.length, s + h), th), v0 = this.bare(s, th - h * 6), v1 = this.bare(s, th + h * 6);
    const ax = v1[0] - v0[0], ay = v1[1] - v0[1], az = v1[2] - v0[2], bx = u1[0] - u0[0], by = u1[1] - u0[1], bz = u1[2] - u0[2];
    let nx = by * az - bz * ay, ny = bz * ax - bx * az, nz = bx * ay - by * ax;
    const l = Math.hypot(nx, ny, nz) || 1, flip = nx * p[0] + nz * p[2] < 0 ? -1 : 1;
    nx *= flip / l; ny *= flip / l; nz *= flip / l;
    return { p: [p[0] + nx * e, p[1] + ny * e, p[2] + nz * e], n: [nx, ny, nz] };
  }

  /** The same for cloth whose distance from the form changes from place to place: it faces the way the folds do. */
  draped(s: number, th: number, e: (s: number, th: number) => number): { p: V3; n: V3 } {
    const h = 0.004, q = 0.025, at = (a: number, b: number): V3 => this.point(a, b, e(a, b)).p, here = this.point(s, th, e(s, th));
    const s0 = at(Math.max(0, s - h), th), s1 = at(Math.min(this.length, s + h), th), t0 = at(s, th - q), t1 = at(s, th + q);
    const a = [t1[0] - t0[0], t1[1] - t0[1], t1[2] - t0[2]], b = [s1[0] - s0[0], s1[1] - s0[1], s1[2] - s0[2]];
    const n: V3 = [b[1] * a[2] - b[2] * a[1], b[2] * a[0] - b[0] * a[2], b[0] * a[1] - b[1] * a[0]], l = Math.hypot(...n) || 1;
    const flip = n[0] * here.n[0] + n[1] * here.n[1] + n[2] * here.n[2] < 0 ? -1 : 1;
    return { p: here.p, n: [(n[0] * flip) / l, (n[1] * flip) / l, (n[2] * flip) / l] };
  }

  /** The way round to a spot `x` metres to the wearer's left of the middle of the front, at `s`. */
  round(s: number, x: number): number {
    const want = Math.min(Math.abs(x), this.level(s).a * 0.99999);
    let lo = 0, hi = Math.PI / 2;
    for (let i = 0; i < 24; i++) { const mid = (lo + hi) / 2; if (this.bare(s, mid)[0] < want) lo = mid; else hi = mid; }
    return Math.sign(x) * (lo + hi) / 2;
  }

  /** How far out from the form a point is, roughly: negative inside. */
  depth(p: V3): number {
    const k = this.level(this.at(p[1])), th = Math.atan2(Math.abs(p[0]), p[2]), q = this.bare(this.at(p[1]), th);
    return Math.hypot(p[0], p[2]) - Math.hypot(q[0], q[2]) + (p[1] > k.y + 0.002 ? 1 : 0);
  }
}

/** One arm as it hangs: its joints, and its bare radius at each. */
export interface Arm { shoulder: Vector3; elbow: Vector3; wrist: Vector3; r: [number, number, number]; hand: number }

/** A guest measured for clothes, standing. Heights are from the floor; `s` places are on the form. */
export interface Figure {
  form: Form;
  crotch: number; waist: number; hip: number;
  /** Under the arm, the end of the shoulder (on top, where a sleeve is set in), and where the shoulder meets the neck. */
  under: number; tip: number; neck: number;
  tipAt: V3; neckR: number;
  arm: Arm;
  leg: { x: number; hip: number; knee: number; ankle: number; r: [number, number, number]; foot: number };
  /** Bind pose to standing pose, for the bones that differ. Bones not listed stay as they were built. */
  pose: Map<string, Matrix4>;
  rig: Rig;
}

/** The pose a guest stands in, bone by bone. */
export function standing(rig: Rig): Map<string, Matrix4> {
  const out = new Map<string, Matrix4>(), turn = (name: string, e: Euler, parent?: Matrix4): Matrix4 => {
    const at = rig.rest(name), m = new Matrix4().makeRotationFromQuaternion(new Quaternion().setFromEuler(e));
    m.premultiply(new Matrix4().makeTranslation(at)).multiply(new Matrix4().makeTranslation(-at.x, -at.y, -at.z));
    if (parent) m.premultiply(parent);
    out.set(name, m);
    return m;
  };
  for (const [s, side] of [['L', 1], ['R', -1]] as const) {
    const arm = turn(`arm${s}`, new Euler(0, 0, -side * HANG.arm)), fore = turn(`fore${s}`, new Euler(0, -side * HANG.fore, 0), arm);
    turn(`hand${s}`, new Euler(0, -side * HANG.hand, 0), fore);
  }
  return out;
}

/** Takes a guest's measurements, and shapes a form to them: square shoulders, a clean chest, a waist. */
export function measure(spec: CharacterSpec, rig: Rig): Figure {
  const named = (n: string): Prim => { const p = spec.body.find((q) => q.name === n); if (!p) throw new Error(`${spec.name} has no ${n} to measure`); return p; };
  const radii = (n: string): [number, number] => { const r = named(n).radii; if (!r) throw new Error(`${n} is not a limb`); return r; };
  const torso: Field = { prims: spec.body.filter((p) => !p.paint && ['hips', 'spine', 'chest'].includes(p.bone)) };
  const head: Field = { prims: spec.body.filter((p) => !p.paint && p.bone === 'head') };
  const reach = (f: Field, y: number, dx: number, dz: number): number => {
    for (let r = 0.4; r > 0; r -= 0.003) if (fieldAt(f, dx * r, y, dz * r) <= 0) return r;
    return 0;
  };
  const [ra, rb] = radii('armL'), rc = radii('foreL')[1], [ta, tb] = radii('thighL'), tc = radii('shinL')[1], neckR = radii('neck')[0];
  const sh = rig.rest('armL'), hipJoint = rig.rest('thighL'), knee = rig.rest('shinL').y, ankle = rig.rest('footL').y;

  // The neck of the clothes stays a collar's height below the chin and jowls.
  const neckX = neckR + 0.012;
  let chin = 2;
  for (let y = sh.y - 0.02; y < sh.y + 0.4; y += 0.003) if (reach(head, y, 0.7, 0.7) >= neckX * 0.9 || reach(head, y, 0, 1) >= neckX * 1.05) { chin = y; break; }
  const tipX = sh.x + ra * 0.22;
  const neckY = Math.min(sh.y + ra * 0.96 + 0.3 * (tipX - neckX), chin - 0.03), tipY = Math.min(sh.y + ra * 0.96, neckY - 0.16 * (tipX - neckX));
  const underY = sh.y - ra - 0.022, waistY = rig.rest('spine').y + (rig.rest('chest').y - rig.rest('spine').y) * 0.22;
  const hipY = hipJoint.y + 0.03, crotchY = hipJoint.y - 0.05;

  const body = (y: number, ease: number): { a: number; f: number; b: number } => {
    const at = (dx: number, dz: number): number => Math.max(reach(torso, y - 0.012, dx, dz), reach(torso, y, dx, dz), reach(torso, y + 0.012, dx, dz)) + ease;
    return { a: at(1, 0), f: at(0, 1), b: at(0, -1) };
  };
  const chest = body(underY, 0.01), waist = body(waistY, 0.007), hips = body(hipY, 0.008);
  const legs = { a: hipJoint.x + ta + 0.01, f: ta + 0.012, b: ta + 0.014 };
  const full = (p: { a: number; f: number; b: number }, q: { a: number; f: number; b: number }): { a: number; f: number; b: number } => ({ a: Math.max(p.a, q.a), f: Math.max(p.f, q.f), b: Math.max(p.b, q.b) });
  // The chest is carried up clean to the collar bones, instead of rounding away under them.
  const breast = { a: (chest.a + tipX) / 2, f: Math.max(body(sh.y, 0.008).f, chest.f * 0.95), b: Math.max(body(sh.y, 0.008).b, chest.b * 0.98) };
  const lap = full(hips, legs), nip = spec.wear.bust ? 0.8 : 0.9;
  const knots: Knot[] = [
    { y: knee + 0.02, ...legs, n: 2.2 },
    { y: crotchY, ...full(legs, { a: lap.a * 0.99, f: lap.f * 0.96, b: lap.b * 0.97 }), n: 2.2 },
    { y: hipY, ...lap, n: 2.25 },
    { y: waistY, a: Math.max(waist.a, chest.a * nip), f: Math.max(waist.f, chest.f * (nip + 0.03)), b: Math.max(waist.b, chest.b * (nip - 0.02)), n: 2.3 },
    { y: underY, ...chest, n: 2.35 },
    { y: sh.y - ra * 0.1, ...breast, n: 2.3 },
    { y: tipY, a: tipX, f: Math.max(neckX + 0.006, breast.f * 0.8), b: Math.max(neckX + 0.01, breast.b * 0.86), n: 2.1 },
    { y: neckY, a: neckX, f: neckX, b: neckX, n: 2 },
    { y: neckY + 0.07, a: neckR + 0.006, f: neckR + 0.012, b: neckR + 0.002, n: 2 },
  ];
  for (let i = 1; i < knots.length; i++) knots[i].y = Math.max(knots[i].y, knots[i - 1].y + 0.006);
  const form = new Form(knots, spec.wear.bust ? { out: spec.wear.bust, y: underY + 0.004, th: 0.56 } : null), pose = standing(rig);
  const place = (n: string, by: string): Vector3 => rig.rest(n).clone().applyMatrix4(pose.get(by)!);
  return {
    form, crotch: form.knot(1), hip: form.knot(2), waist: form.knot(3), under: form.knot(4), tip: form.knot(6) + 0.016, neck: form.knot(7),
    tipAt: [tipX, tipY, 0], neckR,
    arm: { shoulder: sh.clone(), elbow: place('foreL', 'armL'), wrist: place('handL', 'foreL'), r: [ra, rb, rc], hand: Math.max(...(named('handL').radii ?? [0])) },
    leg: { x: hipJoint.x, hip: hipJoint.y, knee, ankle, r: [ta, tb, tc], foot: radii('footL')[0] },
    pose, rig,
  };
}
