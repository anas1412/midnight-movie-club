import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { buildCharacter } from '../src/characters/body';
import type { Character } from '../src/characters/character';
import { CAST } from '../src/characters/cast';
import { lighterReady } from '../src/characters/lighter';
import { Rig } from '../src/characters/rig';
import { giveWay, measureTail, tailDepths, type Bend, type Touch } from '../src/characters/tail';
import type { Input } from '../src/core/input';
import type { FollowCamera } from '../src/player/camera';
import { Player } from '../src/player/controller';
import { boxAt, PANELLING, type Bounds, type Box } from '../src/world/colliders';

await lighterReady;

const HALL: Bounds = { halfWidth: 4, halfDepth: 4, height: 3 };

/** A guest with only what walking needs, and keys held down by the test. */
function walker(boxes: Box[], at: { x: number; z: number; yaw: number }, keys: { x: number; z: number }): { p: Player; touch: () => Touch | null } {
  let touch: Touch | null = null;
  const body = { name: 'x', radius: 0.3, tailReach: 1, noseReach: 0.34, height: 1.4, group: { visible: true }, place: () => {}, update: (_: number, m: { touch?: Touch | null }) => { touch = m.touch ?? null; }, anchor: (v: Vector3) => v } as unknown as Character;
  const view = { yaw: 0, pitch: 0, inside: false, snap: () => {}, update: () => {} } as unknown as FollowCamera;
  const p = new Player(body, { axis: () => keys, isHeld: () => false } as unknown as Input, view, boxes, HALL, [], at);
  p.present = true; p.active = true;
  return { p, touch: () => touch };
}
const steps = (p: Player, seconds: number): void => { for (let i = 0; i < seconds * 60; i++) p.update(1 / 60); };

describe('a guest with a long tail', () => {
  // The camera looks down -z, so z: 1 walks toward -z.
  it('walks straight through a gap just wider than their body', () => {
    const chairs = [boxAt(-0.75, 0, 0.8, 0.8, 0.9), boxAt(0.75, 0, 0.8, 0.8, 0.9)], { p } = walker(chairs, { x: 0, z: 2, yaw: Math.PI }, { x: 0, z: 1 });
    steps(p, 3.4);
    expect(p.z).toBeLessThan(-1.5);
    expect(Math.abs(p.x)).toBeLessThan(1e-6);
  });
  it('turns to walk off sideways with chairs behind, and is not held back or pushed along', () => {
    const { p } = walker([boxAt(0, 0.75, 3, 0.8, 0.9)], { x: 0, z: 0, yaw: Math.PI }, { x: 1, z: 0 });
    steps(p, 1.5);
    expect(p.x).toBeGreaterThan(1.3);
    expect(Math.abs(p.z)).toBeLessThan(0.01);
  });
  it("walks past the end of someone else's tail", () => {
    const me = walker([], { x: 0, z: 2, yaw: Math.PI }, { x: 0, z: 1 }), them = walker([], { x: 0.8, z: 0, yaw: Math.PI / 2 }, { x: 0, z: 0 });
    me.p.others = [them.p]; them.p.others = [me.p];
    for (let i = 0; i < 200; i++) { me.p.update(1 / 60); them.p.update(1 / 60); }
    expect(me.p.z).toBeLessThan(-1.4);
    expect(Math.abs(me.p.x)).toBeLessThan(0.01);
  });
  it('still stops at the wall and at a chair in front', () => {
    const a = walker([], { x: 0, z: 0, yaw: Math.PI }, { x: 0, z: 1 }), b = walker([boxAt(0, -1.5, 1, 0.8, 0.9)], { x: 0, z: 0, yaw: Math.PI }, { x: 0, z: 1 });
    steps(a.p, 6); steps(b.p, 3);
    expect(a.p.z).toBeGreaterThan(-3.65);
    expect(b.p.z).toBeGreaterThan(-0.801);
  });
});

describe.each(CAST.map((make) => make()).filter((s) => s.tailBones > 1 || /Crow|Owl/.test(s.name)))("the $name's tail", (spec) => {
  const rig = new Rig(spec.bones), built = buildCharacter(spec, rig, 0.03), t = measureTail(spec, [built.skin, ...built.garments])!, base = rig.rest('tail0');
  let reach = 0;
  const at = built.skin.getAttribute('position');
  for (let i = 0; i < at.count; i++) reach = Math.max(reach, -at.getZ(i));
  if (t.stiff) reach = Math.max(reach, 0.34);
  const bent = (touch: Touch): Bend => giveWay(t, base, reach, 0, touch, { root: 0, joint: 0 });
  /** How deep the tail still goes at its worst, bent like that. */
  const left = (touch: Touch, b: Bend): number => Math.max(...tailDepths(t, base, reach, 0, touch, b));
  /** As near a wall as the body itself can stand: its own radius, and the panelling. */
  const close = Math.min(0.36, Math.max(0.2, rig.rest('armL').x * 1.42)) + PANELLING;
  const wall = (d: number): Touch => (_x, _y, z, r) => Math.max(0, -z + r - d);

  it('hangs as it was made with nothing near', () => { expect(bent(() => 0)).toEqual({ root: 0, joint: 0 }); });
  it('bends clear of a wall right behind, by no more than it must', () => {
    const near = bent(wall(close)), further = bent(wall(0.6));
    expect(left(wall(close), near)).toBeLessThan(0.035);
    expect(left(wall(0.6), further)).toBeLessThan(0.02);
    expect(Math.abs(further.root)).toBeLessThanOrEqual(Math.abs(near.root));
  });
  it('finds room for itself in a corner', () => {
    const corner: Touch = (x, _y, z, r) => Math.max(0, -z + r - close) + Math.max(0, x + r - close), c = bent(corner);
    expect(left(corner, c)).toBeLessThan(0.035);
  });
});
