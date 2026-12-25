import { Matrix4, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { Animator, type Motion } from '../src/characters/animator';
import { CAST } from '../src/characters/cast';
import type { Character } from '../src/characters/character';
import type { Face } from '../src/characters/face';
import { CROUCH, DOWN, JUMP, leapAt, RISE, riseAt, STILL } from '../src/characters/jump';
import { Rig } from '../src/characters/rig';
import { measure } from '../src/characters/tailoring/form';
import { dressUp } from '../src/characters/tailoring/outfit';
import { Bindings } from '../src/core/bindings';
import type { Input } from '../src/core/input';
import { isMessage } from '../src/net/protocol';
import type { FollowCamera } from '../src/player/camera';
import { Player, RUN, type Level } from '../src/player/controller';
import type { Seat } from '../src/player/seats';
import { boxAt, type Bounds, type Box } from '../src/world/colliders';

const HALL: Bounds = { halfWidth: 8, halfDepth: 8, height: 3 };
const DT = 1 / 60;

/** A guest with only what jumping needs, keys held down by the test, and what the body and the camera were last told. */
function jumper(boxes: Box[] = [], seats: Seat[] = []) {
  const keys = { x: 0, z: 0, run: false }, seen = { y: 0, jump: null as number | null, eye: 0, pace: 0 };
  const body = { name: 'x', radius: 0.3, tailReach: 1, noseReach: 0.3, height: 1.4, group: { visible: true }, place: (_x: number, _z: number, _yaw: number, y: number) => { seen.y = y; }, update: (_: number, m: Motion) => { seen.jump = m.jump ?? null; seen.pace = m.speed; }, anchor: (v: Vector3) => v.set(0, seen.y + 1.2, 0) } as unknown as Character;
  const view = { yaw: 0, pitch: 0, inside: false, firstPerson: false, snap: () => {}, update: (_: number, eye: Vector3) => { seen.eye = eye.y; } } as unknown as FollowCamera;
  const p = new Player(body, { axis: () => keys, isHeld: () => keys.run } as unknown as Input, view, boxes, HALL, seats, { x: 0, z: 0, yaw: Math.PI });
  p.present = true; p.active = true;
  const run = (seconds: number, each?: () => void): void => { for (let i = 0; i < Math.round(seconds / DT); i++) { p.update(DT); each?.(); } };
  return { p, keys, seen, view, run };
}
const seat = (): Seat => ({ id: 1, x: 0, y: 0.43, z: -1, yaw: 0, tail: 1, width: 0.45, front: 0.45, arm: 0.2, occupant: null });

describe('a jump', () => {
  it('goes up a modest height and comes back exactly to the floor', () => {
    expect(riseAt(0)).toBe(0);
    expect(riseAt(CROUCH)).toBe(0);
    expect(riseAt((CROUCH + DOWN) / 2)).toBeCloseTo(RISE, 9);
    expect(RISE).toBeGreaterThanOrEqual(0.35);
    expect(RISE).toBeLessThanOrEqual(0.45);
    for (const t of [DOWN, DOWN + 0.01, JUMP, 9]) expect(riseAt(t)).toBe(0);
  });
  it('begins and ends in the pose there is without one, with no jolt between', () => {
    expect(leapAt(0, { ...STILL })).toEqual(STILL);
    for (const v of Object.values(leapAt(JUMP, { ...STILL }))) expect(v).toBeCloseTo(0, 9);
    const was = { ...STILL }, now = { ...STILL };
    for (let t = 0; t < JUMP; t += 0.001) {
      leapAt(t, now);
      for (const k of ['bend', 'wind', 'toes', 'air', 'arms', 'rise'] as const) expect(Math.abs(now[k] - was[k])).toBeLessThan(0.05);
      Object.assign(was, now);
    }
  });
  it('is on Space, and Space does not open doors', () => {
    const b = new Bindings();
    expect(b.actionFor('Space')).toBe('jump');
    expect(b.codesFor('interact')).toEqual(['KeyE']);
  });
});

describe('jumping', () => {
  it('is once for each press, however often it is pressed on the way', () => {
    const { p, seen, run } = jumper();
    p.jump();
    let ups = 0, was = 0, top = 0;
    run(JUMP - 0.05, () => { p.jump(); if (seen.y > 0 && was === 0) ups++; was = seen.y; top = Math.max(top, seen.y); });
    run(1, () => { if (seen.y > 0 && was === 0) ups++; was = seen.y; });
    expect(ups).toBe(1);
    expect(top).toBeCloseTo(RISE, 2);
    expect(seen.y).toBe(0);
    expect(p.jumping).toBeNull();
    p.jump();
    run(0.3);
    expect(seen.y).toBeGreaterThan(0.2);
  });
  it('lands exactly on the floor it left, upstairs too, and that floor is what others are told', () => {
    const { p, seen, run } = jumper();
    p.setLevel({ boxes: [], bounds: { ...HALL, floor: 3.4 }, seats: [] });
    p.jump();
    run(0.4);
    expect(seen.y).toBeGreaterThan(3.7);
    expect(p.floor).toBe(3.4);
    run(0.5);
    expect(seen.y).toBe(3.4);
  });
  it('is not begun on the stairs, and one carried onto them comes down on the steps', () => {
    const stairs: Level = { boxes: [], bounds: HALL, seats: [], height: (_x, z) => Math.max(0, -z * 0.6) };
    const { p, keys, seen, run } = jumper();
    keys.z = 1; keys.run = true;
    run(0.5);
    p.jump();
    run(0.2);
    p.setLevel(stairs);
    run(0.4, () => expect(seen.y).toBeGreaterThanOrEqual(p.floor));
    run(0.3);
    expect(p.floor).toBeGreaterThan(0.5);
    expect(seen.y).toBe(p.floor);
    run(0.3);
    p.jump();
    expect(p.jumping).toBeNull();
  });
  it('is not for a guest who is seated, getting up, on the way to a seat, busy, or played by someone else', () => {
    const none = (p: Player): void => { p.jump(); expect(p.jumping).toBeNull(); };
    const a = jumper([], [seat()]);
    a.p.interact();
    none(a.p);
    a.run(4);
    expect(a.p.seat).not.toBeNull();
    none(a.p);
    a.p.interact();
    a.run(DT);
    none(a.p);
    a.run(1);
    a.p.still = true;
    none(a.p);
    a.p.still = false; a.p.active = false;
    none(a.p);
    a.p.active = true;
    a.p.jump();
    expect(a.p.jumping).toBe(0);
  });
  it('carries a run through the air at the same speed, keys or no keys, and stops once down', () => {
    const { p, keys, seen, run } = jumper();
    keys.z = 1; keys.run = true;
    run(1);
    expect(seen.pace).toBeGreaterThan(RUN * 0.98);
    p.jump();
    run(0.2);
    keys.z = 0; keys.run = false;
    const from = p.z;
    run(0.4);
    expect((from - p.z) / 0.4).toBeGreaterThan(RUN * 0.97);
    run(1);
    expect(seen.pace).toBeLessThan(0.05);
  });
  it('goes over nothing: a low table stops it as it stops a walk', () => {
    const { p, keys, run } = jumper([boxAt(0, -2, 2, 0.6, 0.2)]);
    keys.z = 1; keys.run = true;
    run(0.45);
    p.jump();
    run(2);
    expect(p.z).toBeGreaterThan(-1.7 + 0.299);
  });
  it('takes the camera up by less, smoothly, and by all of it through their own eyes', () => {
    const a = jumper(), b = jumper();
    (b.view as { firstPerson: boolean }).firstPerson = true;
    a.p.jump(); b.p.jump();
    let high = 0, eyes = 0;
    a.run(JUMP, () => { high = Math.max(high, a.seen.eye - 1.2); });
    b.run(JUMP, () => { eyes = Math.max(eyes, b.seen.eye - 1.2); });
    expect(high).toBeGreaterThan(0.05);
    expect(high).toBeLessThan(0.2);
    expect(eyes).toBeCloseTo(RISE, 2);
  });
  it('is seen in the other browsers, whole and once, from what they are told', () => {
    const me = jumper(), other = jumper();
    other.p.active = false;
    const tell = (): void => { other.p.remote = { x: me.p.x, z: me.p.z, yaw: me.p.yaw, gazeYaw: 0, gazePitch: 0, y: me.p.floor, ...(me.p.jumping !== null && { jump: me.p.jumping }) }; };
    let ups = 0, was = 0, top = 0, least = 9, n = 0;
    const both = (seconds: number): void => { for (let i = 0; i < seconds / DT; i++) {
      me.p.update(DT);
      if (n++ % 4 === 0) tell();
      other.p.update(DT);
      if (other.seen.jump !== null) least = Math.min(least, other.seen.jump);
      if (other.seen.y > 0 && was === 0) ups++;
      was = other.seen.y; top = Math.max(top, was);
    } };
    both(0.5);
    me.p.jump();
    both(1.5);
    expect(ups).toBe(1);
    expect(top).toBeCloseTo(RISE, 2);
    // From its first moment, not from half way down the crouch.
    expect(least).toBeLessThan(0.03);
    expect(other.seen.y).toBe(0);
    // A second one straight after the first is another jump.
    me.p.jump();
    both(JUMP);
    me.p.jump();
    both(1.5);
    expect(ups).toBe(3);
  });
  it('is told as an extra that older copies of the page do without', () => {
    const s = { i: 2, x: 1, z: -2, yaw: 0.5, seat: -1, gy: 0, gp: 0, y: 3.4 };
    expect(isMessage({ t: 'state', s })).toBe(true);
    expect(isMessage({ t: 'state', s: { ...s, j: 0.31 } })).toBe(true);
    for (const j of [NaN, -0.1, 60, '0.3', null]) expect(isMessage({ t: 'state', s: { ...s, j } })).toBe(false);
  });
});

const still = new Proxy({}, { get: () => () => 0 }) as Face;

describe.each(CAST.map((make) => make()))('the $name in a jump', (spec) => {
  const rig = new Rig(spec.bones), worn = dressUp(measure(spec, rig), spec.wear, 0.013).meshes, hangs = spec.wear.skirt?.cloth ?? (spec.wear.jacket?.long ? spec.wear.jacket.cloth : null), skirt = hangs ? worn.find((m) => JSON.stringify(m.fabric) === JSON.stringify(hangs))!.geometry : null;
  const ends = (which: RegExp) => spec.body.filter((q) => which.test(q.bone) && q.ends && !q.paint).map((q) => ({ bone: rig.indexOf(q.bone), a: new Vector3(...q.ends![0]), b: new Vector3(...q.ends![1]), r: q.radii! }));
  const feet = ends(/^(foot|shin)/), shins = ends(/^shin/), tail = ends(/^tail/);
  /** One jump at this speed: the lowest its feet, its tail and its skirt get, from the floor, and how deep a leg goes into the skirt. */
  const watch = (speed: number, jumps: boolean): { feet: number; tail: number; hem: number; through: number } => {
    const animator = new Animator(rig, spec, still, null, 0.6), out = { feet: 9, tail: 9, hem: 9, through: 0 };
    const v = new Vector3(), at = new Vector3(), a = new Vector3(), b = new Vector3();
    for (let f = -60; f < 90; f++) {
      const t = f * DT, jump = t >= 0 && t < JUMP ? t : null, up = jump === null || !jumps ? 0 : riseAt(jump);
      animator.update(DT, { speed, turn: 0, gazeYaw: 0, gazePitch: 0, seated: false, seat: null, talking: 0, jump: jumps ? jump : null });
      if (jump === null) continue;
      rig.root.updateMatrixWorld(true);
      const move = rig.skeleton.bones.map((o, i) => new Matrix4().multiplyMatrices(o.matrixWorld, rig.skeleton.boneInverses[i]));
      const low = (list: typeof feet): number => Math.min(9, ...list.flatMap((q) => [v.copy(q.a).applyMatrix4(move[q.bone]).y - q.r[0], v.copy(q.b).applyMatrix4(move[q.bone]).y - q.r[1]])) + up;
      out.feet = Math.min(out.feet, low(feet)); out.tail = Math.min(out.tail, low(tail));
      if (!skirt) continue;
      const p = skirt.getAttribute('position'), si = skirt.getAttribute('skinIndex'), sw = skirt.getAttribute('skinWeight');
      const legs = shins.map((q) => ({ a: q.a.clone().applyMatrix4(move[q.bone]), b: q.b.clone().applyMatrix4(move[q.bone]), r: q.r }));
      for (let i = 0; i < p.count; i++) {
        if (p.getY(i) > spec.legs.ankle + spec.legs.shin) continue;
        at.set(0, 0, 0);
        for (let k = 0; k < 4; k++) if (sw.getComponent(i, k)) at.addScaledVector(v.fromBufferAttribute(p, i).applyMatrix4(move[si.getComponent(i, k)]), sw.getComponent(i, k));
        out.hem = Math.min(out.hem, at.y + up);
        for (const l of legs) {
          a.subVectors(at, l.a); b.subVectors(l.b, l.a);
          const h = Math.max(0, Math.min(1, a.dot(b) / b.lengthSq()));
          out.through = Math.max(out.through, l.r[0] + (l.r[1] - l.r[0]) * h - a.addScaledVector(b, -h).length());
        }
      }
    }
    return out;
  };
  it.each([0, 1.15, RUN])('keeps feet, tail and skirt out of the floor, and legs in the skirt, at %f m/s', (speed) => {
    // Against the same moments without the jump: a foot rolls over its toes in a walk as it is.
    const w = watch(speed, true), usual = watch(speed, false);
    expect(w.feet).toBeGreaterThan(usual.feet - 0.01);
    expect(w.tail).toBeGreaterThan(Math.min(usual.tail, 0.3) - 0.01);
    expect(w.hem).toBeGreaterThan(-0.015);
    expect(w.through).toBeLessThan(0.002);
  }, 30000);
});
