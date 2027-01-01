import { Group, Mesh, MeshBasicMaterial, Quaternion, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { Animator } from '../src/characters/animator';
import { CAST } from '../src/characters/cast';
import type { Face } from '../src/characters/face';
import { radiusOf } from '../src/characters/gesture';
import { heldAt, type Grasp } from '../src/characters/grasp';
import { Holder } from '../src/characters/holding';
import { Rig } from '../src/characters/rig';
import { stockSpec } from '../src/characters/stock';
import { DRINKS, Glass, GRIP, HANDLE, RIM } from '../src/play/drinks';
import { MENUS } from '../src/play/pastimes';
import { atTap, COME, courseOf, glassX, pours, type Order } from '../src/play/service';
import type { Player } from '../src/player/controller';
import type { Materials } from '../src/render/materials/library';
import { COUNTERS, UP } from '../src/world/layout';
import { BAR_STOOLS } from '../src/world/parlour';
import { BAR, BEHIND, MINI_BAR } from '../src/world/props/bar';
import { BeerTap, beforeTap, leverAt, opened, PINT, poured, SPOUT, tapAt, TAPS, TRAY } from '../src/world/props/tap';
import { Barman, BARMAN } from '../src/world/staff';

const BEER = DRINKS.findIndex((d) => d.draught), { below, above } = COUNTERS, UPWARD = new Vector3(0, 1, 0);
const plain = new MeshBasicMaterial(), mats = new Proxy({}, { get: (_, k) => (['brass', 'iron', 'stone', 'paper'].includes(String(k)) ? plain : () => plain) }) as unknown as Materials;
const order = (t: number): Order => ({ what: 'order', which: BEER, t, reach: 0, at: new Vector3(), has: false });

it('is on the menu of the bars, and nowhere else', () => {
  expect(MENUS.order.some((d) => d.what === 'drink' && d.which === BEER)).toBe(true); expect([...MENUS.coffee, ...MENUS.cart].some((d) => d.what === 'drink' && d.which === BEER)).toBe(false);
});

describe('the beer taps', () => {
  it('stand one on each counter, with the spout on the side of whoever pours', () => {
    const at = new Vector3();
    for (const [x, z] of [[-TRAY.w / 2, TRAY.z0], [TRAY.w / 2, TRAY.z1], [0, -0.042]] as const) {
      tapAt(TAPS.below, [x, 0, z], at); expect(at.y).toBe(BAR.h); expect(at.z).toBeGreaterThan(below.z); expect(at.z).toBeLessThan(below.z + BAR.d); expect(Math.abs(at.x - below.x)).toBeLessThan(BAR.w / 2);
      tapAt(TAPS.above, [x, 0, z], at); expect(at.y).toBe(UP + MINI_BAR.h); expect(at.x).toBeGreaterThan(above.x); expect(at.x).toBeLessThan(above.x + MINI_BAR.d); expect(Math.abs(at.z - above.z)).toBeLessThan(MINI_BAR.w / 2);
    }
    expect(tapAt(TAPS.below, SPOUT, at).z).toBeLessThan(TAPS.below.z); expect(tapAt(TAPS.above, SPOUT, at).x).toBeGreaterThan(TAPS.above.x);
  });
  it('leave room for the glass of a guest on a stool or at the counter', () => {
    for (const x of [BAR_STOOLS[0].x, below.x - 0.28, below.x + 0.28, BAR_STOOLS[1].x]) expect(Math.abs(glassX(x) - TAPS.below.x)).toBeGreaterThan(TRAY.w / 2 + 0.06);
  });
  it('let the biggest mug stand under the spout', () => expect(TRAY.top + RIM.mug * 1.5).toBeLessThan(SPOUT[1] + 0.003));
  it('run only while the lever is down, and fill the mug from empty to full', () => {
    expect([opened(0), opened(PINT.pull), opened(PINT.stop - 0.1), opened(PINT.take)]).toEqual([0, 1, 1, 0]); expect(leverAt(1)[1]).toBeLessThan(leverAt(0)[1] - 0.05);
    expect([poured(PINT.run), poured(PINT.stop)]).toEqual([0, 1]); for (let t = PINT.run; t < PINT.stop; t += 0.1) expect(poured(t + 0.1)).toBeGreaterThan(poured(t));
    const tap = new BeerTap(mats, TAPS.above, 0), stream = tap.group.children.at(-1)!, runs = (t: number | null): boolean => { tap.show(t); return stream.visible; };
    expect([null, 0, PINT.run - 0.01, PINT.run + 0.01, PINT.stop - 0.01, PINT.stop + 0.01].map(runs)).toEqual([false, false, false, true, true, false]);
  });
});

describe('a mug of beer', () => {
  it('has a head of foam on the beer that sinks with it and is gone with the last sip', () => {
    const glass = new Glass(mats, DRINKS[BEER]), foam = (glass as unknown as { foam: Mesh }).foam, top = (): number => { foam.geometry.computeBoundingBox(); return foam.geometry.boundingBox!.max.y; };
    const full = top(); expect(full).toBeLessThan(RIM.mug + 0.003); expect(full).toBeGreaterThan(RIM.mug - 0.01); glass.fill(0.5); expect(top()).toBeLessThan(full - 0.03); expect(foam.visible).toBe(true); glass.fill(0); expect(foam.visible).toBe(false);
  });
  it('has bubbles that rise and never leave the beer', () => {
    const glass = new Glass(mats, DRINKS[BEER]), at = (glass as unknown as { bubbles: { mesh: Mesh } }).bubbles.mesh.geometry.getAttribute('position'), first = at.getY(0);
    glass.tick(0.2); expect(at.getY(0)).not.toBe(first);
    for (const left of [1, 0.5, 0.3]) { glass.fill(left); for (let t = 0; t < 4; t += 0.3) { glass.tick(t); for (let i = 0; i < at.count; i++) { expect(at.getY(i)).toBeGreaterThan(0.018); expect(at.getY(i)).toBeLessThan(0.022 + 0.084 * left); } } }
  });
});

describe.each([...CAST.map((make) => make()), stockSpec('barman')].map((spec) => [spec.name, spec] as const))('the %s at the tap', (name, spec) => {
  it('holds the mug by its handle under the spout, and has the other hand on the lever while it runs', () => {
    const otter = name === 'Otter', tap = otter ? TAPS.below : TAPS.above, rig = new Rig(spec.bones), group = new Group(), holder = new Holder(spec, rig, group, null as never), inside = holder as unknown as { carry(): void; stem: Record<string, Grasp>; lever: Grasp };
    inside.carry = () => {}; group.add(rig.root);
    const at = otter ? { x: tap.x, z: BARMAN.draws, yaw: 0 } : beforeTap(tap, radiusOf(rig));
    group.position.set(at.x, otter ? BEHIND.floor : UP, at.z); group.rotation.y = at.yaw; if (otter) holder.bench = BAR.h - BEHIND.floor - rig.rest('chest').y;
    group.updateMatrixWorld(true);
    const a = new Animator(rig, spec, new Proxy({}, { get: () => () => 0 }) as Face, null, 0, holder), hand = (side: number, how: Grasp): Vector3 => { const v = new Vector3(); heldAt(how, side, v, new Quaternion()); return rig.bone(side > 0 ? 'handL' : 'handR').localToWorld(v); };
    for (let t = 0; t < PINT.stop; t += 1 / 60) {
      a.update(1 / 60, { speed: 0, turn: 0, gazeYaw: 0, gazePitch: 0, seated: false, seat: null, talking: 0, hold: { what: 'mix', which: BEER, t } } as never); group.updateMatrixWorld(true);
      if (t < PINT.run) continue;
      const k = holder.grown, mug = hand(1, inside.stem.mug).add(new Vector3(-HANDLE.mug * k, 0, 0).applyAxisAngle(UPWARD, at.yaw));
      expect(mug.distanceTo(tapAt(tap, [SPOUT[0], TRAY.top + GRIP.mug * k, SPOUT[2]], new Vector3())), t.toFixed(2)).toBeLessThan(0.02);
      expect(hand(-1, inside.lever).distanceTo(tapAt(tap, leverAt(opened(t)), new Vector3())), t.toFixed(2)).toBeLessThan(0.03);
    }
  });
});

describe('a beer from the otter', () => {
  it('is drawn at the tap and then brought to the guest, wherever they are', () => {
    for (const x of [BAR_STOOLS[0].x, below.x, BAR_STOOLS[1].x]) for (const from of [-0.85, 0.85]) {
      const b = new Barman(), o = order(0.01), players = [{ x, z: below.z + 0.8, floor: 0, present: true, hold: o } as unknown as Player], { set } = courseOf(BEER);
      b.x = below.x + from;
      for (; o.t < set + 0.3; o.t += 1 / 60) { b.plan(1 / 60, 3, players); if (o.t > COME + PINT.there && atTap(o)) expect(Math.abs(b.x - TAPS.below.x), o.t.toFixed(2)).toBeLessThan(0.03); }
      expect(Math.abs(b.x + BARMAN.hand - glassX(x)), `${x}`).toBeLessThan(0.12); expect(Math.abs(b.yaw)).toBeLessThan(0.3);
    }
  });
  it('is in the otter\'s hand all the way from the tap', () => { for (let t = COME; t < courseOf(BEER).set; t += 0.05) expect(pours(order(t), below.x, null)).toMatchObject({ what: 'mix', which: BEER }); });
});
