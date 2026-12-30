import { BoxGeometry, Float32BufferAttribute, Group, Mesh, MeshBasicMaterial, SkinnedMesh, Vector3, type BufferGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import { Animator, type Motion } from '../src/characters/animator';
import { CAST } from '../src/characters/cast';
import { Character } from '../src/characters/character';
import { browOf, headless } from '../src/characters/own';
import { Rig } from '../src/characters/rig';
import type { Input } from '../src/core/input';
import type { FollowCamera } from '../src/player/camera';
import { Player } from '../src/player/controller';
import { LAYER } from '../src/render/layers';

const spec = CAST[0]();
function part(rig: Rig, bone: string, z: number): BufferGeometry {
  const at = rig.rest(bone), g = new BoxGeometry(0.1, 0.1, 0.1).translate(at.x, at.y, at.z + z), n = g.getAttribute('position').count, i = rig.skeleton.bones.indexOf(rig.bone(bone));
  g.setAttribute('skinIndex', new Float32BufferAttribute(Array.from({ length: n * 4 }, (_, k) => (k % 4 ? 0 : i)), 4));
  g.setAttribute('skinWeight', new Float32BufferAttribute(Array.from({ length: n * 4 }, (_, k) => (k % 4 ? 0 : 1)), 4));
  return g;
}
function guest() {
  const rig = new Rig(spec.bones), group = new Group(), look = new MeshBasicMaterial(), skin = (bone: string): SkinnedMesh => { const m = new SkinnedMesh(part(rig, bone, 0), look); m.bind(rig.skeleton); group.add(m); return m; };
  group.add(rig.root);
  const head = skin('head'), chest = skin('chest'), eye = new Mesh(new BoxGeometry(), look), ring = new Mesh(new BoxGeometry(), look);
  rig.bone('head').add(eye); rig.bone('handL').add(ring);
  return { rig, group, head, chest, eye, ring };
}
const seen = (o: Mesh): boolean => o.layers.isEnabled(LAYER.SOLID), mirrored = (o: Mesh): boolean => seen(o) || o.layers.isEnabled(LAYER.REFLECTED);

describe('a guest in their own eyes', () => {
  it('has a body and hands but no head, which a mirror still shows', () => {
    const g = guest(), body = Object.assign(Object.create(Character.prototype) as object, { group: g.group, rig: g.rig, own: null, unseen: false, holder: { raised: false } }) as unknown as Character;
    const own = (): SkinnedMesh[] => g.group.children.filter((o): o is SkinnedMesh => o instanceof SkinnedMesh && o.layers.isEnabled(LAYER.OWN));
    body.setOwnEyes(true);
    expect(own().map((o) => o.geometry.index!.count)).toEqual([0, 36]);
    expect([g.head, g.chest, g.eye, g.ring].map(seen)).toEqual([false, false, false, true]); expect([g.head, g.chest, g.eye, g.ring].every(mirrored)).toBe(true);
    body.setOwnEyes(true, false); expect(own()).toHaveLength(0); expect([g.head, g.chest, g.eye, g.ring].map(seen)).toEqual([false, false, false, false]); expect([g.head, g.ring].every(mirrored)).toBe(true);
    body.setOwnEyes(true); expect(own()).toHaveLength(2); expect(seen(g.ring)).toBe(true); expect(seen(g.eye)).toBe(false);
    body.setOwnEyes(false); expect(own()).toHaveLength(0); expect([g.head, g.chest, g.eye, g.ring].every(seen)).toBe(true);
  });
  it('is looked out of from in front of the collar, whatever the muzzle does', () => {
    const rig = new Rig(spec.bones), collar = part(rig, 'chest', 0.1).translate(0, rig.rest('neck').y - rig.rest('chest').y, 0);
    expect(browOf(rig, [collar, part(rig, 'head', 0.4)])).toBeCloseTo(rig.rest('chest').z + 0.175); expect(browOf(rig, [part(rig, 'hips', 0.4)])).toBeCloseTo(0.025);
  });
  it('is never looked at down its own collar, from a view too close behind it', () => {
    const body = Object.assign(Object.create(Character.prototype) as object, { group: new Group(), brow: 0.2 }) as unknown as Character;
    body.group.position.set(1, 0, 2); body.group.rotation.y = Math.PI / 2;
    const near = new Vector3(1.05, 1.5, 2.1), far = new Vector3(1.6, 1.5, 2); body.clear(near); body.clear(far);
    expect(near.x).toBeCloseTo(1.22); expect([near.y, near.z]).toEqual([1.5, 2.1]); expect(far.x).toBe(1.6);
  });
  it('keeps the parts it was made of', () => { const g = guest(), { bodies, whole } = headless(g.group, g.rig); expect(bodies.map((b) => b.material)).toEqual([g.head.material, g.chest.material]); expect(whole).toEqual(expect.arrayContaining([g.head, g.chest, g.eye])); expect(whole).not.toContain(g.ring); });
});

describe('walking with their own eyes', () => {
  const walker = (firstPerson: boolean) => {
    const keys = { x: 0, z: 0 }, last = { back: undefined as boolean | undefined };
    const body = { radius: 0.3, tailReach: 1, noseReach: 0.3, height: 1.4, brow: 0.1, group: {}, place() {}, anchor: (v: Vector3) => v.set(0, 0, 0), update: (_: number, m: Motion) => { last.back = m.back; } } as unknown as Character;
    const view = { yaw: Math.PI, pitch: 0, firstPerson, snap() {}, update(_: number, eye: Vector3) { this.z = eye.z; }, z: 0 };
    const p = new Player(body, { axis: () => keys, isHeld: () => false } as unknown as Input, view as unknown as FollowCamera, [], { halfWidth: 1e3, halfDepth: 1e3, height: 3 }, [], { x: 0, z: 0, yaw: 0 });
    p.present = p.active = true;
    return { p, view, keys, last, go: (x: number, z: number) => { keys.x = x; keys.z = z; for (let i = 0; i < 120; i++) p.update(1 / 60); return Math.atan2(Math.sin(p.yaw), Math.cos(p.yaw)); } };
  };
  it('keeps the body before them: they back away and sidle, and turn where they look', () => {
    const a = walker(true); expect(a.go(0, 1)).toBeCloseTo(0, 1); expect(a.last.back).toBe(false); expect(a.view.z).toBeCloseTo(0.1, 2);
    const { z } = a.p; expect(a.go(0, -1)).toBeCloseTo(0, 1); expect(a.last.back).toBe(true); expect(a.p.z).toBeLessThan(z); expect(Math.abs(a.go(1, 0))).toBeCloseTo(0.6, 1);
    a.view.yaw = Math.PI + 1; expect(a.go(0, 0)).toBeCloseTo(1, 1);
  });
  it('is not how it goes from behind: there they turn round', () => { const b = walker(false); expect(Math.abs(b.go(0, -1))).toBeCloseTo(Math.PI, 1); expect(b.last.back).toBe(false); });
  it('goes the other way round with the legs', () => {
    const swing = (back: boolean): number => {
      const rig = new Rig(spec.bones), a = new Animator(rig, spec, { setBlink() {}, setGaze() {} }), was = new Vector3(), at = new Vector3();
      let way = 0;
      for (let i = 0; i < 180; i++) { a.update(1 / 60, { speed: 1.15, back, turn: 0, seated: false, seat: null, gazeYaw: 0, gazePitch: 0, talking: 0 }); rig.root.updateMatrixWorld(true); rig.bone('footL').getWorldPosition(at); if (i > 60) way += (at.z - was.z) * (at.y - spec.legs.ankle); was.copy(at); }
      return way;
    };
    expect(swing(false)).toBeGreaterThan(0); expect(swing(true)).toBeLessThan(0);
  });
});
