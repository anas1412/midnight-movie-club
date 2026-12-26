import { BufferAttribute, BufferGeometry, Mesh, MeshPhysicalMaterial, SphereGeometry, TorusGeometry, Vector3, type Material } from 'three';
import { ARM_DROP } from './cast/build';
import { weigh } from './body';
import { surface } from './cast/fittings';
import { nails } from './cast/paws';
import { JOINTS } from './grasp';
import { meshField } from './mesher';
import type { Rig } from './rig';
import { fieldAt, type Prim, type V3 } from './sdf';
import type { CharacterSpec } from './spec';
import type { Wear } from './tailoring/wear';

/**
 * What is worn on the hands and feet. A glove or a shoe takes the place of the paw, claws and all: the paw is not
 * made while it is on, so nothing has to fit over anything. Each is one pattern, cut to the guest's own wrist or
 * ankle, so whatever one guest wears any other can.
 */

const { sin, cos, PI, abs, min, max, sqrt } = Math;
const mix = (a: number, b: number, k: number): number => a + (b - a) * k;
const ramp = (a: number, b: number, v: number): number => { const t = max(0, min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

/** How far above the ankle a sock comes, and how far up the arm from the wrist a glove does. */
export const SOCK = 0.055, CUFF = 0.05;

/** The guest's body without the hands and feet that something is worn in place of. */
export function bodyOf(spec: CharacterSpec): Prim[] {
  const gone = (p: Prim): boolean => p.fine && ((!!spec.wear.gloves && p.bone.startsWith('hand')) || (!!spec.wear.shoes && p.bone.startsWith('foot')));
  return spec.body.filter((p) => !gone(p));
}

/** The guest's foot as a shoemaker needs it, seen from the ankle: the floor, the ankle's thickness, how far the shoe goes forward and back, and half its width. */
interface Last { floor: number; r: number; knee: number; shin: number; front: number; back: number; half: number }
function lastOf(spec: CharacterSpec): Last {
  const shin = spec.body.find((p) => p.name === 'shinL')!.radii!, foot = spec.body.filter((p) => p.bone === 'footL'), r = shin[1];
  const half = max(foot.find((p) => p.name === 'footL')!.radii![0], r + 0.008), reach = max(...foot.map((p) => p.max[2]));
  return { floor: -spec.legs.ankle, r, knee: shin[0], shin: spec.legs.shin, front: max(half * 3, min(half * 3.6, reach)), back: half + 0.003, half };
}

/** The ends of whatever is on the left foot that can meet the floor, as balls seen from the ankle (animator.ts). */
export function soleOf(spec: CharacterSpec): { y: number; z: number; r: number }[] {
  if (!spec.wear.shoes) return spec.body.filter((p) => p.bone === 'footL' && p.ends && !p.paint).flatMap((p) => p.ends!.map((e, i) => ({ y: e[1] - spec.legs.ankle, z: e[2], r: p.radii![i] })));
  const l = lastOf(spec), r = 0.006;
  return [-l.back + r, l.front * 0.66, l.front - 0.012].map((z) => ({ y: l.floor + r, z, r }));
}

const plain = (color: number, roughness: number, clearcoat = 0, metalness = 0): Material => new MeshPhysicalMaterial({ color, roughness, clearcoat, clearcoatRoughness: 0.12, metalness });
const dim = (c: number, k: number): number => (Math.round(((c >> 16) & 255) * k) << 16) | (Math.round(((c >> 8) & 255) * k) << 8) | Math.round((c & 255) * k);

/** A round cord through some points, closed at its ends by its thinness. A `flat` one is a ribbon, that many times as wide, `lies` being the way across it. */
function cord(points: V3[], r: number, flat = 1, lies?: V3): BufferGeometry {
  const p = points.map((q) => new Vector3(...q));
  return surface(p.length - 1, 6, (v, c) => {
    const i = Math.round(v * (p.length - 1)), way = p[min(p.length - 1, i + 1)].clone().sub(p[max(0, i - 1)]).normalize(), a = c * 2 * PI;
    const side = lies ? new Vector3(...lies) : new Vector3().crossVectors(way, abs(way.y) > 0.9 ? new Vector3(0, 0, 1) : new Vector3(0, 1, 0)).normalize(), up = new Vector3().crossVectors(side, way);
    return p[i].clone().addScaledVector(side, cos(a) * r * flat).addScaledVector(up, sin(a) * r).toArray() as V3;
  }, true);
}

/** A left shoe, made on the last, as pieces and what each is made of. */
function shoe(l: Last, w: NonNullable<Wear['shoes']>): [BufferGeometry, Material][] {
  const out: [BufferGeometry, Material][] = [], low = w.kind === 'strap' || w.kind === 'slipper', boot = w.kind === 'boot';
  const upper = plain(w.color, w.shine ? 0.2 : w.kind === 'slipper' ? 0.95 : 0.48, w.shine ? 1 : w.kind === 'slipper' ? 0 : 0.3), leather = plain(w.sole ?? 0x1d1512, 0.6), seam = plain(dim(w.color, 0.55), 0.6), sock = plain(w.sock, 0.95);
  const heel = w.heel ?? 0.014, thick = 0.006, { floor } = l;
  /** How high the foot stands over the floor, from the heel (0) to the toe (1). */
  const rise = (u: number): number => mix(0, heel, ramp(0.66, 0.3, u)) + 0.004 * ramp(0.75, 1, u);
  /** The edge of the sole, `a` round from the toe to the outside of the foot. It bends in a little towards the other one. */
  const edge = (a: number, grow = 0): [x: number, z: number, u: number] => {
    const u = (1 + cos(a)) / 2, s = sin(a), wide = 0.8 + 0.25 * ramp(0.35, 0.74, u);
    return [Math.sign(s) * abs(s) ** 0.82 * (l.half * wide + grow) - 0.1 * l.half * ramp(0.5, 1, u), mix(-l.back - grow, l.front + grow, u), u];
  };
  const tall = -floor, box = l.half * 0.86;
  /** The mouth of the shoe. */
  const mouth = (a: number): V3 => {
    const c = cos(a), s = sin(a);
    if (boot) return [s * (l.r + 0.009), 0.034 + 0.004 * c, c * (l.r + 0.01)];
    if (low) { const z0 = -(l.r + 0.007), z1 = l.front * 0.5; return [s * l.half * 0.8, floor + mix(tall * 0.74 + heel * 0.3, box + thick + 0.004, ramp(-0.9, 0.6, c)), mix(z0, z1, (1 + c) / 2)]; }
    return [s * (l.r + 0.008), floor + tall * 0.84 + 0.012 * c + heel * 0.15, mix(-(l.r + 0.008), l.r + 0.02, (1 + c) / 2)];
  };
  /** A place on the upper, `v` from the sole up to the mouth. */
  const on = (a: number, v: number, off = 0): V3 => {
    const [ex, ez, u] = edge(a), m = mouth(a), foot = floor + rise(u) + thick, ahead = ramp(-0.35, 0.45, cos(a)), high = m[1] - foot, s = 1 - cos(v * PI / 2), kb = min(0.95, box / high);
    const toe = kb * sqrt(max(0, 1 - (1 - min(1, s / 0.34)) ** 2)) + (1 - kb) * s ** 1.3, y = mix(v, toe, ahead), swell = 0.0035 * sin(PI * min(1, v * 1.4)) * (1 - ahead);
    const p: V3 = [mix(ex, m[0], mix(v ** 1.5, s, ahead)) + sin(a) * swell, foot + high * y, mix(ez, m[2], mix(v ** 1.5, s, ahead)) + cos(a) * swell];
    if (off) { const mid = new Vector3(0, floor + tall * 0.35, mix(0, l.front * 0.45, ahead)), n = new Vector3(...p).sub(mid).setX((p[0] - mid.x) * 0.8).normalize(); return [p[0] + n.x * off, p[1] + n.y * off, p[2] + n.z * off]; }
    return p;
  };
  const N = 40;
  // The upper, turned in over its own edge at the mouth.
  out.push([surface(19, N, (r, c) => {
    const a = c * 2 * PI, i = r * 19;
    if (i <= 16) return on(a, i / 16);
    const m = mouth(a), k = i - 16;
    return [m[0] * (1 - 0.05 * k), m[1] + (k === 1 ? 0.0012 : -0.006 * (k - 1)), m[2] - cos(a) * 0.0022 * k];
  }, true), upper]);
  // The sole, a welt's breadth wider, and the heel under it.
  const slab = (from: (a: number, k: number) => V3): BufferGeometry => surface(5, N, (r, c) => { const i = Math.round(r * 5), a = c * 2 * PI; return from(a, i); }, true);
  out.push([slab((a, i) => { const inn = i === 0 || i === 5, [x, z, u] = edge(a, inn ? 0 : 0.0028), k = inn ? 0.02 : i === 1 || i === 4 ? 0.985 : 1; return [x * k, floor + rise(u) + (i <= 2 ? (i === 2 ? 0.001 : 0) : i === 3 ? thick : thick + 0.0008), mix(l.front * 0.4, z, k)]; }), leather]);
  // Cut straight across in front.
  const uh = w.kind === 'strap' && heel > 0.02 ? 0.2 : 0.27, ah = Math.acos(2 * uh - 1), zh = mix(-l.back, l.front, uh), breast = (a: number): [number, number, number] => { const b = a > PI ? a - 2 * PI : a; if (abs(b) >= ah) return edge(a, 0.002); return [edge(Math.sign(b || 1) * ah, 0.002)[0] * abs(b) / ah, zh, uh]; };
  out.push([slab((a, i) => { const inn = i === 0 || i === 5, up = i >= 3, taper = up ? 1 : 1 - (heel > 0.02 ? 0.2 : 0.03), [x, z, u] = breast(a), k = inn ? 0.02 : 1, zc = (zh - l.back) / 2; return [x * k * taper, up ? floor + rise(u) + 0.001 : floor, zc + (min(z, zh) - zc) * k * taper]; }), leather]);
  // The foot in its sock, as far as it can be seen into the shoe. It turns about the ankle inside the leg of the sock.
  const from = new Vector3(0, 0, 0), to = new Vector3(0, floor + heel * 0.4 + l.half * 0.72, l.front * 0.5), way = to.clone().sub(from), long = way.length(); way.normalize();
  const up = new Vector3(0, 1, 0).addScaledVector(way, -way.y).normalize();
  out.push([surface(14, 20, (r, c) => {
    const a = c * 2 * PI, ra = l.r + 0.0035, rb = l.half * 0.66, t = r * (PI + 1), k = t < PI / 2 ? 0 : t > PI / 2 + 1 ? 1 : t - PI / 2, g = t < PI / 2 ? t : t > PI / 2 + 1 ? t - 1 : PI / 2, R = mix(ra, rb, k), d = k * long - cos(g) * R, q = sin(g) * R;
    return [from.x + way.x * d + cos(a) * q, from.y + way.y * d + up.y * sin(a) * q, from.z + way.z * d + up.z * sin(a) * q];
  }, true), sock]);

  /** The place on the upper near the middle of the instep, `x` across it at `v` up it. */
  const across = (x: number, v: number, off: number): V3 => { let lo = 0, hi = 1.4; for (let i = 0; i < 14; i++) { const m = (lo + hi) / 2; if (on(m, v)[0] - on(0, v)[0] < abs(x)) lo = m; else hi = m; } return on(Math.sign(x) * lo, v, off); };
  if (w.kind === 'laced' || boot) {
    const lace = plain(w.lace ?? dim(w.color, 0.4), 0.8), rows = boot ? [0.66, 0.74, 0.82, 0.9, 0.97] : [0.72, 0.81, 0.9, 0.98];
    for (const v of rows) out.push([cord([-0.013, -0.007, 0, 0.007, 0.013].map((x) => across(x, v, 0.0016)), 0.0016, 1.5), lace]);
    // The two sides they draw together.
    for (const x of [-0.0145, 0.0145]) out.push([cord(Array.from({ length: 9 }, (_, i) => across(x, mix(rows[0] - 0.05, 1, i / 8), 0.0004)), 0.0011), seam]);
    const knot = across(0, rows[rows.length - 1], 0.0035);
    for (const side of [1, -1]) {
      out.push([cord(Array.from({ length: 11 }, (_, i) => { const g = (i / 10) * 2 * PI, d = (1 - cos(g)) / 2; return [knot[0] + side * d * 0.019, knot[1] + 0.001 - d * 0.006, knot[2] + 0.002 + sin(g) * 0.0055 + d * 0.006] as V3; }), 0.0014), lace]);
      out.push([cord([[knot[0], knot[1], knot[2]], [knot[0] + side * 0.007, knot[1] - 0.003, knot[2] + 0.009], [knot[0] + side * 0.011, knot[1] - 0.009, knot[2] + 0.016]], 0.0013), lace]);
    }
  }
  if (w.cap) {
    // The seam across the toe.
    const z = l.front * 0.74, path: V3[] = [];
    for (let i = 0; i <= 24; i++) { const a = mix(-1.15, 1.15, i / 24); let v = 0; while (v < 0.7 && on(a, v)[2] > z) v += 0.004; if (v > 0) path.push(on(a, v, 0.0004)); }
    if (path.length > 3) out.push([cord(path, 0.0013), seam]);
  }
  if (w.kind === 'strap') {
    // Over the instep from one side of the mouth to the other, and buttoned on the outside.
    const z = l.front * 0.33, k = z / (l.front * 0.5), mid = mix(0, to.y, k), rr = mix(l.r + 0.0035, l.half * 0.66, k);
    /** Lying on the sock, `g` round from the top. */
    const round = (g: number, off: number): V3 => [(rr + off) * sin(g), mid + (rr / way.z + off) * cos(g), z];
    out.push([cord(Array.from({ length: 19 }, (_, i) => round(mix(-1.75, 1.75, i / 18), 0.0024)), 0.0018, 3.4, [0, 0, 1]), upper]);
    const b = new SphereGeometry(0.0042, 10, 8), at = round(1.05, 0.0048); b.translate(...at);
    out.push([b, plain(0xc9a24a, 0.3, 0, 1)]);
  }
  if (low) out.push([cord(Array.from({ length: 41 }, (_, i) => { const m = mouth((i / 40) * 2 * PI); return [m[0], m[1] + 0.0008, m[2]] as V3; }), 0.0015), w.trim !== undefined ? plain(w.trim, 0.45, 0.2, 0.4) : seam]);
  if (w.kind === 'slipper' && w.trim !== undefined) {
    // A small crest worked in gold thread on the front.
    const at = new Vector3(...on(0, 0.62, 0.0012)), n = new Vector3(...on(0, 0.62, 0.01)).sub(at).normalize(), ring = new TorusGeometry(0.0085, 0.0013, 6, 20).toNonIndexed(), g = new BufferGeometry(), gold = plain(w.trim, 0.45, 0.2, 0.4), m = new Mesh(ring);
    m.quaternion.setFromUnitVectors(new Vector3(0, 0, 1), n); m.position.copy(at); m.updateMatrix(); ring.applyMatrix4(m.matrix); g.copy(ring); out.push([g, gold]);
    const dot = new SphereGeometry(0.003, 8, 6); dot.translate(at.x, at.y, at.z); out.push([dot, gold]);
  }
  return out;
}

/** The leg of the sock, on the shin: up into the trousers, or turned over at the top where it shows. */
function sockLeg(l: Last, turned: boolean): BufferGeometry {
  const r = (y: number): number => mix(l.r, l.knee, max(0, y) / l.shin) + 0.0036, rib = turned ? 0.0035 : 0.0012;
  return surface(9, 24, (k, c) => { const i = k * 9, a = c * 2 * PI, y = i < 5 ? mix(-0.004, SOCK - 0.016, i / 4) : i < 9 ? mix(SOCK - 0.015, SOCK, (i - 5) / 3) : SOCK - 0.004, q = i >= 9 ? r(y) - 0.003 : r(min(y, SOCK)) + (i >= 5 ? rib : 0); return [cos(a) * q, min(y, SOCK), sin(a) * q]; }, true);
}

/**
 * Has what is worn on the left hand go with the forearm up the arm from the wrist, `out` being which way the hand is from there, and bend
 * where the wrist does. What goes with the hand's own bones already keeps to them past it.
 */
function bends(rig: Rig, g: BufferGeometry, out: Vector3): void {
  const at = g.getAttribute('position'), hand = rig.indexOf('handL'), fore = rig.indexOf('foreL');
  const bones = (g.getAttribute('skinIndex')?.array ?? new Float32Array(at.count * 4).fill(hand)) as Float32Array, pulls = (g.getAttribute('skinWeight')?.array ?? Float32Array.from({ length: at.count * 4 }, (_, i) => (i % 4 ? 0 : 1))) as Float32Array;
  for (let i = 0; i < at.count; i++) {
    const k = ramp(-0.016, 0.014, at.getX(i) * out.x + at.getY(i) * out.y), of = i * 4;
    if (k === 1) continue;
    // Its place is that of the bone with the least to say here.
    let least = of;
    for (let j = of; j < of + 4; j++) if (pulls[j] < pulls[least]) least = j;
    const rest = 1 - pulls[least];
    for (let j = of; j < of + 4; j++) pulls[j] *= k / rest;
    bones[least] = fore; pulls[least] = 1 - k;
  }
  g.setAttribute('skinIndex', new BufferAttribute(bones, 4)); g.setAttribute('skinWeight', new BufferAttribute(pulls, 4));
}

/** A left glove, over a hand that is only as thick as the glove. */
function glove(rig: Rig, prims: Prim[], wrist: V3, w: NonNullable<Wear['gloves']>, arm: [number, number], long: number): [BufferGeometry, Material][] {
  const field = { prims: prims.filter((p) => p.bone === 'handL') }, m = meshField(field, 0.0056), g = new BufferGeometry(), kid = plain(w.color, w.shine ? 0.42 : 0.8, w.shine ? 0.25 : 0), seam = plain(dim(w.color, 0.62), 0.8);
  g.setAttribute('position', new BufferAttribute(m.positions, 3)); g.setAttribute('normal', new BufferAttribute(m.normals, 3)); g.setIndex(new BufferAttribute(m.indices, 1));
  // It bends where the fingers in it do.
  const count = m.positions.length / 3, bones = new Float32Array(count * 4), pulls = new Float32Array(count * 4), scratch = new Float32Array(rig.skeleton.bones.length);
  for (let i = 0; i < count; i++) weigh(field.prims, rig, m.positions[i * 3], m.positions[i * 3 + 1], m.positions[i * 3 + 2], bones, pulls, i, scratch);
  g.setAttribute('skinIndex', new BufferAttribute(bones, 4)); g.setAttribute('skinWeight', new BufferAttribute(pulls, 4));
  g.translate(-wrist[0], -wrist[1], -wrist[2]);
  const u = new Vector3(cos(ARM_DROP), -sin(ARM_DROP), 0), v = new Vector3(sin(ARM_DROP), cos(ARM_DROP), 0);
  const at = (x: number, y: number, z: number): V3 => [u.x * x + v.x * y, u.y * x + v.y * y, z];
  const out: [BufferGeometry, Material][] = [[g, kid]];
  // The wrist of it, a little loose, with a hem.
  const sleeve = surface(8, 24, (k, c) => { const i = Math.round(k * 8), a = c * 2 * PI, x = i < 6 ? (i ? mix(0.006, -CUFF, (i - 1) / 4) : 0.02) : [-CUFF - 0.002, -CUFF - 0.0005, -CUFF + 0.004][i - 6], r = mix(arm[1], arm[0], max(0, -x) / long) * (i ? 1 : 0.86) + [0, 0.0014, 0.0016, 0.0018, 0.002, 0.0022, 0.0018, 0.0012, 0.0008][i]; return at(x, sin(a) * r, cos(a) * r); }, true);
  bends(rig, sleeve, u); bends(rig, g, u);
  out.push([sleeve, kid]);
  // Three lines of stitching down the back of the hand.
  const H = field.prims.find((p) => p.name === 'palmL')!.max[2] / 0.92;
  for (const t of [-0.42, 0, 0.42]) out.push([cord(Array.from({ length: 8 }, (_, i) => {
    const x = H * mix(0.62, 1.55, i / 7), z = H * t * mix(0.72, 1, i / 7); let y = H;
    for (; y > 0; y -= 0.0005) { const q = at(x, y, z); if (fieldAt(field, q[0] + wrist[0], q[1] + wrist[1], q[2] + wrist[2]) <= 0) break; }
    return at(x, y + 0.0002, z);
  }), 0.001), seam]);
  return out;
}

/** What bends with the left hand and arm, bending with the right's. */
function otherHand(rig: Rig, g: BufferGeometry): BufferGeometry {
  const from = g.getAttribute('skinIndex');
  if (!from) return g;
  const other = new Map(['fore', 'hand', ...JOINTS].map((n) => [rig.indexOf(`${n}L`), rig.indexOf(`${n}R`)])), out = g.clone();
  out.setAttribute('skinIndex', new BufferAttribute(Float32Array.from(from.array, (i) => other.get(i) ?? i), 4));
  return out;
}

/** Puts on the guest's shoes and gloves, or, where they have none, the claws of the paws they show. */
export function putOn(rig: Rig, spec: CharacterSpec): void {
  const { gloves, shoes, skirt } = spec.wear, pairs = (name: string, parts: [BufferGeometry, Material][]): void => {
    for (const [side, s] of [['L', 1], ['R', -1]] as const) for (const [of, m] of parts) { const mesh = new Mesh(s < 0 ? otherHand(rig, of) : of, m); mesh.scale.x = s; mesh.receiveShadow = true; rig.bone(`${name}${side}`).add(mesh); }
  };
  if (spec.paws.claws.length) nails(rig, spec.paws.claws.filter((c) => (c.bone.startsWith('hand') ? !gloves : !shoes)), spec.paws.horn);
  if (shoes) {
    const l = lastOf(spec), leg = sockLeg(l, !!skirt);
    leg.translate(0, -spec.legs.shin, 0);
    pairs('foot', shoe(l, shoes)); pairs('shin', [[leg, plain(shoes.sock, 0.95)]]);
  }
  if (gloves) {
    const fore = spec.body.find((p) => p.name === 'foreL')!, at = rig.rest('handL'), elbow = rig.rest('foreL');
    pairs('hand', glove(rig, spec.paws.glove, [at.x, at.y, at.z], gloves, [fore.radii![0], fore.radii![1]], elbow.distanceTo(at)));
  }
}
