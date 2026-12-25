import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { Animator, type Motion } from '../src/characters/animator';
import { CAST } from '../src/characters/cast';
import { BEAT, beatAt, DANCES, LOOP, usualOf, type DanceName } from '../src/characters/dances';
import { Rig } from '../src/characters/rig';
import { fieldAt, type Prim } from '../src/characters/sdf';
import { soleOf } from '../src/characters/worn';

const DT = 1 / 60, STILL: Motion = { speed: 0, turn: 0, seated: false, seat: null, gazeYaw: 0, gazePitch: 0, talking: 0 };
/** Every dance's own round goes into this many beats. */
const ROUND = 16;

function filled(prims: Prim[], step: number): Vector3[] {
  const lo = [0, 1, 2].map((k) => Math.min(...prims.map((p) => p.min[k]))), hi = [0, 1, 2].map((k) => Math.max(...prims.map((p) => p.max[k]))), out: Vector3[] = [];
  for (let x = lo[0]; x <= hi[0]; x += step) for (let y = lo[1]; y <= hi[1]; y += step) for (let z = lo[2]; z <= hi[2]; z += step) if (fieldAt({ prims }, x, y, z) <= 0) out.push(new Vector3(x, y, z));
  return out;
}
function dancer(make: (typeof CAST)[number]) {
  const spec = make(), rig = new Rig(spec.bones), a = new Animator(rig, spec, { setBlink() {}, setGaze() {} });
  return { spec, rig, a, go: (beats: number, from: number, dance: DanceName | ((beat: number) => DanceName), each?: (beat: number) => void) => {
    for (let i = 0; i < Math.round((beats * BEAT) / DT); i++) { const t = i * DT, beat = from + t / BEAT; a.update(DT, { ...STILL, emote: { what: 'dance', t, dance: typeof dance === 'string' ? dance : dance(beat) }, beat: beat % LOOP }); rig.root.updateMatrixWorld(true); each?.(beat); }
  } };
}

/** Dances for `beats` beats: how deep a hand gets into the body and the head, where the soles are, how far off the spot it gets, and how suddenly anything changes its pace. */
function watch(make: (typeof CAST)[number], beats: number, dance: (beat: number) => DanceName) {
  const { spec, rig, go } = dancer(make), p = new Vector3();
  const of = (bone: string): Prim[] => spec.body.filter((q) => q.bone === bone && !q.paint && !q.carve);
  const parts = ['hips', 'spine', 'chest', 'neck', 'head'].map((bone) => ({ bone, prims: of(bone) })).filter((b) => b.prims.length);
  const hands = ['L', 'R'].map((s) => { const prims = spec.paws.glove.filter((q) => q.bone === `hand${s}`); return { bone: `hand${s}`, points: filled(prims, 0.018) }; });
  const sole = soleOf(spec), deep = { at: 0, d: -1 }, low = { at: 0, d: 1 }, high = { at: 0, d: 0 }, off = { at: 0, d: 0 }, jerk = { at: 0, d: 0, bone: '' };
  const watched = ['hips', 'head', 'handL', 'handR', 'footL', 'footR'], was = new Map<string, Vector3>(), pace = new Map<string, Vector3>();
  let n = 0;
  go(beats, 0, dance, (beat) => {
    const floor = ['L', 'R'].map((s) => Math.min(...sole.map((q) => rig.bone(`foot${s}`).localToWorld(p.set(0, q.y, q.z)).y - q.r)));
    if (Math.min(...floor) < low.d) { low.d = Math.min(...floor); low.at = beat; }
    if (Math.min(...floor) > high.d) { high.d = Math.min(...floor); high.at = beat; }
    const hips = rig.bone('hips').getWorldPosition(p), far = Math.hypot(hips.x, hips.z);
    if (far > off.d) { off.d = far; off.at = beat; }
    for (const bone of watched) {
      const now = rig.bone(bone).getWorldPosition(new Vector3()), before = was.get(bone);
      if (before) {
        const v = now.clone().sub(before).divideScalar(DT), u = pace.get(bone);
        // How suddenly it changes its pace, once the dance is under way.
        if (u && beat > 1) { const d = v.distanceTo(u); if (d > jerk.d) { jerk.d = d; jerk.at = beat; jerk.bone = bone; } }
        pace.set(bone, v);
      }
      was.set(bone, now);
    }
    if (n++ % 4) return;
    for (const h of hands) for (const q of h.points) {
      rig.bone(h.bone).localToWorld(p.copy(q).sub(rig.rest(h.bone)));
      const w = p.clone();
      for (const b of parts) { const l = rig.bone(b.bone).worldToLocal(p.copy(w)).add(rig.rest(b.bone)), d = -fieldAt(b, l.x, l.y, l.z); if (d > deep.d) { deep.d = d; deep.at = beat; } }
    }
  });
  return { deep, low, high, off, jerk, text: JSON.stringify({ deep, low, high, off, jerk }) };
}

describe.each(CAST.map((make) => [make().name, make] as const))('%s', (_, make) => {
  it.each(DANCES)('%s: hands out of the body, feet on the floor and no jerks, about where it stood', (dance) => {
    const told = watch(make, ROUND + 2, () => dance);
    expect(told.deep.d, told.text).toBeLessThan(0);
    expect(told.low.d, told.text).toBeGreaterThan(-0.006);
    expect(told.high.d, told.text).toBeLessThan(0.12);
    expect(told.off.d, told.text).toBeLessThan(0.5);
    expect(told.jerk.d, told.text).toBeLessThan(1.4);
  }, 20000);

  it('turns one dance into another without a jerk, wherever it is in it, and asked twice over', () => {
    // Out of the spin of the Snakehips, which is at beats 12 to 14, among the rest.
    const order: DanceName[] = ['charleston', 'snakehips', 'shimmy', 'truckin', 'snakehips', 'charleston', 'truckin', 'shimmy'], told = watch(make, 32, (beat) => {
      if (beat > 25 && beat < 25.4) return 'charleston';
      return order[beat < 11 ? 0 : beat < 13.1 ? 1 : beat < 17.7 ? 2 : beat < 22.3 ? 3 : beat < 25 ? 4 : beat < 28.8 ? 5 : beat < 30.2 ? 6 : 7];
    });
    expect(told.deep.d, told.text).toBeLessThan(0.02);
    expect(told.low.d, told.text).toBeGreaterThan(-0.006);
    // More than within one dance: arms that open in the middle of a spin are swung round by it, which alone is a change of 1 a frame.
    expect(told.jerk.d, told.text).toBeLessThan(1.6);
  }, 20000);

  it('is in step with another who began later, and comes round to where it was', () => {
    const one = dancer(make), two = dancer(make), usual = usualOf(make().name);
    const clock = (d: typeof one): { time: number } => d.a as unknown as { time: number };
    one.go(LOOP, 0, usual); one.go(5, 0, usual);
    // Breathing is each guest's own; here the two breathe together.
    clock(two).time = clock(one).time;
    one.go(3, 5, usual); two.go(3, 5, usual);
    // Both are now at beat 8: one after a whole loop and more.
    for (const bone of ['hips', 'spine', 'armL', 'foreR', 'thighL', 'shinR', 'footL']) expect(one.rig.bone(bone).quaternion.angleTo(two.rig.bone(bone).quaternion), bone).toBeLessThan(0.002);
  });
});

it('counts the beat by the clock of the room, round and round, before the clock begins as after', () => {
  expect(beatAt(0)).toBe(0);
  expect(beatAt(BEAT * 1000 * 5)).toBeCloseTo(5);
  expect(beatAt(BEAT * 1000 * (LOOP + 3.5))).toBeCloseTo(3.5);
  expect(beatAt(-BEAT * 1000)).toBeCloseTo(LOOP - 1);
});
