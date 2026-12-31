import { Group, Object3D, Quaternion, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { Animator } from '../src/characters/animator';
import { CAST } from '../src/characters/cast';
import type { Face } from '../src/characters/face';
import { radiusOf } from '../src/characters/gesture';
import { heldAt, type Grasp } from '../src/characters/grasp';
import { Holder, MIXED, SHAKE, type Hold } from '../src/characters/holding';
import { Rig } from '../src/characters/rig';
import type { CharacterSpec } from '../src/characters/spec';
import { stockSpec } from '../src/characters/stock';
import { DRINKS, GRIP } from '../src/play/drinks';
import { COME, courseOf, GLIDE, glassAt, glassX, onCounter, PLACES, SET, pours, servedNow, takes, type Order } from '../src/play/service';
import type { Player } from '../src/player/controller';
import { BAR_STOOLS } from '../src/world/parlour';
import { ARCH, COUNTERS, GAMES, GROUND_FLOOR, UP } from '../src/world/layout';
import { BAR, BEHIND } from '../src/world/props/bar';
import { CAGE, DESK } from '../src/world/props/cashier';
import { atWindow, Barman, BARMAN, barInSight, BOOK_IN, BOOK_OUT, deskInSight, Staff, Teller, TELLER } from '../src/world/staff';
import { BEFORE_DESK } from '../src/play/desk';

const COLD = DRINKS.flatMap((d, i) => (d.hot ? [] : [i])), { below } = COUNTERS;
const order = (which: number, t = 0): Order => ({ what: 'order', which, t, reach: 0, at: new Vector3(), has: false });
const guest = (x: number, hold: Hold | null = null, more = {}): Player => ({ x, z: below.z + 0.8, floor: 0, present: true, hold, ...more }) as unknown as Player;

describe('the house staff', () => {
  it('are an otter and a tortoise, and nobody can play them', () => {
    const [bar, desk] = [stockSpec('barman').name, stockSpec('teller').name];
    expect([bar, desk]).toEqual(['Otter', 'Tortoise']); const cast = CAST.map((make) => make().name); expect(cast).not.toContain(bar); expect(cast).not.toContain(desk);
  });
  it('are drawn only for those who can see them', () => {
    expect(barInSight({ x: 0, y: 1.6, z: 0 })).toBe(true); expect(barInSight({ x: 0, y: 1.6, z: 6 })).toBe(false); expect(barInSight({ x: 0, y: UP + 1.6, z: -2 })).toBe(false); expect(barInSight({ x: 0, y: 1.6, z: -8 })).toBe(false);
    expect(deskInSight({ x: 0, y: 1.6, z: GAMES.z1 - 2 })).toBe(true); expect(deskInSight({ x: 0, y: 1.6, z: 2 })).toBe(false);
  });
});

describe('their first time in the picture', () => {
  const hired = () => {
    const staff = new Staff({ brass: null } as never, {} as never, () => {}), body = new Object3D(), group = new Group().add(body), barman = { group, handSize: 1, place: () => {}, update: () => {}, setDistance: () => {} };
    staff.group.add(group); group.visible = false; Object.assign(staff, { barman }); (staff as unknown as { fresh: Set<unknown> }).fresh.add(barman);
    return { group, body, staff, go: (eye: { x: number; y: number; z: number }, calm: boolean) => staff.update(1 / 60, 0, eye, [], calm) };
  };
  const street = { x: 0, y: 1.6, z: GROUND_FLOOR.z1 + 3 }, hall = { x: 0, y: 1.6, z: 0 };
  it('is never while the guest is being walked in or out, even in full view', () => { const h = hired(); for (let i = 0; i < 5; i++) { h.go(hall, false); expect(h.group.visible).toBe(false); } h.go(hall, true); expect(h.group.visible).toBe(true); h.go(hall, false); expect(h.group.visible).toBe(true); });
  it('is one frame from the street, too small to see, and then they are as usual', () => {
    const h = hired(); h.go(street, true); expect([h.group.visible, h.body.frustumCulled]).toEqual([true, false]); expect(h.staff.group.scale.x).toBeLessThan(0.01);
    h.go(street, true); expect([h.group.visible, h.body.frustumCulled, h.staff.group.scale.x]).toEqual([false, true, 1]); h.go(hall, false); expect(h.group.visible).toBe(true);
  });
});

describe('a drink over the bar', () => {
  it.each(COLD)('is in one place at a time, from the otter\'s hand over the counter to the guest\'s: drink %i', (which) => {
    const o = order(which), { set, laid, grab, done } = courseOf(which), seen: string[] = [];
    let was: Hold | null = null;
    for (o.t = 0; o.t < done; o.t += 0.02) {
      takes(o, ARCH.x);
      const by = pours(o, ARCH.x, was), at = [by?.what === 'mix' || (by?.what === 'order' && by.has) ? 'otter' : '', onCounter(o) ? 'counter' : '', o.has ? 'guest' : ''].filter(Boolean);
      expect(at.length, o.t.toFixed(2)).toBe(o.t < COME ? 0 : 1);
      if (at[0] && seen.at(-1) !== at[0]) seen.push(at[0]);
      was = by;
    }
    expect(seen).toEqual(['otter', 'counter', 'guest']); expect(COME < set && set < laid && laid < grab && grab < done).toBe(true); expect(done).toBeLessThan(8);
  });
  it('stands on the wood all the way, clear of both edges, and slides to the guest', () => {
    const at = new Vector3(), { laid, grab } = courseOf(0); let z = -Infinity;
    for (let t = laid; t < grab; t += 0.02) { glassAt(0, t, ARCH.x, at); expect(at.y).toBe(BAR.h); expect(at.z).toBeGreaterThanOrEqual(z); z = at.z; expect(at.z - 0.045).toBeGreaterThan(below.z); expect(at.z + 0.045).toBeLessThan(below.z + BAR.d); }
    expect(z - glassAt(0, 0, ARCH.x, at).z).toBeGreaterThan(0.1);
  });
  it('keeps to its moments: shaken only where it should be, laid, slid, taken and let go of', () => {
    const shaken = COLD.find((i) => DRINKS[i].shaken)!, still = COLD.find((i) => !DRINKS[i].shaken)!, [a, b] = [courseOf(shaken), courseOf(still)];
    expect(b.set).toBeCloseTo(COME + MIXED); expect(a.set - b.set).toBeCloseTo(SHAKE); expect(b.laid - b.set).toBeCloseTo(SET + 0.12); expect(b.grab - b.laid).toBeCloseTo(0.75); expect(b.done - b.laid).toBeCloseTo(1.25);
    const z = (t: number): number => glassAt(still, t, ARCH.x, new Vector3()).z - below.z;
    expect(z(b.laid)).toBeCloseTo(PLACES.laid); expect(z(b.laid + GLIDE / 2)).toBeCloseTo(PLACES.laid + (PLACES.given - PLACES.laid) * 0.875); expect(z(b.laid + GLIDE)).toBeCloseTo(PLACES.given);
    expect(glassX(below.x)).toBeCloseTo(below.x - PLACES.aside); expect(glassX(below.x - 3)).toBeCloseTo(below.x - 0.9); expect(glassX(below.x + 3)).toBeCloseTo(below.x + 0.9);
    const at = (t: number): Order => order(still, t); expect([b.laid - 0.001, b.laid, b.grab - 0.001, b.grab].map((t) => onCounter(at(t)))).toEqual([false, true, true, false]);
    const reach = (t: number): number => { const o = at(t); takes(o, ARCH.x); return o.reach; };
    expect(reach(b.laid + 0.1)).toBe(0); expect(reach((b.laid + 0.1 + b.grab - 0.08) / 2)).toBeCloseTo(0.5); expect(reach(b.grab)).toBe(1); expect(reach((b.grab + b.done) / 2)).toBeCloseTo(0.5); expect(reach(b.done)).toBe(0);
  });
  it('is poured, set down and let go of by the otter at those moments, one drink after another', () => {
    const c = courseOf(0), by = (t: number, which = 0, was: Hold | null = null): Hold | null => pours(order(which, t), ARCH.x, was);
    expect(by(COME - 0.001)).toBeNull(); expect(by(COME)).toMatchObject({ what: 'mix', which: 0, t: 0 }); expect((by(COME + 0.7) as { t: number }).t).toBeCloseTo(0.7);
    const set = by(c.set) as Order; expect(set).toMatchObject({ what: 'order', reach: 0, has: true }); expect((by(c.set + SET / 2) as Order).reach).toBeCloseTo(0.5); expect((by(c.laid - 0.01) as Order).reach).toBe(1);
    expect(by(c.laid)).toMatchObject({ has: false, reach: 1 }); expect((by(c.laid + 0.225) as Order).reach).toBeCloseTo(0.5); expect((by(c.laid + 0.46) as Order).reach).toBe(0); expect(by(c.laid + 0.51)).toBeNull();
    expect(by(courseOf(1).set, 1, set)).toBe(set); expect(set.which).toBe(1); expect(set.at.z - below.z).toBeCloseTo(PLACES.laid);
  });
  it('is made for one guest at a time: the one being served first, then in turn', () => {
    expect(servedNow([])).toBeNull(); expect(servedNow([{ i: 3, t: 0 }, { i: 1, t: 0 }])).toBe(1); expect(servedNow([{ i: 1, t: 0 }, { i: 3, t: 0.4 }])).toBe(3); expect(servedNow([{ i: 4, t: 2 }, { i: 2, t: 2 }])).toBe(2);
  });
});

function body(spec: CharacterSpec, x: number, z: number, yaw: number, y: number, seat: number | null) {
  const rig = new Rig(spec.bones), group = new Group(), holder = new Holder(spec, rig, group, null as never);
  (holder as unknown as { carry(): void }).carry = () => {};
  group.add(rig.root); group.position.set(x, y, z); group.rotation.y = yaw;
  const a = new Animator(rig, spec, new Proxy({}, { get: () => () => 0 }) as Face, null, 0, holder);
  const go = (hold: Hold | null): void => { a.update(1 / 60, { speed: 0, turn: 0, gazeYaw: 0, gazePitch: 0, seated: seat !== null, seat: seat === null ? null : { y: seat, front: 0.17, width: 0.24, arm: 0 }, talking: 0, hold } as never); group.updateMatrixWorld(true); };
  const held = (kind: 'tumbler' | 'coupe'): Vector3 => { const at = new Vector3(); heldAt((holder as unknown as { stem: Record<string, Grasp> }).stem[kind], 1, at, new Quaternion()); return rig.bone('handL').localToWorld(at); };
  return { rig, holder, go, held };
}
const off = (which: number, held: Vector3, o: Order, size: number): number => held.distanceTo(o.at.clone().setY(o.at.y + GRIP[DRINKS[which].glass] * size));

describe.each(CAST.map((make) => [make().name, make] as const))('the %s at the bar', (_name, make) => {
  it.each(['standing', 'on a stool'] as const)('has a hand round the glass when it is taken off the counter, %s', (how) => {
    const spec = make(), r = radiusOf(new Rig(spec.bones)), sits = how !== 'standing', x = sits ? BAR_STOOLS[1].x : ARCH.x, which = 1, o = order(which), { grab } = courseOf(which);
    const b = body(spec, x, sits ? BAR_STOOLS[1].z : below.z + BAR.d + 0.06 + r, Math.PI, 0, sits ? 0.72 : null);
    for (o.t = 0; o.t < grab; o.t += 1 / 60) { takes(o, x); b.go(o); }
    expect(off(which, b.held('coupe'), o, b.holder.grown)).toBeLessThan(0.06);
  });
});

describe('the otter', () => {
  it('has the glass in hand when it sets it down, with the hand over the counter', () => {
    const b = body(stockSpec('barman'), 0, BARMAN.serves, 0, BEHIND.floor, null), which = 0, o = order(which), { laid } = courseOf(which);
    b.holder.bench = BAR.h - BEHIND.floor - b.rig.rest('chest').y;
    let was: Hold | null = null;
    for (o.t = COME; o.t < laid; o.t += 1 / 60) { was = pours(o, ARCH.x, was); if (was?.what === 'order') was.at.x += BARMAN.hand - was.at.x; b.go(was); if (was?.what === 'order' && was.reach > 0.3) expect(b.held('tumbler').y, o.t.toFixed(2)).toBeGreaterThan(BAR.h); }
    expect(was?.what).toBe('order'); expect(off(which, b.held('tumbler'), was as Order, b.holder.grown)).toBeLessThan(0.05);
  });
  it('comes to whoever ordered, in time to pour, and never leaves its place behind the counter', () => {
    for (const x of [BAR_STOOLS[0].x, ARCH.x, BAR_STOOLS[1].x]) {
      const b = new Barman(), o = order(1, 0.01), players = [guest(x, o), guest(-2)];
      b.x = 2 * below.x - x;
      for (; o.t < courseOf(1).done; o.t += 1 / 60) { expect(b.plan(1 / 60, 3, players)).toBe(players[0]); if (o.t > COME + 0.3) { expect(Math.abs(b.x - x), `${x} at ${o.t.toFixed(2)}`).toBeLessThan(0.25); expect(Math.abs(b.yaw)).toBeLessThan(0.5); } expect(b.z).toBeLessThan(below.z - 0.1); expect(b.z).toBeGreaterThan(below.z - BEHIND.aisle); expect(Math.abs(b.x - below.x)).toBeLessThan(BAR.w / 2 - 0.3); }
      players[0].hold = null; for (let t = 0; t < 3; t += 1 / 60) b.plan(1 / 60, 3, players); expect(b.hold?.what).toBe('polish');
    }
  });
  it('pays no mind to an order from upstairs or from somebody who left', () => { const b = new Barman(); expect(b.plan(0.1, 0, [guest(ARCH.x, order(0, 1), { floor: UP }), guest(ARCH.x, order(0, 1), { present: false })])).toBeNull(); });
});

describe('the tortoise', () => {
  const run = (d: Teller, s: number, wanted: boolean, each?: () => void): void => { for (let t = 0; t < s; t += 1 / 60) { d.update(1 / 60, wanted); each?.(); } };
  it('hands out the account book to whoever stands at the window, and takes it back when they go', () => {
    const d = new Teller(); expect(d.out).toBe(0); run(d, 4, true); expect(d.out).toBe(1); run(d, 6, true); expect(d.out).toBe(1); run(d, 3, false); expect(d.out).toBe(0);
    expect(atWindow({ ...BEFORE_DESK, floor: 0, present: true })).toBe(true); expect(atWindow({ ...BEFORE_DESK, floor: 0, present: false })).toBe(false); expect(atWindow({ x: BEFORE_DESK.x + 1.5, z: BEFORE_DESK.z, floor: 0, present: true })).toBe(false);
    expect(BOOK_OUT).toBeGreaterThan(DESK.grille); expect(BOOK_IN).toBeLessThan(DESK.grille);
  });
  it('keeps a hand on the book while it moves', () => {
    const d = new Teller(); run(d, 4, true, () => { if (d.out > 0.02 && d.out < 0.98) expect(Math.abs(d.hands.at[1].x - (TELLER.x - CAGE.stand.z + BOOK_IN + (BOOK_OUT - BOOK_IN) * d.out))).toBeLessThan(0.13); });
  });
  it('counts its coins one by one from heap to heap and back, on the counter, when nobody is there', () => {
    const d = new Teller(), at = new Vector3(), counts = new Set<number>(); run(d, 40, false, () => { counts.add(d.counted); for (let i = 0; i < 9; i++) expect(d.coin(i, at).y).toBeGreaterThanOrEqual(DESK.top); }); expect(counts.size).toBe(18);
  });
  it('stands inside the cage, clear of the wall and of its counter', () => {
    expect(TELLER.x).toBeGreaterThan(GROUND_FLOOR.x0 + 0.2); expect(TELLER.x).toBeLessThan(GROUND_FLOOR.x0 + CAGE.deep); expect(BEFORE_DESK.x).toBeGreaterThan(GROUND_FLOOR.x0 + DESK.d + 0.36);
  });
});
