import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { Animator, type Motion } from '../src/characters/animator';
import { CAST } from '../src/characters/cast';
import { EMOTES, LASTS, type Emote } from '../src/characters/emotes';
import { Rig } from '../src/characters/rig';
import { fieldAt, type Prim } from '../src/characters/sdf';

/** Those done where one stands or sits; dances have tests of their own (dances.test.ts). */
const ONCE = EMOTES.filter((what) => what !== 'dance');
const DT = 1 / 60, SEAT = { x: 0, y: 0.43, z: 0, yaw: 0, tail: 1 as const, width: 0.6, front: 0.45, arm: 0.2 };

/** Points all through what these prims make, `step` metres apart. */
function filled(prims: Prim[], step: number): Vector3[] {
  const lo = [0, 1, 2].map((k) => Math.min(...prims.map((p) => p.min[k]))), hi = [0, 1, 2].map((k) => Math.max(...prims.map((p) => p.max[k]))), out: Vector3[] = [];
  for (let x = lo[0]; x <= hi[0]; x += step) for (let y = lo[1]; y <= hi[1]; y += step) for (let z = lo[2]; z <= hi[2]; z += step) if (fieldAt({ prims }, x, y, z) <= 0) out.push(new Vector3(x, y, z));
  return out;
}

/** One emote from start to end and back to rest: how deep a hand gets into the body, the head and the other hand, in metres, and how the arms came back. */
function play(make: (typeof CAST)[number], what: Emote, seated: boolean) {
  const spec = make(), rig = new Rig(spec.bones), a = new Animator(rig, spec, { setBlink() {}, setGaze() {} });
  const of = (bone: string): Prim[] => spec.body.filter((p) => p.bone === bone && !p.paint && !p.carve), parts = ['hips', 'spine', 'chest', 'neck', 'head'].map((b) => ({ bone: b, prims: of(b) })).filter((b) => b.prims.length);
  const hands = ['L', 'R'].map((s) => { const prims = spec.paws.glove.filter((p) => p.bone === `hand${s}`); return { bone: `hand${s}`, prims, points: filled(prims, 0.014) }; });
  const m: Motion = { speed: 0, turn: 0, seated, seat: seated ? SEAT : null, gazeYaw: 0, gazePitch: 0, talking: 0 };
  for (let i = 0; i < 90; i++) a.update(DT, m);
  const deep = { body: -1, hand: -1 }, p = new Vector3(), frames = Math.round((LASTS[what] + 0.5) / DT);
  // Bones carry their pieces from where they were built.
  const built = (bone: string, q: Vector3): Vector3 => rig.bone(bone).worldToLocal(q).add(rig.rest(bone)), now = (bone: string, q: Vector3): Vector3 => rig.bone(bone).localToWorld(p.copy(q).sub(rig.rest(bone)));
  for (let i = 0; i < frames; i++) {
    a.update(DT, { ...m, emote: i * DT < LASTS[what] ? { what, t: i * DT } : null });
    if (i % 3) continue;
    rig.root.updateMatrixWorld(true);
    for (const [k, h] of hands.entries()) {
      if (what === 'wave' && k === 0) continue;
      const world = h.points.map((q) => now(h.bone, q).clone());
      for (const b of parts) for (const w of world) deep.body = Math.max(deep.body, -fieldAt(b, ...built(b.bone, p.copy(w)).toArray()));
      const other = hands[1 - k];
      if (what !== 'wave') for (const w of world) deep.hand = Math.max(deep.hand, -fieldAt(other, ...built(other.bone, p.copy(w)).toArray()));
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
