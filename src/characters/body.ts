import { BufferAttribute, BufferGeometry, Color } from 'three';
import { lighter } from './lighter';
import { meshField, type SurfaceMesh } from './mesher';
import type { Rig } from './rig';
import { capsule, type Prim, type V3 } from './sdf';
import type { CharacterSpec } from './spec';
import { measure } from './tailoring/form';
import { dressUp, type Outfit } from './tailoring/outfit';
import type { Fabric } from './tailoring/wear';
import { bodyOf, CUFF, SOCK } from './worn';

export interface BuiltCharacter {
  /** Skin without fur: everything not hidden under clothes. */
  skin: BufferGeometry;
  /** The furred part of the skin, drawn again for each fur shell. */
  fur: BufferGeometry;
  /** The clothes, one mesh for each cloth, and the cloth of each. */
  garments: BufferGeometry[];
  fabrics: Fabric[];
  /** Fewer triangles over the same points, to be seen from across the room (lighter.ts). */
  far: { skin: Uint32Array; fur: Uint32Array; garments: Uint32Array[] };
  /** Each button: the bone it rides on, and where it sits and which way it faces in the rest pose. */
  buttons: Outfit['buttons'];
}

const smooth = (a: number, b: number, v: number): number => {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Whether a point is too far from one of the small shapes of a hand or foot for it to matter there. */
const away = (p: Prim, x: number, y: number, z: number): boolean => p.fine && (x < p.min[0] - 0.05 || x > p.max[0] + 0.05 || y < p.min[1] - 0.05 || y > p.max[1] + 0.05 || z < p.min[2] - 0.05 || z > p.max[2] + 0.05);

/**
 * Skin weights for a point: each bone pulls in proportion to how close the
 * point is to that bone's shapes. Shapes on the far side of the body are
 * ignored so one leg never drags the other.
 */
export function weigh(body: Prim[], rig: Rig, x: number, y: number, z: number, skinIndex: Float32Array, skinWeight: Float32Array, at: number, scratch: Float32Array): void {
  scratch.fill(0);
  // A tail bends evenly along its length: each place is shared by the two bones whose middles it lies between.
  let near: Prim | null = null, gap = 0.004;
  for (const p of body) if (p.along && p.min[1] - 0.01 < y && p.max[1] + 0.01 > y && p.min[2] - 0.01 < z && p.max[2] + 0.01 > z) { const d = Math.abs(p.dist(x, y, z)); if (d < gap) { gap = d; near = p; } }
  if (near) {
    const last = body.filter((p) => p.along).length - 1, u = Math.max(0, Math.min(last, near.along!(x, y, z) - 0.5)), i = Math.min(last, Math.floor(u)), k = u - i;
    skinIndex[at * 4] = rig.indexOf(`tail${i}`); skinWeight[at * 4] = 1 - k;
    skinIndex[at * 4 + 1] = rig.indexOf(`tail${Math.min(last, i + 1)}`); skinWeight[at * 4 + 1] = k;
    return;
  }
  for (const p of body) {
    if (p.paint || p.carve || away(p, x, y, z)) continue;
    const d = Math.max(p.dist(x, y, z), 0);
    // Fingers are thin: what pulls on them lets go over a shorter way.
    const soft = p.bone.startsWith('hand') ? 0.005 : 0.02, pull = soft / (0.02 * (d + soft));
    let w = pull * pull;
    if (p.side !== 0) w *= Math.max(0, Math.min(1, 0.5 + (p.side * x) / 0.05));
    const b = rig.indexOf(p.joint ?? p.bone);
    if (p.bend) {
      const { joint, from, way } = p.bend, far = (x - from[0]) * way[0] + (y - from[1]) * way[1] + (z - from[2]) * way[2], k = Math.min(1, Math.max(0, far / 0.016 + 0.5)), end = rig.indexOf(joint);
      if (w * k > scratch[end]) scratch[end] = w * k;
      w *= 1 - k;
    }
    if (w > scratch[b]) scratch[b] = w;
  }
  let total = 0;
  for (let s = 0; s < 4; s++) {
    let best = 0;
    for (let b = 1; b < scratch.length; b++) if (scratch[b] > scratch[best]) best = b;
    skinIndex[at * 4 + s] = best;
    skinWeight[at * 4 + s] = scratch[best];
    total += scratch[best];
    scratch[best] = 0;
  }
  for (let s = 0; s < 4; s++) skinWeight[at * 4 + s] /= total || 1;
}

function toGeometry(m: SurfaceMesh, indices: Uint32Array, body: Prim[], rig: Rig): BufferGeometry {
  const count = m.positions.length / 3;
  // Whole numbers, kept as floats: a shader built ahead expects floats (ANGLE, on Windows), and was built again for anything else.
  const skinIndex = new Float32Array(count * 4), skinWeight = new Float32Array(count * 4);
  const scratch = new Float32Array(rig.skeleton.bones.length);
  for (let i = 0; i < count; i++) weigh(body, rig, m.positions[i * 3], m.positions[i * 3 + 1], m.positions[i * 3 + 2], skinIndex, skinWeight, i, scratch);
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(m.positions, 3));
  g.setAttribute('normal', new BufferAttribute(m.normals, 3));
  g.setAttribute('skinIndex', new BufferAttribute(skinIndex, 4));
  g.setAttribute('skinWeight', new BufferAttribute(skinWeight, 4));
  g.setIndex(new BufferAttribute(indices, 1));
  return g;
}

/**
 * The body's surface. The head, the hands, the feet and the tail are meshed on their own, finer; all but the tail with the last stretch
 * of the neck or limb it grows from blended in, and cut off where that runs into the rest. A tail comes out through the clothes, so its root is never seen.
 * The head and the body meet at `collar`, the foot of the collar: above it the join would show on a bare neck.
 */
function surfaceOf(spec: CharacterSpec, cell: number, collar: number): SurfaceMesh {
  const onHead = (p: Prim): boolean => /^(head|ear)/.test(p.bone), ofTail = (p: Prim): boolean => !!p.along;
  const whole = meshField({ prims: spec.body.filter((p) => !p.fine && !onHead(p) && !ofTail(p)) }, cell), parts = [whole];
  const tail = spec.body.filter(ofTail);
  // As fine as its thin end needs.
  if (tail.length) parts.push(meshField({ prims: tail }, Math.max(cell * 0.3, Math.min(cell * 0.7, Math.min(...tail.flatMap((p) => p.radii!)) * 0.8))));
  const ends = ['L', 'R'].flatMap((s) => [[`hand${s}`, `fore${s}`], [`foot${s}`, `shin${s}`]].map(([end, limb]) => ({ limb, size: 0.21, back: 0.075, from: -0.062, upTo: -0.033, prims: spec.body.filter((p) => p.fine && p.bone === end) })));
  // How far along the neck from its top the collar's foot is. The skin under the clothes is dropped below that, so the two need not overlap.
  const foot = collar - (spec.body.find((p) => p.name === 'neck')?.ends?.[1][1] ?? collar);
  for (const { limb, size, back: d, from: start, upTo, prims } of [...ends, { limb: 'neck', size: 0.46, back: 0.04 - foot, from: -0.018 + foot, upTo: 0.003 + foot, prims: spec.body.filter(onHead) }]) {
    const arm = spec.body.find((p) => p.name === limb);
    if (!prims.length || !arm?.ends || !arm.radii) continue;
    const [a, b] = arm.ends, long = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), back = Math.min(1, d / long);
    const from: V3 = [b[0] + (a[0] - b[0]) * back, b[1] + (a[1] - b[1]) * back, b[2] + (a[2] - b[2]) * back];
    const stub = capsule(limb, limb, from, b, arm.radii[1] + (arm.radii[0] - arm.radii[1]) * back, arm.radii[1], { k: arm.k });
    const m = meshField({ prims: [stub, ...prims] }, cell * size), way = [(b[0] - a[0]) / long, (b[1] - a[1]) / long, (b[2] - a[2]) / long];
    const beyond = (i: number): boolean => (m.positions[i * 3] - b[0]) * way[0] + (m.positions[i * 3 + 1] - b[1]) * way[1] + (m.positions[i * 3 + 2] - b[2]) * way[2] > start;
    const kept: number[] = [];
    for (let t = 0; t < m.indices.length; t += 3) if (beyond(m.indices[t]) && beyond(m.indices[t + 1]) && beyond(m.indices[t + 2])) kept.push(m.indices[t], m.indices[t + 1], m.indices[t + 2]);
    parts.push({ ...m, indices: new Uint32Array(kept) });
    // What the rest of the body has there is the same surface over again: it goes.
    const left: number[] = [], under = (i: number): boolean => {
      const x = whole.positions[i * 3] - b[0], y = whole.positions[i * 3 + 1] - b[1], z = whole.positions[i * 3 + 2] - b[2], on = x * way[0] + y * way[1] + z * way[2];
      return on > upTo && on < 0.13 && x * x + y * y + z * z - on * on < (arm.radii![1] * 1.5) ** 2;
    };
    for (let t = 0; t < whole.indices.length; t += 3) if (!(under(whole.indices[t]) || under(whole.indices[t + 1]) || under(whole.indices[t + 2]))) left.push(whole.indices[t], whole.indices[t + 1], whole.indices[t + 2]);
    whole.indices = new Uint32Array(left);
  }
  const join = (get: (m: SurfaceMesh) => Float32Array): Float32Array => {
    const out = new Float32Array(parts.reduce((n, m) => n + get(m).length, 0));
    let o = 0;
    for (const m of parts) { out.set(get(m), o); o += get(m).length; }
    return out;
  };
  const indices = new Uint32Array(parts.reduce((n, m) => n + m.indices.length, 0));
  let o = 0, base = 0;
  for (const m of parts) { for (const i of m.indices) indices[o++] = i + base; base += m.positions.length / 3; }
  return { positions: join((m) => m.positions), normals: join((m) => m.normals), indices };
}

/**
 * What a tailor keeps at hand between one fitting and the next: the last few bodies and the last few suits as they were
 * made. Another hat needs neither made again, and another suit no other body.
 */
export class Bench {
  private bodies = new Map<string, SurfaceMesh>();
  private suits = new Map<string, Outfit>();
  private at<T>(shelf: Map<string, T>, key: string, make: () => T): T {
    const kept = shelf.get(key), it = kept ?? make();
    shelf.delete(key); shelf.set(key, it);
    if (shelf.size > 6) shelf.delete(shelf.keys().next().value!);
    return it;
  }
  // Copies are handed out: what is built goes to another thread, buffers and all.
  body(key: string, make: () => SurfaceMesh): SurfaceMesh { const m = this.at(this.bodies, key, make); return { positions: m.positions.slice(), normals: m.normals.slice(), indices: m.indices.slice() }; }
  suit(key: string, make: () => Outfit): Outfit { const o = this.at(this.suits, key, make); return { ...o, meshes: o.meshes.map((m) => ({ ...m, geometry: m.geometry.clone() })) }; }
}

/** Generates every mesh of a character from its description. With a `bench`, what it still has of the last ones is used again. */
export function buildCharacter(guest: CharacterSpec, rig: Rig, cell: number, bench?: Bench): BuiltCharacter {
  const { gloves, shoes, ...cloth } = guest.wear, sew = (): Outfit => dressUp(measure(guest, rig), guest.wear, cell * 0.55);
  const outfit = bench ? bench.suit(`${guest.name} ${cell} ${!!shoes} ${JSON.stringify(cloth)}`, sew) : sew(), spec = { ...guest, body: bodyOf(guest) };

  const mould = (): SurfaceMesh => surfaceOf(spec, cell, outfit.bare.collar);
  const m = bench ? bench.body(`${guest.name} ${cell} ${!!gloves} ${!!shoes} ${outfit.bare.collar.toFixed(5)}`, mould) : mould();
  const count = m.positions.length / 3;
  const skin = toGeometry(m, m.indices, spec.body, rig), bones = spec.bones.map((b) => b.name);
  const nearest = skin.getAttribute('skinIndex'), shoulder = rig.rest('armL'), wrist = rig.rest('handL').clone().sub(shoulder), reach = wrist.length();
  wrist.normalize();
  /** How far a point of the body is past the edge of the clothes, in metres: negative under them. */
  const bare = (i: number, x: number, y: number, z: number): number => {
    const bone = bones[nearest.getX(i)], b = outfit.bare;
    if (/^(arm|fore|hand)/.test(bone)) return b.sleeve === null ? 1 : (Math.abs(x) - shoulder.x) * wrist.x + (y - shoulder.y) * wrist.y + (z - shoulder.z) * wrist.z - b.sleeve;
    if (/^(hips|spine|chest|neck)$/.test(bone)) return y - b.collar - 0.012;
    if (/^(thigh|shin)/.test(bone)) return b.hem - y;
    return 1;
  };
  const colors = new Float32Array(count * 3), fur = new Float32Array(count), covered = new Uint8Array(count);
  const tint = spec.body.map((p) => new Color(p.color));
  for (let i = 0; i < count; i++) {
    const x = m.positions[i * 3], y = m.positions[i * 3 + 1], z = m.positions[i * 3 + 2];
    let r = 0, g = 0, b = 0, f = 0, total = 0;
    spec.body.forEach((p, j) => {
      if (away(p, x, y, z)) return;
      const d = Math.max(p.dist(x, y, z), 0) + 0.008;
      const w = (p.carve ? 40 : p.paint ? 6 : 1) / (d * d * d * d);
      r += tint[j].r * w; g += tint[j].g * w; b += tint[j].b * w; f += p.fur * w; total += w;
    });
    colors[i * 3] = r / total; colors[i * 3 + 1] = g / total; colors[i * 3 + 2] = b / total;
    const past = bare(i, x, y, z);
    // How far past the top of a sock or the end of a glove, for a leg or an arm that has one on.
    const bone = bones[nearest.getX(i)];
    const worn = spec.wear.shoes && /^(shin|foot)/.test(bone) ? y - spec.legs.ankle - SOCK : spec.wear.gloves && /^(fore|hand)/.test(bone) ? reach - CUFF - ((Math.abs(x) - shoulder.x) * wrist.x + (y - shoulder.y) * wrist.y + (z - shoulder.z) * wrist.z) : 1;
    covered[i] = past < -0.012 || worn < -0.012 ? 1 : 0;
    const hat = spec.furMask ? spec.furMask(x, y, z) : 1;
    // Fur lies flat where it comes out from under cloth, and inside a sock or a glove.
    fur[i] = (f / total) * smooth(-0.004, 0.022, past) * smooth(0.0, 0.015, hat) * smooth(-0.004, 0.012, worn);
  }

  // Drop skin that is fully under clothing, so it can never poke through.
  const skinIdx: number[] = [], furIdx: number[] = [];
  for (let t = 0; t < m.indices.length; t += 3) {
    const a = m.indices[t], b = m.indices[t + 1], c = m.indices[t + 2];
    if (covered[a] && covered[b] && covered[c]) continue;
    skinIdx.push(a, b, c);
    if (fur[a] + fur[b] + fur[c] > 0.02) furIdx.push(a, b, c);
  }
  skin.setIndex(new BufferAttribute(new Uint32Array(skinIdx), 1));
  skin.setAttribute('color', new BufferAttribute(colors, 3));
  skin.setAttribute('fur', new BufferAttribute(fur, 1));
  const furGeo = skin.clone();
  furGeo.setIndex(new BufferAttribute(new Uint32Array(furIdx), 1));

  const garments = outfit.meshes.map((g) => g.geometry), far = { skin: lighter(skin), fur: lighter(furGeo), garments: garments.map(lighter) };
  return { skin, fur: furGeo, garments, far, fabrics: outfit.meshes.map((g) => g.fabric), buttons: outfit.buttons };
}
