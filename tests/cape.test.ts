import { Matrix4, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { Animator } from '../src/characters/animator';
import { CAST } from '../src/characters/cast';
import { HATS } from '../src/characters/cast/millinery';
import { DANCES } from '../src/characters/dances';
import type { Face } from '../src/characters/face';
import { Rig } from '../src/characters/rig';
import { fieldAt } from '../src/characters/sdf';
import { measure } from '../src/characters/tailoring/form';
import { dressUp } from '../src/characters/tailoring/outfit';
import { CAME_AS, dressed, EXTRAS, nameOf, type Look } from '../src/characters/wardrobe';

const names = CAST.map((make) => make().name), OFFICER = names.indexOf('Penguin'), SUIT: Look = [0, OFFICER + 1, 0, 0, 0];
const SEAT = { y: 0.45, front: 0.25, width: 0.6, arm: 0, tail: 1 };

function caped(i: number) {
  const spec = dressed(i, i === OFFICER ? CAME_AS : SUIT), rig = new Rig(spec.bones), a = new Animator(rig, spec, new Proxy({}, { get: () => () => 0 }) as Face);
  const outfit = dressUp(measure(spec, rig), spec.wear, 0.02), cloth = JSON.stringify(spec.wear.cape!.cloth), g = outfit.meshes.find((m) => JSON.stringify(m.fabric) === cloth)!.geometry;
  const p = g.getAttribute('position'), si = g.getAttribute('skinIndex'), sw = g.getAttribute('skinWeight');
  const place = { position: { x: 0, y: 0, z: 0 }, rotation: { y: 0 } };
  const step = (more: { speed?: number; turn?: number }): void => {
    const { speed = 0, turn = 0 } = more;
    place.rotation.y += turn / 60; place.position.x += Math.sin(place.rotation.y) * speed / 60; place.position.z += Math.cos(place.rotation.y) * speed / 60;
    a.update(1 / 60, { speed, turn, gazeYaw: 0, gazePitch: 0, seated: false, seat: null, talking: 0, ...more } as never, place);
  };
  const pose = (more: object, frames = 200): Vector3[] => {
    for (let k = 0; k < frames; k++) step(more);
    rig.root.updateMatrixWorld(true);
    const move = rig.skeleton.bones.map((o, k) => new Matrix4().multiplyMatrices(o.matrixWorld, rig.skeleton.boneInverses[k])), v = new Vector3();
    return Array.from({ length: p.count }, (_, n) => { const at = new Vector3(); for (let k = 0; k < 4; k++) at.addScaledVector(v.fromBufferAttribute(p, n).applyMatrix4(move[si.getComponent(n, k)]), sw.getComponent(n, k)); return at; });
  };
  return { spec, rig, outfit, step, pose, place, far: (on: boolean): void => { a.plainCape = on; } };
}
const behind = (l: Vector3[]): number => Math.max(...l.map((v) => -v.z)), aside = (l: Vector3[]): number => Math.max(...l.map((v) => Math.abs(v.x)));
const apart = (a: Vector3[], b: Vector3[]): number => Math.max(...a.map((v, n) => v.distanceTo(b[n])));
const lowest = (l: Vector3[]): number => Math.min(...l.map((v) => v.y));

describe.each(names.map((name, i) => [name, i] as const))("the officer's cape on the %s", (_name, i) => {
  const { spec, rig, outfit, step, pose, place, far } = caped(i), { ankle, shin, thigh } = spec.legs;

  it('hangs to the shins, clear of the floor, and lies on the seat and not through it once they sit', () => {
    const low = lowest(pose({}));
    expect(low).toBeGreaterThan(ankle); expect(low).toBeLessThan(ankle + shin);
    const sat = lowest(pose({ seated: true, seat: SEAT }));
    expect(sat).toBeGreaterThan(SEAT.y - 0.01); expect(sat).toBeLessThan(SEAT.y + 0.02);
    expect(lowest(pose({}))).toBeCloseTo(low, 2);
  });

  it('only sways with the shoulders below while they wave', () => {
    const still = pose({}), wave = pose({ emote: { what: 'wave', t: 0.9 } }, 90), moved = still.map((v, n) => wave[n].distanceTo(v));
    expect(Math.max(...moved.filter((_, n) => still[n].y < ankle + shin + thigh))).toBeLessThan(0.04);
  });

  it.each([['near', false], ['far away', true]] as const)('streams out behind them on a run and hangs as it did three seconds after they stop, seen from %s', (_from, plain) => {
    far(plain);
    const still = pose({}, 400), run = pose({ speed: 3 }, 120), rest = pose({}, 180);
    expect(behind(run)).toBeGreaterThan(behind(still) + 0.12); expect(lowest(run)).toBeGreaterThan(lowest(still) + 0.03);
    expect(apart(rest, still)).toBeLessThan(0.05);
    far(false);
  });

  it('swings on for a moment after they stop, and does not stop dead with them', () => {
    const still = pose({}, 400);
    pose({ speed: 3 }, 120);
    expect(behind(pose({}, 6))).toBeGreaterThan(behind(still) + 0.08);
  });

  it('flares when they turn on the spot', () => {
    const still = pose({}, 400);
    expect(aside(pose({ turn: 6 }, 60))).toBeGreaterThan(aside(still) + 0.1);
  });

  it('does not fly up when they are set down somewhere else', () => {
    const still = pose({}, 400);
    place.position.x += 6;
    expect(apart(pose({}, 1), still)).toBeLessThan(0.03);
  });

  it('is never cut by an arm or a hand, whatever they dance, wave, clap, laugh, walk or run', () => {
    const limbs = ['L', 'R'].flatMap((s) => [...['arm', 'fore'].map((b) => ({ bone: b + s, prims: spec.body.filter((p) => p.name === b + s), sleeve: 0.012 })), { bone: `hand${s}`, prims: spec.paws.glove.filter((p) => p.bone === `hand${s}`), sleeve: 0 }]);
    const moves: [string, (t: number) => object][] = [...DANCES.map((dance): [string, (t: number) => object] => [dance, (t) => ({ emote: { what: 'dance', t, dance }, beat: t * 2 })]), ...(['wave', 'applaud', 'laugh'] as const).map((what): [string, (t: number) => object] => [what, (t) => ({ emote: { what, t: Math.min(t, 2) } })]), ['walk', () => ({ speed: 1.15 })], ['run', () => ({ speed: 3 })]];
    for (const [name, at] of moves) {
      pose({}, 60);
      for (let f = 0; f < ((DANCES as string[]).includes(name) ? 480 : 120); f += 12) {
        for (let k = 0; k < 11; k++) step(at((f + k) / 60));
        const cape = pose(at((f + 11) / 60), 1), p = new Vector3();
        for (const { bone, prims, sleeve } of limbs) {
          const into = rig.bone(bone).matrixWorld.clone().invert(), rest = rig.rest(bone);
          let deep = 0;
          for (const v of cape) { p.copy(v).applyMatrix4(into).add(rest); deep = Math.max(deep, sleeve - fieldAt({ prims }, p.x, p.y, p.z)); }
          expect(deep, `${name} ${bone} at ${(f / 60).toFixed(1)}`).toBeLessThan(0.008);
        }
      }
    }
  });

  it('takes the tail out with it when an arm pushes it back', () => {
    if (!rig.has('tail0')) return;
    const bare = dressed(i, [0, 1, 0, 0, 0]), other = new Rig(bare.bones), b = new Animator(other, bare, new Proxy({}, { get: () => () => 0 }) as Face), up = (r: Rig): number => new Vector3(0, 0, -1).applyQuaternion(r.bone('tail0').quaternion).y;
    let most = 0;
    for (let f = 0; f < 300; f++) {
      const now = { speed: 0, turn: 0, gazeYaw: 0, gazePitch: 0, seated: false, seat: null, talking: 0, emote: { what: 'dance', t: f / 60, dance: 'truckin' }, beat: f / 30 };
      step(now); b.update(1 / 60, now as never);
      most = Math.max(most, up(rig) - up(other));
    }
    expect(most).toBeGreaterThan(0.15);
  });

  it('stays behind the legs as they walk', () => {
    pose({ speed: 1.4 }, 100);
    let seen = 0;
    for (let k = 0; k < 20; k++) {
      const cape = pose({ speed: 1.4 }, 4);
      for (const s of ['L', 'R']) {
        const calf = rig.bone(`foot${s}`).getWorldPosition(new Vector3()).lerp(rig.bone(`shin${s}`).getWorldPosition(new Vector3()), 0.7);
        for (const v of cape) if (Math.abs(v.y - calf.y) < 0.03 && Math.abs(v.x - calf.x) < 0.06) { expect(calf.z - v.z).toBeGreaterThan(0.08); seen++; }
      }
    }
    expect(seen).toBeGreaterThan(20);
  });

  it('comes with a coat cut to their legs, a belt with a silver buckle and a chain', () => {
    const { long, cloth, belt } = spec.wear.jacket!, of = (fabric: object): number => outfit.meshes.findIndex((m) => JSON.stringify(m.fabric) === JSON.stringify(fabric));
    expect(long!.fitted).toBe(true);
    const at = outfit.meshes[of(cloth)].geometry.getAttribute('position'), near: number[] = [];
    for (let n = 0; n < at.count; n++) if (at.getZ(n) > 0.05 && Math.abs(at.getX(n)) < 0.012) near.push(at.getY(n));
    expect(Math.min(...near)).toBeGreaterThan((ankle + shin) * 0.7); expect(Math.min(...near)).toBeLessThan(ankle + shin);
    expect(of(belt!.metal)).toBeGreaterThanOrEqual(0); expect(of({ weave: 'pearl', color: belt!.hide })).toBeGreaterThanOrEqual(0);
    expect(spec.wear.chain).toBeDefined();
  });

  it('brings a chain that goes with another suit, and comes off for another accessory', () => {
    const chain = EXTRAS.findIndex((e) => e.name === 'Silver chain') + 2, other = i === 0 ? 2 : 1;
    const drawn = (look: Look): number => { const s = dressed(i, look); return dressUp(measure(s, new Rig(s.bones)), s.wear, 0.03).meshes.filter((m) => m.fabric.weave === 'gold' && m.fabric.color === 0xc3c8d0).length; };
    expect(drawn([0, other, 0, 0, 0])).toBe(0); expect(drawn([0, other, 0, 0, chain])).toBe(1);
    expect(dressed(i, [0, OFFICER + 1, 0, 0, 2]).wear.chain).toBeUndefined();
  });
});

it('gives everybody the boots and the cap as well', () => {
  const cap = HATS.findIndex((h) => h.name === 'Officer cap') + 2, boots = OFFICER + 2;
  expect(nameOf(0, 0, cap)).toBe('Officer cap'); expect(nameOf(0, 3, boots)).toBe('Black boots');
  for (const i of names.keys()) {
    expect(dressed(i, [0, 0, 0, boots, 0]).wear.shoes, names[i]).toEqual(dressed(OFFICER).wear.shoes);
    expect(dressed(i, [cap, 0, 0, 0, 0]).furMask, names[i]).toBeDefined();
  }
});
