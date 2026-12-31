import { Group, MeshBasicMaterial, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { Animator } from '../src/characters/animator';
import { CAST } from '../src/characters/cast';
import { EYES } from '../src/characters/character';
import type { Face } from '../src/characters/face';
import { LETS_FLY, LETS_GO, LONG, TableHands, throwerOf, ThrowingHands, type Hands, type Thrower } from '../src/characters/hands';
import { Holder, type Hold } from '../src/characters/holding';
import { Rig } from '../src/characters/rig';
import { DartsView } from '../src/play/dartsview';
import { Gestures } from '../src/play/gestures';
import type { Materials } from '../src/render/materials/library';
import { STOOLS } from '../src/world/games';
import { ANGLES, chairAt, inRoom, JACK, onTable } from '../src/world/props/jack-table';
import { WHEEL } from '../src/world/props/wheel-table';

const from = new Vector3(-0.17, 0.8, 0.2), to = new Vector3(0, 0.8, 0.3), rests = (): [Vector3, Vector3] => [new Vector3(0.28, 0.8, 0.1), new Vector3(-0.28, 0.8, 0.1)];
const run = (h: TableHands, s: number): void => { for (let t = 0; t < s - 1e-6; t += 0.01) h.update(0.01); };

describe('the hands at a table', () => {
  it('fetch a chip, carry it over, open, and go back to the edge', () => {
    const h = new TableHands(rests()); expect(h.busy).toBe(false); h.do('place', from, to); expect(h.busy).toBe(true);
    run(h, LONG.place * 0.26); expect(h.at[1].distanceTo(from)).toBeLessThan(0.02); expect(h.grip[1]).toBeGreaterThan(0.8);
    run(h, LONG.place * 0.19); expect(h.at[1].y).toBeGreaterThan(0.86); run(h, LONG.place * (LETS_GO + 0.08 - 0.45)); expect(h.at[1].distanceTo(to)).toBeLessThan(0.01); expect(h.grip[1]).toBeLessThan(0.4);
    run(h, LONG.place); expect(h.busy).toBe(false); expect(h.at[1].distanceTo(rests()[1])).toBeLessThan(0.01); expect(h.at[0].distanceTo(rests()[0])).toBeLessThan(0.01);
  });
  it('tap the felt with a finger for a card, and wave flat over it to stay', () => {
    const h = new TableHands(rests()), low: number[] = []; h.do('tap', from, to); let was = 1, falling = false;
    for (let t = 0; t < LONG.tap; t += 0.01) { h.update(0.01); if (h.at[1].y > was + 1e-6 && falling) low.push(t); falling = h.at[1].y < was - 1e-6; was = h.at[1].y; if (Math.abs(t - LONG.tap / 2) < 0.006) expect(h.point).toBeGreaterThan(0.95); }
    expect(low.length).toBeGreaterThanOrEqual(1); expect(h.point).toBeLessThan(0.05);
    const w = new TableHands(rests()), xs: number[] = []; w.do('wave', from, to); for (let t = 0; t < LONG.wave; t += 0.01) { w.update(0.01); if (t > 0.3 && t < 0.8) xs.push(w.at[1].x); expect(w.point).toBe(0); }
    expect(Math.max(...xs)).toBeGreaterThan(to.x + 0.05); expect(Math.min(...xs)).toBeLessThan(to.x - 0.05);
  });
  it('hurry when more is asked of them, and forget what is too much', () => { const h = new TableHands(rests()); for (let i = 0; i < 9; i++) h.do('place', from, to); run(h, LONG.place * 2.4); expect(h.busy).toBe(false); });
  it('never leave the wood', () => { for (const what of ['place', 'tap', 'wave', 'rake'] as const) { const h = new TableHands(rests()); h.do(what, from, to); for (let t = 0; t < 1.3; t += 0.01) { h.update(0.01); expect(h.at[1].y, what).toBeGreaterThan(0.799); } } });
  it('are given to those who sit there, and taken from those who get up', () => {
    const a = { hands: null as Hands | null }, b = { hands: null as Hands | null }, g = new Gestures(() => rests(), (p) => (p as unknown) === a);
    g.update(0.1, [a, b] as never[]); expect(a.hands).not.toBeNull(); expect(b.hands).toBeNull(); g.of(b as never).do('rake', from, to); g.update(0.1, [a, b] as never[]); expect(b.hands).not.toBeNull(); g.update(0.1, [b] as never[]); expect(a.hands).toBeNull();
  });
});

describe.each(CAST.map((make) => [make().name, make] as const))('the %s at the tables', (_name, make) => {
  const sit = (x: number, z: number, yaw: number, y: number, hands: Hands | null, hold: Hold | null = null): { palm(side: 'L' | 'R'): Vector3; go(h: Hands | null): void } => {
    const spec = make(), rig = new Rig(spec.bones), group = new Group(), still = new Proxy({}, { get: () => () => 0 }) as Face, holder = new Holder(spec, rig, group, null as never);
    (holder as unknown as { carry(): void }).carry = () => {};
    group.add(rig.root); group.position.set(x, 0, z); group.rotation.y = yaw;
    const a = new Animator(rig, spec, still, null, 0, holder), seat = { y, front: 0.19, width: 0.24, arm: 0 };
    const go = (h: Hands | null): void => { for (let i = 0; i < 240; i++) a.update(1 / 60, { speed: 0, turn: 0, gazeYaw: 0, gazePitch: 0, seated: true, seat, talking: 0, hands: h, hold } as never); group.updateMatrixWorld(true); };
    go(hands);
    return { palm: (s) => rig.bone(`hand${s}`).localToWorld(rig.rest(`handGrip${s}`).clone().sub(rig.rest(`hand${s}`))), go };
  };
  it('lays both hands on the edge of the card table, on the wood and not in it', () => {
    const c = chairAt(2), at = ([-0.285, 0.285]).map((s) => { const p = inRoom(onTable(ANGLES[2], 0.955, s)); return new Vector3(p.x, JACK.top, p.z); }) as [Vector3, Vector3];
    const s = sit(c.x, c.z, c.yaw, 0.45, { at, grip: [0.2, 0.2], point: 0 });
    for (const [i, side] of [[0, 'L'], [1, 'R']] as const) { const p = s.palm(side); expect(Math.hypot(p.x - at[i].x, p.z - at[i].z), side).toBeLessThan(0.1); expect(p.y).toBeGreaterThan(JACK.top); expect(p.y).toBeLessThan(JACK.top + 0.12); }
    const idle = sit(c.x, c.z, c.yaw, 0.45, null); s.go(null); for (const side of ['L', 'R'] as const) expect(s.palm(side).distanceTo(idle.palm(side)), side).toBeLessThan(0.02);
  });
  it('leans over the cloth to bet, and keeps the other hand for its glass', () => {
    const x = STOOLS[1].x, z = STOOLS[1].z, edge = (s: number): Vector3 => new Vector3(x + s * 0.2, WHEEL.top, WHEEL.z - 0.53), far = new Vector3(x - 0.05, WHEEL.top, WHEEL.z);
    const near = sit(x, z, 0, 0.56, { at: [edge(1), edge(-1)], grip: [0.2, 0.2], point: 0 }).palm('R'), out = sit(x, z, 0, 0.56, { at: [edge(1), far], grip: [0.2, 0.8], point: 0 }).palm('R');
    expect(out.z).toBeGreaterThan(near.z + 0.08); expect(out.y).toBeGreaterThan(WHEEL.top - 0.01);
    const glass: Hold = { what: 'glass', which: 0, left: 1, sip: null, toast: null }, held = sit(x, z, 0, 0.56, { at: [edge(1), edge(-1)], grip: [0.2, 0.2], point: 0 }, glass); expect(held.palm('L').distanceTo(sit(x, z, 0, 0.56, null, glass).palm('L'))).toBeLessThan(0.06); expect(held.palm('R').distanceTo(near)).toBeLessThan(0.05);
  });
});

const longArm: Thrower = { shoulder: new Vector3(0.17, -0.3, 0), waist: 0.35, half: 0.045, long: 0.8, palm: 0.05, aside: 0, front: () => 0.12 };
const thrower = (make: (typeof CAST)[number]) => {
  const spec = make(), rig = new Rig(spec.bones), group = new Group(), holder = new Holder(spec, rig, group, null as never); (holder as unknown as { carry(): void }).carry = () => {}; group.add(rig.root);
  const a = new Animator(rig, spec, new Proxy({}, { get: () => () => 0 }) as Face, null, 0, holder), eye = new Vector3(0, rig.rest('head').y + EYES, 0), body = throwerOf(spec, rig, holder.reach, EYES);
  const go = (h: ThrowingHands, s: number, drawing = false, ready = true, pull: Vector3 | null = null, each = (): void => {}): void => { for (let t = 0; t < s - 1e-6; t += 0.01) { h.update(0.01, eye, 0, 0.15, drawing, ready, pull); a.update(0.01, { speed: 0, turn: 0, seated: false, seat: null, gazeYaw: 0, gazePitch: 0, talking: 0, hands: h } as never); group.updateMatrixWorld(true); each(); } };
  const bone = (name: string): Vector3 => rig.bone(name).getWorldPosition(new Vector3()), fingers = (h: ThrowingHands, i: 0 | 1): Vector3 => h.ways[i].fingers.clone().normalize();
  const astray = (h: ThrowingHands, i: 0 | 1): number => bone(i ? 'handR' : 'handL').addScaledVector(fingers(h, i), body.palm).distanceTo(h.at[i]);
  const bend = (h: ThrowingHands, i: 0 | 1): number => fingers(h, i).angleTo(bone(i ? 'handR' : 'handL').sub(bone(i ? 'foreR' : 'foreL')));
  const elbow = (): number => bone('foreR').sub(bone('armR')).angleTo(bone('handR').sub(bone('foreR')));
  return { spec, rig, eye, body, go, bone, astray, bend, elbow };
};

describe('the throwing arm', () => {
  const eye = new Vector3(3.5, 1.5, -7), go = (h: ThrowingHands, s: number, drawing = false, ready = true, pull: Vector3 | null = null): void => { for (let t = 0; t < s - 1e-6; t += 0.01) h.update(0.01, eye, 0, 0.1, drawing, ready, pull); };
  it('holds the dart before the right eye, draws it back, throws it out and opens', () => {
    const h = new ThrowingHands(longArm, true); go(h, 1.5); const aim = h.at[1].clone(); expect(aim.x).toBeLessThan(eye.x - 0.05); expect(aim.x, 'clear of the slate').toBeGreaterThan(eye.x - 0.07); expect(aim.z).toBeGreaterThan(eye.z + 0.3); expect(h.grip[1]).toBeGreaterThan(0.5);
    go(h, 1, true); expect(h.at[1].z).toBeLessThan(aim.z - 0.05); h.throw(); expect(h.throwing).toBe(true); go(h, LETS_FLY); expect(h.at[1].z).toBeGreaterThan(aim.z + 0.05); expect(h.grip[1]).toBeLessThan(0.2); go(h, 0.2); expect(h.at[1].y).toBeLessThan(eye.y - 0.05); go(h, 1.5); expect(h.throwing).toBe(false); expect(h.at[1].distanceTo(aim)).toBeLessThan(0.02);
  });
  it('comes down when it is not their turn, goes to the dart it pulls out, and turns with them', () => {
    const h = new ThrowingHands(longArm, true); go(h, 1.5); const up = h.at[1].y; go(h, 1.5, false, false); expect(h.at[1].y).toBeLessThan(up - 0.25); const dart = new Vector3(3.5, 1.8, -6.6); go(h, 1, false, false, dart); expect(h.at[1].distanceTo(dart)).toBeLessThan(0.01);
    const o = new ThrowingHands(longArm, true); for (let t = 0; t < 1.5; t += 0.01) o.update(0.01, eye, Math.PI, 0.1, false, true, null); expect(o.at[1].x).toBeGreaterThan(eye.x + 0.05); expect(o.at[1].z).toBeLessThan(eye.z - 0.3);
  });
  it('is really where the hand is, for every guest, with no table to lean on', () => {
    for (const make of CAST) {
      const spec = make(), rig = new Rig(spec.bones), group = new Group(), holder = new Holder(spec, rig, group, null as never); (holder as unknown as { carry(): void }).carry = () => {}; group.add(rig.root); const a = new Animator(rig, spec, new Proxy({}, { get: () => () => 0 }) as Face, null, 0, holder), h = new ThrowingHands(throwerOf(spec, rig, holder.reach, EYES)), low = new Vector3(0, rig.rest('head').y, 0);
      const palm = (ready: boolean): Vector3 => { for (let t = 0; t < 1.5; t += 0.03) { h.update(0.03, low, 0, 0.1, false, ready, null); a.update(0.03, { speed: 0, turn: 0, seated: false, seat: null, gazeYaw: 0, gazePitch: 0, talking: 0, hands: h } as never); group.updateMatrixWorld(true); } return rig.bone('handR').getWorldPosition(new Vector3()); };
      const up = palm(true), down = palm(false); expect(up.y, spec.name).toBeGreaterThan(down.y + 0.08); expect(up.z, spec.name).toBeGreaterThan(0.12);
    }
  });
  it('never asks a guest, however short, for a hand further off than their arm is long, so the dart is always in the hand', () => {
    for (const make of CAST) for (const own of [false, true]) {
      const g = thrower(make), h = new ThrowingHands(g.body, own), check = (): void => { for (const i of [0, 1] as const) expect(g.astray(h, i), `${g.spec.name} ${own} ${i}`).toBeLessThan(0.006); };
      g.go(h, 0.5); g.go(h, 0.5, false, true, null, check); g.go(h, 0.5, true, true, null, check); h.throw(); g.go(h, 0.8, false, true, null, check); g.go(h, 1, false, false, null, check); g.go(h, 1, false, false, new Vector3(0, 1.73, g.eye.z + 0.5), check);
    }
  });
  it('is bent at the elbow to aim and nearly straight when the dart leaves, with no wrist folded back, for every guest', () => {
    for (const make of CAST) {
      const g = thrower(make), h = new ThrowingHands(g.body), easy = (): void => { for (const i of [0, 1] as const) expect(g.bend(h, i), g.spec.name).toBeLessThan(0.8); };
      g.go(h, 1); easy(); expect(g.elbow(), g.spec.name).toBeGreaterThan(1.2); expect(g.elbow(), g.spec.name).toBeLessThan(1.8);
      h.throw(); expect(h.holding).toBe(true); g.go(h, LETS_FLY + 0.005); expect(h.holding).toBe(false); expect(g.elbow(), g.spec.name).toBeLessThan(0.7); g.go(h, 1.5, false, false); easy(); expect(g.elbow(), g.spec.name).toBeGreaterThan(0.8);
    }
  });
  it('is in sight for whoever throws, low before the board and never over the bull, whether they look up at it or straight', () => {
    for (const make of CAST) {
      const g = thrower(make), h = new ThrowingHands(g.body, true), sight = (1.73 - g.eye.y) / 2.49, brow = 0.15, below = (): number => (h.at[1].y - g.eye.y) / (h.at[1].z - g.eye.z - brow) - sight;
      for (let t = 0; t < 1.5; t += 0.01) h.update(0.01, g.eye, 0, brow, true, true, null, sight);
      expect(below(), g.spec.name).toBeLessThan(-0.15); expect(below(), g.spec.name).toBeGreaterThan(-0.48); expect(h.at[1].z - g.eye.z - brow, g.spec.name).toBeGreaterThan(0.14); expect(h.at[1].x, g.spec.name).toBeLessThan(-0.05);
      expect(h.bow).toBeLessThan(0.41); for (let t = 0; t < 1.5; t += 0.01) h.update(0.01, g.eye, 0, brow, false, false, null, sight); expect(h.bow, g.spec.name).toBeLessThan(0.01);
    }
  });
  it('keeps every hand out of the face it aims beside and off the front of its own coat', () => {
    for (const make of CAST) {
      const g = thrower(make), h = new ThrowingHands(g.body), face = g.spec.body.filter((p) => ['neck', 'head'].includes(p.bone) && !p.paint && !p.carve); let near = 1;
      const look = (): void => { const p = g.rig.bone('head').worldToLocal(h.at[1].clone()).add(g.rig.rest('head')); near = Math.min(near, ...face.map((f) => f.dist(p.x, p.y, p.z))); };
      g.go(h, 1); look(); h.throw(); g.go(h, 0.75, false, true, null, look); expect(near, g.spec.name).toBeGreaterThan(g.body.palm * 0.9);
      g.go(h, 1.5, false, false); for (const i of [0, 1] as const) expect(h.at[i].z, g.spec.name).toBeGreaterThan(g.body.front(h.at[i].y - g.eye.y) + 0.06);
    }
  });
});

describe('a thrown dart', () => {
  it('stays in the hand while the arm goes out, and leaves from where the hand has got to', () => {
    const look = new MeshBasicMaterial(), v = new DartsView({ felt: () => look, brass: look } as unknown as Materials), dart = v.group.children[0], start = new Vector3(3.7, 1.2, -6.9), out = new Vector3(3.7, 1.25, -6.6); let stuck = 0; v.onStuck = () => { stuck++; };
    v.fly(0, start, { x: 0, y: 0 }, LETS_FLY); expect(v.busy).toBe(true); v.update(LETS_FLY / 2); expect(dart.visible).toBe(true); expect(dart.position.distanceTo(start)).toBeLessThan(0.02);
    v.carry(out); v.update(LETS_FLY / 4); expect(dart.position.distanceTo(out)).toBeLessThan(0.02); v.update(LETS_FLY / 4 + 0.05); expect(dart.position.z).toBeGreaterThan(out.z + 0.1);
    const flying = dart.position.clone(); v.carry(start); v.update(0); expect(dart.position.distanceTo(flying)).toBeLessThan(1e-6); expect(stuck).toBe(0); v.update(0.3); expect(stuck).toBe(1); expect(v.busy).toBe(false);
  });
});
