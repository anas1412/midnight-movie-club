import { Group, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { Animator } from '../src/characters/animator';
import { CAST } from '../src/characters/cast';
import type { Face } from '../src/characters/face';
import { LETS_GO, LONG, TableHands, type Hands } from '../src/characters/hands';
import { Holder, type Hold } from '../src/characters/holding';
import { Rig } from '../src/characters/rig';
import { Gestures } from '../src/play/gestures';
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
