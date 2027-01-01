import { Group, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { Animator, type Motion } from '../src/characters/animator';
import { CAST } from '../src/characters/cast';
import { EMOTES, LASTS, NOD, type Emote } from '../src/characters/emotes';
import { Holder, type Hold } from '../src/characters/holding';
import { Rig } from '../src/characters/rig';
import { fieldAt, type Prim } from '../src/characters/sdf';

const ONCE = EMOTES.filter((what) => what !== 'dance');
const DT = 1 / 60, SEAT = { x: 0, y: 0.43, z: 0, yaw: 0, tail: 1 as const, width: 0.6, front: 0.45, arm: 0.2 };

function filled(prims: Prim[], step: number): Vector3[] {
  const lo = [0, 1, 2].map((k) => Math.min(...prims.map((p) => p.min[k]))), hi = [0, 1, 2].map((k) => Math.max(...prims.map((p) => p.max[k]))), out: Vector3[] = [];
  for (let x = lo[0]; x <= hi[0]; x += step) for (let y = lo[1]; y <= hi[1]; y += step) for (let z = lo[2]; z <= hi[2]; z += step) if (fieldAt({ prims }, x, y, z) <= 0) out.push(new Vector3(x, y, z));
  return out;
}

function play(make: (typeof CAST)[number], what: Emote, seated: boolean, way = { gazeYaw: 0, gazePitch: 0 }) {
  const spec = make(), rig = new Rig(spec.bones), a = new Animator(rig, spec, { setBlink() {}, setGaze() {} });
  const of = (bone: string): Prim[] => spec.body.filter((p) => p.bone === bone && !p.paint && !p.carve), parts = ['hips', 'spine', 'chest', 'neck', 'head'].map((b) => ({ bone: b, prims: of(b) })).filter((b) => b.prims.length);
  const hands = ['L', 'R'].map((s) => { const prims = spec.paws.glove.filter((p) => p.bone === `hand${s}`); return { bone: `hand${s}`, prims, points: filled(prims, 0.014) }; });
  const m: Motion = { speed: 0, turn: 0, seated, seat: seated ? SEAT : null, ...way, talking: 0 };
  for (let i = 0; i < 90; i++) a.update(DT, m);
  const at = (k: number): boolean => what === 'wave' ? k === 1 : what !== 'point' || k === (way.gazeYaw > 0.5 ? 0 : 1);
  const deep = { body: -1, hand: -1 }, p = new Vector3(), frames = Math.round((LASTS[what] + 0.5) / DT);
  const built = (bone: string, q: Vector3): Vector3 => rig.bone(bone).worldToLocal(q).add(rig.rest(bone)), now = (bone: string, q: Vector3): Vector3 => rig.bone(bone).localToWorld(p.copy(q).sub(rig.rest(bone)));
  for (let i = 0; i < frames; i++) {
    a.update(DT, { ...m, emote: i * DT < LASTS[what] ? { what, t: i * DT } : null });
    if (i % 3) continue;
    rig.root.updateMatrixWorld(true);
    for (const [k, h] of hands.entries()) {
      if (!at(k)) continue;
      const world = h.points.map((q) => now(h.bone, q).clone());
      for (const b of parts) for (const w of world) deep.body = Math.max(deep.body, -fieldAt(b, ...built(b.bone, p.copy(w)).toArray()));
      const other = hands[1 - k];
      if (at(1 - k)) for (const w of world) deep.hand = Math.max(deep.hand, -fieldAt(other, ...built(other.bone, p.copy(w)).toArray()));
    }
  }
  return { deep, a, rig, m };
}

describe.each(CAST.map((make) => [make().name, make] as const))('%s', (_, make) => {
  it.each(ONCE.flatMap((what) => [[what, false], [what, true]] as const))('%s, seated: %s: hands stay out of the body, and only touch each other', (what, seated) => {
    const { deep } = play(make, what, seated);
    expect(deep.body).toBeLessThan(0);
    expect(deep.hand).toBeLessThan(0.008);
  });
});

describe.each(CAST.map((make) => [make().name, make] as const))('%s points', (_, make) => {
  const spec = make(), at = (rig: Rig, bone: string): Vector3 => rig.bone(bone).getWorldPosition(new Vector3());
  const pose = (yaw: number, pitch: number, seated = false, hold: Hold | null = null, own = false) => {
    const rig = new Rig(spec.bones), group = new Group(), holder = new Holder(spec, rig, group, null as never);
    holder.raised = own;
    (holder as unknown as { carry(): void }).carry = () => {};
    group.add(rig.root);
    const a = new Animator(rig, spec, { setBlink() {}, setGaze() {} }, null, 0, holder);
    for (let i = 0; i < 90; i++) a.update(DT, { speed: 0, turn: 0, seated, seat: seated ? SEAT : null, gazeYaw: yaw, gazePitch: pitch * NOD, talking: 0, hold, emote: i > 20 ? { what: 'point', t: (i - 20) * DT } : null });
    group.updateMatrixWorld(true);
    const eye = new Vector3(0, at(rig, 'chest').y + rig.rest('head').y - rig.rest('chest').y + 0.17, 0), to = new Vector3(Math.sin(yaw) * Math.cos(pitch), -Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)).multiplyScalar(4).add(eye);
    const off = (s: string): number => { const from = at(rig, `arm${s}`); return at(rig, `hand${s}`).sub(from).angleTo(to.clone().sub(from)); };
    return { rig, off, to };
  };
  it.each([[0, 0], [0.4, 0.3], [-0.4, -0.4], [-1.5, 0.1], [1.5, 0.1], [0, 0.9]])('with a straight arm at what they look at, %s to the side and %s down, standing or seated', (yaw, pitch) => {
    for (const seated of [false, true]) { const { off } = pose(yaw, pitch, seated); expect(off(yaw > 0.5 ? 'L' : 'R'), String(seated)).toBeLessThan(0.12); }
  });
  it('with the first finger out along the arm and the others shut', () => {
    for (const [yaw, s] of [[0, 'R'], [1.5, 'L']] as const) {
      const { rig, to } = pose(yaw, 0), bones = ['fingera', 'fingerb'], ends = (i: number): Vector3[] => bones.flatMap((n) => { const p = spec.paws.glove.find((q) => q.name === `finger${i}${n.slice(-1)}${s}`)!; return p.ends!.map((e) => rig.bone(p.joint!).localToWorld(new Vector3(...e).sub(rig.rest(p.joint!)))); });
      const first = ends(0), line = first[3].clone().sub(first[0]), way = to.clone().sub(at(rig, `hand${s}`)).normalize(), last = ends(spec.paws.grip.fingers.length - 1);
      expect(line.angleTo(way)).toBeLessThan(0.3);
      expect(first[1].distanceTo(first[2])).toBeLessThan(0.004);
      expect(first[3].dot(way) - last[3].dot(way)).toBeGreaterThan(line.length() * 0.6);
    }
  });
  it.each([[0, 0], [0, -0.4], [0.3, 0.3], [1.3, 0], [-1.3, 0]])('within their own sight in first person, %s to the side and %s down', (yaw, pitch) => {
    for (const seated of [false, true]) {
      const { rig, to } = pose(yaw, pitch, seated, null, true), s = yaw > 0.5 ? 'L' : 'R', eye = new Vector3(0, rig.rest('head').y - rig.rest('chest').y + 0.17, 0.1);
      eye.y += seated ? SEAT.y + spec.seatRise - rig.rest('thighL').y + rig.rest('chest').y : rig.rest('chest').y;
      const look = new Vector3(Math.sin(yaw) * Math.cos(pitch), -Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)), hand = at(rig, `handIndexTip${s}`);
      expect(hand.clone().sub(eye).angleTo(look), String(seated)).toBeLessThan(0.6);
      expect(hand.clone().sub(at(rig, `hand${s}`)).angleTo(to.sub(hand)), String(seated)).toBeLessThan(0.45);
    }
  });
  it('with the right arm across when the left hand has a glass', () => {
    const { off } = pose(1, 0, false, { what: 'glass', which: 0, left: 1, sip: null, toast: null });
    expect(off('R')).toBeLessThan(0.12); expect(off('L')).toBeGreaterThan(0.5);
  });
  it.each([[-1.5, 0], [0.45, 0], [0.45, 0.5], [0, 0.9], [0, -0.6], [1.5, 0.2]])('and keeps the hand out of the body, %s to the side and %s down', (yaw, pitch) => {
    for (const seated of [false, true]) expect(play(make, 'point', seated, { gazeYaw: yaw, gazePitch: pitch * NOD }).deep.body, String(seated)).toBeLessThan(0);
  });
});

it('gives way to the pose there was, whole', () => {
  for (const what of ONCE) {
    const { a, rig, m } = play(CAST[0], what, false), spec = CAST[0](), still = new Rig(spec.bones), b = new Animator(still, spec, { setBlink() {}, setGaze() {} });
    for (let i = 0; i < 300; i++) a.update(DT, m);
    const time = (a as unknown as { time: number }).time;
    (b as unknown as { time: number }).time = time - 1;
    for (let i = 0; i < 60; i++) b.update(DT, m);
    for (const bone of ['armL', 'armR', 'foreR', 'handR', 'spine', 'head']) expect(rig.bone(bone).quaternion.angleTo(still.bone(bone).quaternion)).toBeLessThan(0.01);
  }
});
