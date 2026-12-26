import { BufferAttribute, BufferGeometry, CapsuleGeometry, Color, Float32BufferAttribute, Group, IcosahedronGeometry, Mesh, MeshPhysicalMaterial, SphereGeometry, TorusGeometry, Vector3 } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { seeded } from '../core/math';
import { add, turned } from '../render/geometry';
import type { Materials } from '../render/materials/library';

/** What there is to eat in the house. Every browser knows a treat by its place in this list: new ones go at the end. */
export interface Treat {
  name: string;
  of: string;
  /** Where it is served. */
  from: 'cart' | 'coffee';
  /** Picked out of its box with the other hand, or bitten into. */
  box: boolean;
  /** How high it is held, and how far out it is there. */
  grip: number; r: number;
  /** How many mouthfuls there are in it. */
  bites: number;
  /** How high its top is, whole and nearly gone: where the mouth goes. */
  top: [number, number];
}
export const TREATS: readonly Treat[] = [
  { name: 'Popcorn', of: 'Hot, with butter and salt', from: 'cart', box: true, grip: 0.055, r: 0.04, bites: 8, top: [0.13, 0.13] },
  { name: 'Roasted Peanuts', of: 'A paper bag of them, still warm', from: 'cart', box: true, grip: 0.045, r: 0.031, bites: 8, top: [0.115, 0.115] },
  { name: 'Toffee Apple', of: 'Red, glossy, on a stick', from: 'cart', box: false, grip: 0.035, r: 0.0045, bites: 5, top: [0.135, 0.128] },
  { name: 'Doughnut', of: 'Rolled in sugar', from: 'coffee', box: false, grip: 0.032, r: 0.021, bites: 5, top: [0.139, 0.078] },
  { name: '\u00c9clair', of: 'Chocolate and cream', from: 'coffee', box: false, grip: 0.036, r: 0.022, bites: 5, top: [0.17, 0.08] },
];

const { PI, cos, sin, min, max, hypot, sqrt, round } = Math;

/** One popped kernel, a clump of soft lobes. Shared: it is drawn by the hundred. */
export const kernel = ((): (() => BufferGeometry) => {
  let made: BufferGeometry | null = null;
  return () => made ??= mergeGeometries([[0, 0, 0, 1], [0.75, 0.25, 0.1, 0.72], [-0.55, 0.45, 0.35, 0.68], [0.05, 0.3, -0.75, 0.7], [-0.2, -0.45, 0.5, 0.6]].map(([x, y, z, r]) => new IcosahedronGeometry(r * 0.0068, 1).translate(x * 0.0068, y * 0.0068, z * 0.0068)));
})();
/** A peanut in its shell: two bulges and a waist. */
export const peanut = ((): (() => BufferGeometry) => {
  let made: BufferGeometry | null = null;
  return () => {
    if (made) return made;
    const g = new CapsuleGeometry(0.0062, 0.011, 5, 10), p = g.getAttribute('position'), v = new Vector3();
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const k = 0.82 + 0.2 * (v.y / 0.0075) ** 2 * (1 - min(1, (v.y / 0.0125) ** 6)) + 0.03 * sin(v.y * 1500); p.setXYZ(i, v.x * k, v.y, v.z * k); }
    g.computeVertexNormals();
    return (made = g);
  };
})();
/** `n` of something in one shape, heaped in a round `r` wide, `high` in the middle. */
export function heap(one: BufferGeometry, n: number, r: number, high: number, seed: number): BufferGeometry {
  const roll = seeded(seed);
  return mergeGeometries(Array.from({ length: n }, (_, i) => {
    const a = i * 2.39996, o = sqrt((i + 0.5) / n) * r, k = o / r;
    return one.clone().rotateX(roll() * 6.3).rotateY(roll() * 6.3).translate(cos(a) * o, high * (1 - k * k) + roll() * 0.006, sin(a) * o);
  }));
}

/** The four sides of a paper box open at the top, `foot` and `lip` its half widths, in `n` stripes a side: every other one of them, from `first`. */
export function stripes(foot: number, lip: number, tall: number, n: number, first: number, inside = false): BufferGeometry {
  const pos: number[] = [];
  for (let s = 0; s < 4; s++) for (let i = inside ? 0 : first; i < n; i += inside ? 1 : 2) {
    const c = cos((s * PI) / 2), q = sin((s * PI) / 2), at = (k: number, w: number, y: number, z: number): number[] => { const x = (k / n - 0.5) * 2 * w; return [x * c + z * q, y, z * c - x * q]; };
    // The lip is cut in points.
    const a = at(i, foot, 0, foot), b = at(i + 1, foot, 0, foot), e = at(i + 1, lip, tall, lip), d = at(i, lip, tall, lip), m = at(i + 0.5, lip * 1.012, tall + 0.008, lip * 1.012);
    for (const t of inside ? [[a, e, b], [a, d, e]] : [[a, b, e], [a, e, d], [d, e, m]]) for (const p of t) pos.push(...p);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  g.computeVertexNormals();
  return g;
}

/** Takes mouthfuls out of a solid: skin inside a bite is pushed in to its hollow, and shows what is under the skin. */
function bitten(g: BufferGeometry, bites: readonly { at: Vector3; r: number }[], skin: number, flesh: number): BufferGeometry {
  const p = g.getAttribute('position'), tint = new Float32Array(p.count * 3), v = new Vector3(), d = new Vector3(), a = new Color(skin), b = new Color(flesh);
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    let in_ = false;
    for (const { at, r } of bites) { d.copy(v).sub(at); const l = d.length(); if (l < r) { v.copy(at).addScaledVector(d, r / max(l, 1e-5)); in_ = true; } }
    p.setXYZ(i, v.x, v.y, v.z);
    (in_ ? b : a).toArray(tint, i * 3);
  }
  g.setAttribute('color', new BufferAttribute(tint, 3));
  g.computeVertexNormals();
  return g;
}

/** A treat in what it comes in, its foot at the origin. */
export class Snack {
  readonly group = new Group();
  private part: Mesh | null = null;
  private shown = -1;
  private skin: MeshPhysicalMaterial | null = null;

  constructor(mats: Materials, readonly which: number) {
    const g = this.group, { paper } = mats;
    if (which === 0) {
      const [f, l, t] = [0.031, 0.044, 0.128];
      add(g, stripes(f, l, t, 6, 0), paper); add(g, stripes(f, l, t, 6, 1), mats.felt(0xa01c1c)); add(g, stripes(f - 0.0008, l - 0.0008, t - 0.002, 1, 0, true), paper, { cast: false });
      this.part = add(g, heap(kernel(), 60, 0.041, 0.02, 5), mats.felt(0xf6e6b4));
    } else if (which === 1) {
      const brown = mats.leather(0xb08a56);
      add(g, turned([[0, 0], [0.024, 0], [0.027, 0.004], [0.0305, 0.05], [0.0335, 0.1], [0.0355, 0.112], [0.034, 0.1125], [0.032, 0.1], [0.029, 0.05], [0.024, 0.006], [0, 0.005]], 22), brown);
      this.part = add(g, heap(peanut(), 24, 0.027, 0.016, 9), mats.leather(0xcaa062));
    } else if (which === 2) {
      add(g, turned([[0, 0], [0.0042, 0.001], [0.0045, 0.09], [0, 0.09]], 10), mats.wood(0xc9a16a, 0.1));
      // Where the toffee ran down and set.
      add(g, turned([[0.0045, 0.07], [0.017, 0.069], [0.021, 0.071], [0.018, 0.0755], [0.006, 0.076]], 22), this.glaze(0x8e0f12), { cast: false });
    } else {
      // Held in a twist of waxed paper.
      add(g, turned([[0, 0], [0.006, 0.001], [0.016, 0.016], [0.0205, 0.032], [0.0235, 0.056], [0.027, 0.068], [0.0262, 0.0685], [0.0225, 0.056], [0.0195, 0.032], [0.013, 0.016], [0, 0.006]], 16).scale(1, 1, 0.92), paper);
    }
    this.fill(1);
  }
  private glaze(color: number): MeshPhysicalMaterial { return this.skin ??= new MeshPhysicalMaterial({ color, vertexColors: false, roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.06, envMapIntensity: 1.5 }); }

  /** Leaves `left` of it, 0 to 1. */
  fill(left: number): void {
    const { bites, box } = TREATS[this.which], n = round((1 - max(0, min(1, left))) * bites);
    if (n === this.shown) return;
    this.shown = n;
    const k = 1 - n / bites;
    if (box) {
      // It goes down in its box, which narrows.
      const [low, high, wide] = this.which ? [0.03, 0.106, 0.78] : [0.03, 0.124, 0.74];
      this.part!.position.y = low + (high - low) * k; this.part!.scale.set(wide + (1 - wide) * k, 1, wide + (1 - wide) * k); this.part!.visible = n < bites;
      return;
    }
    const shape = n >= bites ? null : this.which === 2 ? this.apple(n) : this.which === 3 ? this.ring(k) : this.roll(k);
    this.part?.geometry.dispose();
    if (!shape) { if (this.part) this.part.visible = false; return; }
    if (this.part) { this.part.geometry = shape; this.part.visible = true; }
    else this.part = add(this.group, shape, this.which === 2 ? this.coat(0.14, 1) : this.which === 3 ? this.coat(0.85, 0) : this.coat(0.55, 0.25));
  }
  private own: MeshPhysicalMaterial | null = null;
  private coat(roughness: number, clearcoat: number): MeshPhysicalMaterial { return this.own ??= new MeshPhysicalMaterial({ vertexColors: true, roughness, clearcoat, clearcoatRoughness: 0.06, envMapIntensity: 1.3 }); }

  private apple(n: number): BufferGeometry {
    const g = new SphereGeometry(0.036, 56, 40), p = g.getAttribute('position'), v = new Vector3();
    // An apple: dimpled at the stick and at the other end, a little squat.
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const o = hypot(v.x, v.z) / 0.036; p.setXYZ(i, v.x, v.y * (0.93 - 0.3 * max(0, 1 - o * 2.6) ** 1.5), v.z); }
    const bites = Array.from({ length: n }, (_, i) => { const a = [0, 0.95, -0.95, 0.1, 2.2][i], up = [0.35, 0.1, 0.15, -0.55, 0.3][i], out = 0.04; return { at: new Vector3(sin(a) * cos(up) * out, sin(up) * out, -cos(a) * cos(up) * out), r: 0.021 }; });
    return bitten(g, bites, 0xa80d12, 0xf5ecc8).translate(0, 0.104, 0);
  }
  /** What is left of a doughnut: an arc of it, its ends showing the crumb. */
  private ring(k: number): BufferGeometry {
    const R = 0.0285, r = 0.0165, arc = PI * 2 * k, whole = k > 0.99, skin = 0xc07a34, crumb = 0xf1d9a0, roll = seeded(31), sugar = new Color(0xfff6e6), c = new Color();
    const g = new TorusGeometry(R, r, 22, 60, arc).rotateZ(PI * 1.5 - arc / 2), p = g.getAttribute('position'), tint = new Float32Array(p.count * 3), v = new Vector3();
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); c.setHex(skin).lerp(new Color(0xe6b676), max(0, 1 - Math.abs(v.z) / 0.006) * 0.8); if (roll() > 0.55) c.lerp(sugar, 0.3 + 0.25 * roll()); c.toArray(tint, i * 3); }
    g.setAttribute('color', new BufferAttribute(tint, 3));
    const parts: BufferGeometry[] = [g];
    if (!whole) for (const s of [-1, 1]) {
      const a = PI * 1.5 + (s * arc) / 2, end = new SphereGeometry(r * 0.985, 20, 14).scale(1, 0.32, 1), q = new Float32Array(end.getAttribute('position').count * 3), e = new Color(crumb);
      for (let i = 0; i < q.length; i += 3) { e.setHex(crumb).multiplyScalar(0.86 + 0.16 * roll()).toArray(q, i); }
      end.setAttribute('color', new BufferAttribute(q, 3));
      parts.push(end.rotateZ(a).translate(cos(a) * R, sin(a) * R, 0));
    }
    return mergeGeometries(parts).translate(0, 0.094, 0);
  }
  /** What is left of an \u00e9clair: a finger of pastry with chocolate down its front, bitten off across the top. */
  private roll(k: number): BufferGeometry {
    const low = 0.034, high = 0.17 - 0.105 * (1 - k), r = 0.0195, rows = 34, round_ = 28, pos: number[] = [], tint: number[] = [], uv: number[] = [], idx: number[] = [], c = new Color(), whole = k > 0.99;
    for (let j = 0; j <= rows; j++) for (let i = 0; i <= round_; i++) {
      const u = j / rows, a = (i / round_) * PI * 2, y = low + (high - low) * min(1, u * 1.18), end = u * 1.18 - 1;
      // Rounded at both ends, unless the top is bitten away: then a ragged face of cream.
      const taper = whole ? sqrt(max(0, 1 - max(0, (y - high + r * 1.1) / (r * 1.1)) ** 2)) : end > 0 ? max(0, 1 - end / 0.18) : 1, foot = sqrt(max(0, 1 - max(0, (low + r - y) / r) ** 2)), w = r * taper * foot * (1 + 0.03 * sin(a * 9) * sin(y * 260));
      pos.push(sin(a) * w, y - (end > 0 && !whole ? 0.004 * (1 + sin(a * 3)) : 0), -cos(a) * w * 0.9); uv.push(i / round_, u);
      const front = -cos(a), choc = front > 0.25 + 0.12 * sin(y * 190) && y > low + 0.012;
      if (end > 0 && !whole) c.setHex(taper < 0.7 ? 0xfdf3d8 : 0xe8c388); else c.setHex(choc ? 0x2e140a : 0xc98f4a).multiplyScalar(choc ? 1 : 0.92 + 0.1 * sin(y * 310 + a * 4));
      tint.push(c.r, c.g, c.b);
    }
    for (let j = 0; j < rows; j++) for (let i = 0; i < round_; i++) { const q = j * (round_ + 1) + i; idx.push(q, q + 1, q + round_ + 1, q + 1, q + round_ + 2, q + round_ + 1); }
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new Float32BufferAttribute(uv, 2)); g.setAttribute('color', new Float32BufferAttribute(tint, 3)); g.setIndex(idx); g.computeVertexNormals();
    return g;
  }

  dispose(): void { this.part?.geometry.dispose(); this.own?.dispose(); this.skin?.dispose(); this.group.removeFromParent(); }
}
