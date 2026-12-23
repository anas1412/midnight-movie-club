import { BufferAttribute, BufferGeometry, CatmullRomCurve3, CircleGeometry, CylinderGeometry, DoubleSide, Group, MeshPhysicalMaterial, MeshStandardMaterial, SphereGeometry, TorusGeometry, TubeGeometry, Vector3, type Bone, type Material, type Object3D } from 'three';
import { add } from '../../render/geometry';
import { skipOcclusion } from '../../render/layers';
import type { SoftFit } from './hats';
import type { V3 } from '../sdf';

/** Things guests wear that are not cloth on the body: what hats are made of, eyeglasses, and small effects. Every one is fixed to a hat or the head. */
const { sin, cos, PI, abs, exp, sqrt, min, max } = Math;
const line = (n: number): number[] => Array.from({ length: n + 1 }, (_, i) => i / n);

/** A surface given point by point, with its texture laid out in metres. `closed` joins the ends of each row. */
export function surface(rows: number, cols: number, f: (r: number, c: number) => V3, closed = false): BufferGeometry {
  const pos: number[] = [], uv: number[] = [], idx: number[] = [], w = cols + 1;
  for (const r of line(rows)) {
    let d = 0, was: V3 | null = null;
    for (const c of line(cols)) { const p = f(r, c); if (was) d += Math.hypot(p[0] - was[0], p[1] - was[1], p[2] - was[2]); was = p; pos.push(...p); uv.push(d * 8, r * 0.8); }
  }
  for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) { const a = i * w + j; idx.push(a, a + 1, a + w, a + 1, a + w + 1, a + w); }
  // Whichever way it was swept, its outside faces out: the volume it holds is counted from its middle.
  const mid = [0, 1, 2].map((a) => { let s = 0; for (let i = a; i < pos.length; i += 3) s += pos[i]; return s / (pos.length / 3); });
  const P = (i: number, a: number): number => pos[i * 3 + a] - mid[a];
  let holds = 0;
  for (let t = 0; t < idx.length; t += 3) { const [a, b, c] = [idx[t], idx[t + 1], idx[t + 2]]; holds += P(a, 0) * (P(b, 1) * P(c, 2) - P(b, 2) * P(c, 1)) - P(a, 1) * (P(b, 0) * P(c, 2) - P(b, 2) * P(c, 0)) + P(a, 2) * (P(b, 0) * P(c, 1) - P(b, 1) * P(c, 0)); }
  if (holds < 0) for (let t = 0; t < idx.length; t += 3) [idx[t + 1], idx[t + 2]] = [idx[t + 2], idx[t + 1]];
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  if (closed) {
    // The first and last points of a row are the same place, and must shade as one.
    const n = g.getAttribute('normal'), a = new Vector3(), b = new Vector3();
    for (let i = 0; i <= rows; i++) { a.fromBufferAttribute(n, i * w).add(b.fromBufferAttribute(n, i * w + cols)).normalize(); n.setXYZ(i * w, a.x, a.y, a.z); n.setXYZ(i * w + cols, a.x, a.y, a.z); }
  }
  return g;
}

export const wire = (points: V3[], r: number, steps = 24): TubeGeometry => new TubeGeometry(new CatmullRomCurve3(points.map((p) => new Vector3(...p))), steps, r, 6);

/** A stiff peak round the front of a hat: `reach` out from a band `rx` by `rz`, `arc` radians to each side, drooping by `droop` at its edge. `base` is the height of the band at an angle from the front. */
export function peak(rx: number, rz: number, reach: number, arc: number, droop: number, thick: number, base: (a: number) => number = () => 0): BufferGeometry {
  return surface(28, 14, (r, c) => {
    // Round the section: out along the top, over the edge, and back underneath.
    const a = (r * 2 - 1) * arc, t = c * 2, over = t <= 1 ? t : 2 - t, wide = reach * max(0, cos((a / arc) * PI / 2)) ** 0.62;
    const u = sin(over * PI / 2), out = wide * u, y = base(a) - droop * (out / reach) ** 1.6 - 0.35 * droop * (a / arc) ** 2 + (t <= 1 ? thick / 2 : -thick / 2) * sqrt(max(0, 1 - over ** 6));
    return [(rx + out * 0.96) * sin(a), y, (rz + out) * cos(a)];
  });
}

/** How a soft hat is made: `high` it stands over the head, `panels` it is sewn from, the size of one `tile` of its cloth, and the peak its front is sewn down to. */
export interface SoftLook { high: number; panels: number; tile: number; peak?: { reach: number; arc: number; droop: number } }

/**
 * A soft hat: cloth gathered to a band, blousing out to a rim and over the top, lying on the head it was
 * draped on (hats.ts, drape). A beret or a flat cap. Its middle is `fit`'s.
 */
export function softHat(fit: SoftFit, look: SoftLook): { crown: BufferGeometry; peak: BufferGeometry | null; top: V3 } {
  const { high, panels, tile } = look, middle = fit.head(0, 0) + high, FRONT = PI / 2, ease = (v: number): number => { const t = min(1, max(0, v)); return t * t * (3 - 2 * t); };
  const at = (a: number, r: number): number => fit.head(cos(a) * r, sin(a) * r);
  // The peak leaves the band level with its front, and stands clear of the brow.
  const front = at(FRONT, fit.band(FRONT)) + 0.005, brim = (a: number): number => max(at(a, fit.band(a)) + 0.004, front - 0.004 * abs(a - FRONT));
  const crown = surface(26, 72, (k, c) => {
    const a = c * PI * 2, r0 = fit.band(a), r1 = fit.rim(a), low = at(a, r0);
    // The rim hangs down to follow the head outside the band; over a peak it is sewn to that instead.
    let edge = low + 0.011 + 0.75 * min(0, at(a, r1) - low);
    if (look.peak) { const d = abs(Math.atan2(sin(a - FRONT), cos(a - FRONT))); edge += (max(edge, brim(a) + 0.007) - edge) * ease((look.peak.arc - d) / 0.35); }
    if (k <= 0.12) return [cos(a) * r0, low - 0.006 + (k / 0.12) * 0.008, sin(a) * r0];
    let r: number, y: number;
    if (k <= 0.32) { const t = sin(((k - 0.12) / 0.2) * PI / 2); r = r0 + (r1 - r0) * t; y = low + 0.002 + (edge - low - 0.002) * t * t; }
    else {
      const t = ((k - 0.32) / 0.68) * PI / 2, soft = exp(-(((k - 0.4) / 0.16) ** 2));
      const seam = panels ? exp(-((sin((a * panels) / 2) / 0.1) ** 2)) * sin(2 * t) ** 0.7 : 0;
      r = r1 * cos(t) ** 0.72 * (1 + soft * (0.016 * sin(a * 5 + 1) + 0.01 * sin(a * 3 + 2)));
      y = edge + (middle - edge) * sin(t) ** 1.05 - 0.0028 * seam + 0.0016 * sin(a * 4 + k * 9) * sin(2 * t);
      // Cloth resting on something rounds over it: the higher of the two, with the corner between them eased.
      const over = at(a, r) + 0.01, e = 0.01, d = y - over;
      y = d >= e ? y : d <= -e ? over : over + (d + e) ** 2 / (4 * e);
    }
    return [cos(a) * r, y, sin(a) * r];
  }, true);
  // One cloth, laid flat over the top: its pattern runs straight across.
  const p = crown.getAttribute('position'), uv = crown.getAttribute('uv');
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / tile, (p.getZ(i) - p.getY(i) * 0.6) / tile);
  const last = p.count - 1;
  let bill: BufferGeometry | null = null;
  if (look.peak) {
    bill = peak(fit.band(FRONT) - 0.004, fit.band(FRONT) - 0.004, look.peak.reach, look.peak.arc, look.peak.droop, 0.0055, (a) => brim(FRONT - a));
    const q = bill.getAttribute('position'), w = bill.getAttribute('uv');
    for (let i = 0; i < q.count; i++) w.setXY(i, q.getX(i) / tile, q.getZ(i) / tile);
  }
  return { crown, peak: bill, top: [p.getX(last), p.getY(last), p.getZ(last)] };
}

/** A flat ribbon bow, as sewn over the join of a hat band. Its middle is at the origin, facing +z. */
export function ribbonBow(parent: Object3D, material: Material, at: { x: number; y: number; z: number; ry: number }, tall: number, long: number): void {
  const bow = new Group();
  bow.position.set(at.x, at.y, at.z);
  bow.rotation.y = at.ry;
  for (const side of [1, -1]) add(bow, surface(6, 12, (r, c) => {
    // A loop of ribbon pressed flat, a little wider at its fold.
    const t = c * PI * 2, x = side * (0.004 + (long / 2) * (0.5 - 0.5 * cos(t))), h = (r - 0.5) * tall * (0.72 + 0.3 * ((abs(x)) / (long / 2)) + 0.02 * cos(t));
    return [x, h, 0.0035 + 0.003 * sin(t) * side];
  }), material, { cast: false });
  add(bow, new CylinderGeometry(0.0055, 0.0055, tall * 0.96, 12), material, { z: 0.003, cast: false }).scale.set(1, 1, 0.75);
  parent.add(bow);
}

/** The same material seen from both sides, for a single thickness of ribbon or petal. */
const bothSides = (m: Material): Material => { const c = m.clone(); c.side = DoubleSide; return c; };

/** A bow tied in soft ribbon: two open loops drawn in at the knot, and two loose ends. Its middle is at the origin, facing +z; `long` is one loop's length. */
export function softBow(material: Material, long: number, tall: number): Group {
  const bow = new Group(), silk = bothSides(material), gather = (k: number): number => 0.34 + 0.66 * sin(min(1, k * 1.25) * PI / 2);
  for (const s of [1, -1]) {
    add(bow, surface(8, 30, (r, c) => {
      // Out along the front, round the end, and back behind; creased where it is pinched.
      const t = c * PI * 2, k = 0.5 - 0.5 * cos(t), v = r - 0.5, crease = 0.0016 * sin(v * PI * 5) * (1 - k);
      return [s * (0.003 + long * k * (1 - 0.1 * (2 * v) ** 2)), long * 0.2 * k + v * tall * gather(k), 0.004 + long * 0.27 * sin(t) * k ** 0.4 + crease];
    }), silk);
    add(bow, surface(8, 14, (r, k) => {
      const v = r - 0.5, end = k * (1 - 0.16 * (1 - abs(2 * v)));
      return [s * (0.002 + long * (0.62 * end + 0.1 * sin(end * PI))) + v * tall * 0.5 * gather(k), -long * 0.95 * end + s * v * tall * 0.45 * gather(k), 0.001 + long * 0.1 * sin(end * PI * 1.4) + 0.0016 * sin(v * PI * 4) * (1 - k)];
    }), silk);
  }
  add(bow, new SphereGeometry(1, 18, 12), material, { z: 0.005 }).scale.set(tall * 0.23, tall * 0.29, tall * 0.2);
  return bow;
}

/**
 * A beret: one round of felt, blousing out from a narrow band and flopping lower on one side. It stands on
 * its band, whose foot is at y = 0; `r` is how wide it spreads, `high` how far it stands over the band, and
 * `low` the angle, from +x towards +z, of the side it flops to.
 */
export function beret(band: number, r: number, high: number, low: number): BufferGeometry {
  const ease = (t: number): number => t * t * (3 - 2 * t);
  return surface(40, 80, (k, c) => {
    const a = c * PI * 2, flop = 0.5 + 0.5 * cos(a - low), full = r * (1 + 0.05 * flop);
    if (k < 0.12) return [cos(a) * band, -0.004 + (k / 0.12) * 0.012, sin(a) * band];
    let q: number, y: number, held: number;
    if (k < 0.42) {
      // Out underneath, gathered where it is sewn to the band.
      const t = (k - 0.12) / 0.3; held = t;
      q = band + (full - band) * sin(t * PI / 2); y = 0.008 + 0.01 * t * t + 0.0011 * sin(a * 18) * sin(t * PI);
    } else {
      // Round the edge and in over the top, almost flat, with a few soft dents.
      const u = min(1, (k - 0.42) / 0.58), t = (u * PI) / 2; held = 1 - u ** 1.6;
      q = full * max(0, cos(t)) ** 0.62; y = 0.018 + (high - 0.018) * sin(t) ** 0.8 + 0.0013 * sin(a * 3 + 1) * sin(2 * t);
    }
    return [cos(a) * q, y - 0.011 * flop * ease(max(0, min(1, held))), sin(a) * q];
  }, true);
}

/** A tassel hung by its cord: from the middle of a hat's top, over the edge, and down. */
export function tassel(parent: Group, material: Material, cord: V3[], long: number): void {
  add(parent, wire(cord, 0.0022, 20), material, { cast: false });
  const [x, y, z] = cord[cord.length - 1], g = new Group();
  g.position.set(x, y, z);
  add(g, new SphereGeometry(0.0085, 12, 8), material);
  add(g, new TorusGeometry(0.0072, 0.0018, 6, 14), material, { y: -0.0075, rx: PI / 2, cast: false });
  // The skirt is threads, hanging close together.
  add(g, surface(5, 48, (r, c) => { const a = c * PI * 2, q = 0.0068 + 0.0055 * r + 0.0011 * sin(a * 12) * (0.4 + r), d = 0.007 + r * long + 0.0014 * r * sin(a * 7); return [cos(a) * q, -d, -sin(a) * q]; }, true), material);
  parent.add(g);
}

const glass = (): MeshPhysicalMaterial => new MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: 0.06, roughness: 0.06, envMapIntensity: 1, depthWrite: false });

/** Round wire spectacles: `eye` is a lens's middle on the left, `back` where its arm hooks behind the ear. All in the head bone's own space. */
export function spectacles(head: Bone, metal: Material, eye: V3, r: number, yaw: number, over: V3[]): void {
  const lens = glass();
  for (const side of [1, -1]) {
    const rim = new Group();
    rim.position.set(side * eye[0], eye[1], eye[2]);
    rim.rotation.y = side * yaw;
    add(rim, new TorusGeometry(r, 0.0024, 8, 40), metal, { cast: false });
    skipOcclusion(add(rim, new CircleGeometry(r, 32), lens, { cast: false, receive: false }));
    // The pad that rests on the nose, on its little stalk.
    add(rim, new SphereGeometry(0.004, 8, 6), metal, { x: -side * r * 0.98, y: -r * 0.3, z: -0.007, cast: false }).scale.set(0.5, 1.2, 0.8);
    add(rim, new CylinderGeometry(0.0022, 0.0022, 0.009, 6), metal, { x: side * (r + 0.002), y: r * 0.12, cast: false });
    head.add(rim);
    const hinge: V3 = [side * (eye[0] + (r + 0.003) * cos(yaw)), eye[1] + r * 0.12, eye[2] - (r + 0.003) * sin(yaw)];
    add(head, wire([hinge, ...over.map((p): V3 => [side * p[0], p[1], p[2]])], 0.0019), metal, { cast: false });
  }
  const inner = eye[0] - r * cos(yaw), z = eye[2] + r * sin(yaw);
  add(head, wire([[inner, eye[1] + r * 0.16, z], [inner * 0.5, eye[1] + r * 0.42, z + 0.007], [-inner * 0.5, eye[1] + r * 0.42, z + 0.007], [-inner, eye[1] + r * 0.16, z]], 0.0022, 14), metal, { cast: false });
}

/** A single eyeglass, with its silk cord carried round the side of the head: `cord` starts at the rim. */
export function monocle(head: Bone, metal: Material, silk: Material, eye: V3, r: number, yaw: number, cord: V3[]): void {
  const rim = new Group();
  rim.position.set(...eye);
  rim.rotation.y = yaw;
  add(rim, new TorusGeometry(r, 0.0032, 10, 48), metal, { cast: false });
  // The milled edge that grips the brow, and the ring for the cord.
  add(rim, new TorusGeometry(r, 0.0022, 6, 48), metal, { z: -0.005, cast: false });
  add(rim, new TorusGeometry(0.0048, 0.0013, 6, 14), metal, { x: r * 0.94 + 0.004, y: -r * 0.42, cast: false });
  skipOcclusion(add(rim, new CircleGeometry(r, 36), glass(), { cast: false, receive: false }));
  head.add(rim);
  add(head, wire(cord, 0.0016, 36), silk, { cast: false });
}

/** A dealer's eyeshade: a peak of tinted celluloid bound at its edge. */
export function eyeshade(hat: Group, rx: number, rz: number): void {
  const celluloid = new MeshPhysicalMaterial({ color: 0x15784a, roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.08, transparent: true, opacity: 0.78, side: DoubleSide, emissive: 0x07301c });
  const reach = 0.075, arc = 1.3, droop = 0.05;
  const shade = add(hat, peak(rx, rz, reach, arc, droop, 0.0014), celluloid, { cast: false });
  skipOcclusion(shade);
  const edge = line(28).map((r): V3 => { const a = (r * 2 - 1) * arc, wide = reach * max(0, cos((a / arc) * PI / 2)) ** 0.62; return [(rx + wide * 0.96) * sin(a), -droop * (wide / reach) ** 1.6 - 0.35 * droop * (a / arc) ** 2, (rz + wide) * cos(a)]; });
  add(hat, wire(edge, 0.0024, 56), new MeshStandardMaterial({ color: 0x0c2c1c, roughness: 0.5 }), { cast: false });
}

/** A bookmaker's pencil, sharpened, lying from `a` (the point) to `b`. */
export function pencil(head: Bone, a: V3, b: V3): void {
  const from = new Vector3(...a), way = new Vector3(...b).sub(from), len = way.length(), g = new Group(), r = 0.0042;
  g.position.copy(from);
  g.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), way.normalize());
  const cut = 0.014;
  add(g, new CylinderGeometry(r, r, len - cut - 0.012, 6), new MeshStandardMaterial({ color: 0xb8402c, roughness: 0.45 }), { y: cut + (len - cut - 0.012) / 2 });
  add(g, new CylinderGeometry(r, 0.0012, cut * 0.75, 12), new MeshStandardMaterial({ color: 0xd9b98a, roughness: 0.8 }), { y: cut * 0.625 });
  add(g, new CylinderGeometry(0.0012, 0.0002, cut * 0.25, 8), new MeshStandardMaterial({ color: 0x24211f, roughness: 0.5 }), { y: cut * 0.125 });
  add(g, new CylinderGeometry(r * 1.05, r * 1.05, 0.012, 12), new MeshStandardMaterial({ color: 0xc9a24b, metalness: 1, roughness: 0.35 }), { y: len - 0.006 });
  head.add(g);
}
