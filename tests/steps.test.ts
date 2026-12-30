import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { Animator, type Motion } from '../src/characters/animator';
import { CAST } from '../src/characters/cast';
import type { Character } from '../src/characters/character';
import { Rig } from '../src/characters/rig';
import type { Input } from '../src/core/input';
import type { FollowCamera } from '../src/player/camera';
import { Player, RUN, WALK } from '../src/player/controller';

const DT = 1 / 60, spec = CAST.map((make) => make()).find((s) => s.name === 'Dragon')!;

function guest(active: boolean) {
  const rig = new Rig(spec.bones), a = new Animator(rig, spec, { setBlink() {}, setGaze() {} }), keys = { x: 0, z: 0, run: false }, seen = { speed: 0 };
  const body = { name: 'x', radius: 0.3, tailReach: 1, noseReach: 0.3, height: 1.4, group: { visible: true }, place() {}, eyes: (v: Vector3) => v, anchor: (v: Vector3) => v, setOwnEyes() {}, setDistance() {},
    update: (dt: number, m: Motion) => { seen.speed = m.speed; a.update(dt, { ...m, touch: null }); } } as unknown as Character;
  const view = { yaw: 0, pitch: 0, inside: false, firstPerson: false, snap() {}, update() {} } as unknown as FollowCamera;
  const p = new Player(body, { axis: () => keys, isHeld: () => keys.run } as unknown as Input, view, [], { halfWidth: 1e3, halfDepth: 1e3, height: 3 }, [], { x: 0, z: 0, yaw: 0 });
  p.present = true; p.active = active;
  const at = (bone: string): Vector3 => rig.bone(bone).getWorldPosition(new Vector3());
  const pose = (): number => {
    rig.root.updateMatrixWorld(true);
    const [l, r] = ['L', 'R'].map((s) => { const d = at(`foot${s}`).sub(at(`thigh${s}`)); return Math.atan2(d.z, -d.y); });
    return (Math.abs(l - r) * 180) / Math.PI;
  };
  return { p, keys, seen, pose };
}

function watch(run: boolean, hears: (frame: number) => boolean, frame: (i: number) => number, each: (seen: { moved: number; speed: number; legs: number; i: number }) => void): void {
  const me = guest(true), other = guest(false);
  for (let i = 0; i < 600; i++) {
    me.keys.z = i > 60 && i < 400 ? 1 : 0; me.keys.run = run;
    me.p.update(DT);
    if (i === 0 || hears(i)) other.p.remote = { x: me.p.x, z: me.p.z, yaw: me.p.yaw, gazeYaw: 0, gazePitch: 0, y: 0 };
    const x = other.p.x, z = other.p.z, dt = frame(i);
    other.p.update(dt);
    each({ moved: Math.hypot(other.p.x - x, other.p.z - z), speed: other.seen.speed, legs: other.pose(), i });
  }
}

describe('the steps of a guest someone else plays', () => {
  it.each([['a walk', false, WALK], ['a run', true, RUN]] as const)('are as fast as they move: %s', (_, run, pace) => {
    let speed = 0, moved = 0, n = 0;
    watch(run, (i) => i % 4 === 0, () => DT, (s) => { if (s.i > 150 && s.i < 390) { speed += s.speed; moved += s.moved / DT; n++; } });
    expect(speed / n / (moved / n)).toBeCloseTo(1, 1);
    expect(speed / n).toBeGreaterThan(pace * 0.93);
    expect(speed / n).toBeLessThan(pace * 1.07);
  });

  it('go with them when their line stalls: never a glide on still legs, nor a walk on the spot', () => {
    let glide = 0, spot = 0, still = 0;
    watch(false, (i) => i % 90 === 0, () => DT, ({ moved, speed }) => {
      glide = moved / DT > 0.5 && speed < 0.1 ? glide + 1 : 0;
      still = moved / DT < 0.02 ? still + 1 : 0;
      if (still > 30) spot = Math.max(spot, speed);
      expect(glide).toBeLessThan(4);
    });
    expect(spot).toBeLessThan(0.1);
  });

  it('stay under them when a frame takes no time', () => {
    let widest = 0;
    watch(true, (i) => i % 4 === 0, (i) => (i % 3 ? DT : 0), ({ legs }) => { widest = Math.max(widest, legs); });
    expect(widest).toBeGreaterThan(20);
    expect(widest).toBeLessThan(110);
  });
});

describe('the steps of your own guest', () => {
  it('are no slower for frames that take no time', () => {
    const { p, keys } = guest(true);
    keys.z = 1;
    for (let i = 0; i < 120; i++) p.update(i % 2 ? 0 : DT);
    const z = p.z;
    for (let i = 0; i < 120; i++) p.update(i % 2 ? 0 : DT);
    expect(Math.abs(p.z - z)).toBeCloseTo(WALK, 1);
  });
});

describe('stepping to a place', () => {
  const walks = (sidling?: boolean): { turned: number; end: number[] } => {
    const { p } = guest(true); p.still = true; p.stepTo({ x: 0, z: -2, yaw: 0 }, sidling); let turned = 0;
    for (let i = 0; i < 300 && p.underWay; i++) { p.update(DT, new Vector3()); turned = Math.max(turned, Math.abs(Math.sin(p.yaw / 2))); }
    return { turned, end: [p.x, p.z, Math.abs(Math.sin(p.yaw / 2))] };
  };
  it('is done facing the way they go, or backwards with their eyes on the same thing', () => {
    const turned = walks(), backed = walks(true); expect(turned.turned).toBeGreaterThan(0.9); expect(backed.turned).toBeLessThan(0.05);
    for (const { end } of [turned, backed]) { expect(end[1]).toBeCloseTo(-2, 0); expect(end[2]).toBeLessThan(0.06); }
  });
});
