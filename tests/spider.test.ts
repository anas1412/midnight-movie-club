import { Mesh, MeshStandardMaterial, Quaternion, SkinnedMesh, SphereGeometry, BufferAttribute, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import type { Motion } from '../src/characters/animator';
import { spider } from '../src/characters/cast/spider';
import { boneOf, LIMBS, TABLE } from '../src/characters/cast/spider-arms';
import { glovedHand, POSES } from '../src/characters/cast/spider-hands';
import { mergeRigid } from '../src/characters/merge';
import { Rig } from '../src/characters/rig';
import { COUNTER, KEEPER } from '../src/world/shop';

const STILL: Motion = { speed: 0, turn: 0, seated: false, seat: null, gazeYaw: 0, gazePitch: 0, talking: 0 };
const alive = (): { rig: Rig; run(seconds: number, talking?: number, each?: () => void): void } => {
  const spec = spider(), rig = new Rig(spec.bones);
  return { rig, run(seconds, talking = 0, each) { for (let i = 0; i < seconds * 30; i++) { for (const b of rig.skeleton.bones) b.quaternion.identity(); spec.pose!(rig, 1 / 30, { ...STILL, talking }); rig.root.updateMatrixWorld(true); each?.(); } } };
};
const at = (rig: Rig, name: string): Vector3 => rig.bone(name).getWorldPosition(new Vector3());

describe('the spider behind her counter', () => {
  it('has six arms beside two legs', () => {
    expect(LIMBS.length * 2).toBe(6);
  });
  it('rests two hands on the counter, never in it, however she breathes', () => {
    expect(TABLE + KEEPER.y).toBeCloseTo(COUNTER.y, 2);
    const { rig, run } = alive();
    run(16, 0, () => { for (const s of ['L', 'R']) { const y = at(rig, `hand${s}`).y; expect(y).toBeGreaterThan(TABLE + 0.015); expect(y).toBeLessThan(TABLE + 0.05); } });
  });
  it('keeps every arm in one piece while she moves and talks', () => {
    const { rig, run } = alive();
    run(16, 0.6, () => { for (const l of LIMBS) for (const s of ['L', 'R'] as const) { const [arm, fore, hand] = (['arm', 'fore', 'hand'] as const).map((p) => at(rig, boneOf(l.pair, p, s))); expect(arm.distanceTo(fore)).toBeCloseTo(l.upper, 4); expect(fore.distanceTo(hand)).toBeCloseTo(l.fore, 4); } });
  });
  it('lifts a hand off the counter to talk, and lays it down again', () => {
    const { rig, run } = alive();
    run(2); const before = at(rig, 'handR').y; run(2, 0.6); expect(at(rig, 'handR').y).toBeGreaterThan(before + 0.05); run(3); expect(at(rig, 'handR').y).toBeCloseTo(before, 2);
  });
  it('brings the glass up to her eye now and then', () => {
    const { rig, run } = alive();
    run(3); const low = at(rig, 'highHandR').y; run(5); expect(at(rig, 'highHandR').y).toBeGreaterThan(low + 0.04); run(6); expect(at(rig, 'highHandR').y).toBeCloseTo(low, 1);
  });
  it('lets the watch hang straight down but for its swing', () => {
    const { rig, run } = alive(), turn = new Quaternion();
    run(12, 0, () => { const down = new Vector3(0, -1, 0).applyQuaternion(rig.bone('watch').getWorldQuaternion(turn)); expect(down.y).toBeLessThan(-0.98); });
  });
  it('holds the coin by its rim, with room for a coin between finger and thumb', () => {
    const { tips, thumb } = glovedHand(POSES.coin, 1), gap = tips[0].distanceTo(thumb);
    expect(gap).toBeGreaterThan(0.028); expect(gap).toBeLessThan(0.05);
  });
});

it('bends a sleeve that is sewn to two bones, though it hangs on one', () => {
  const rig = new Rig(spider().bones), g = new SphereGeometry(0.1, 6, 4), n = g.getAttribute('position').count, bones = new Float32Array(n * 4), pulls = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) { bones[i * 4] = rig.indexOf('highArmL'); bones[i * 4 + 1] = rig.indexOf('highForeL'); pulls[i * 4] = pulls[i * 4 + 1] = 0.5; }
  g.setAttribute('skinIndex', new BufferAttribute(bones, 4)); g.setAttribute('skinWeight', new BufferAttribute(pulls, 4));
  rig.bone('chest').add(new Mesh(g, new MeshStandardMaterial({ emissive: 0x111111 })));
  const { meshes } = mergeRigid(rig);
  expect(meshes).toHaveLength(1); expect(meshes[0]).toBeInstanceOf(SkinnedMesh);
});
