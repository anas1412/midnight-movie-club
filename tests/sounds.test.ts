import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { Animator, type Motion } from '../src/characters/animator';
import { CAST } from '../src/characters/cast';
import { LASTS } from '../src/characters/emotes';
import { Rig } from '../src/characters/rig';
import { ARCH, HALL, STAIR_PATH, UP } from '../src/world/layout';
import { RUGS } from '../src/world/props/carpets';
import { beatOf, carried, CLOCK_AT, distant, ground, HEARTH_AT, strikes, whereabouts } from '../src/world/sounds';

const STREET = { x: 1, y: 0, z: 5 }, IN_HALL = { x: 0.3, y: 0, z: 1.4 }, IN_BAR = { x: -1, y: 0, z: -3 }, IN_CINEMA = { x: 0, y: UP, z: 0 };

describe('where a sound is heard', () => {
  it('knows each part of the house, and shares the stairs and the arch between two', () => {
    expect(whereabouts(STREET).street).toBe(1);
    expect(whereabouts(IN_HALL).hall).toBe(1);
    expect(whereabouts(IN_BAR).bar).toBe(1);
    expect(whereabouts({ x: -3.6, y: 0, z: 2 }).bar).toBe(1);
    expect(whereabouts(IN_CINEMA).cinema).toBe(1);
    expect(whereabouts(HEARTH_AT).bar).toBe(1);
    expect(whereabouts(CLOCK_AT).hall).toBe(1);
    for (const p of STAIR_PATH) expect(Object.values(whereabouts({ x: p.x, y: p.y ?? 0, z: p.z })).reduce((a, b) => a + b)).toBeCloseTo(1);
  });
  it('never jumps in loudness from one stride to the next, through the arch or up the stairs', () => {
    const ways = [
      Array.from({ length: 200 }, (_, i) => ({ x: ARCH.x, y: 0, z: HALL.z0 + 2 - i * 0.02 })),
      Array.from({ length: 171 }, (_, i) => ({ x: 4, y: (i / 170) * UP, z: 1 })),
    ];
    for (const way of ways) for (const from of ['bar', 'hall', 'cinema', 'street'] as const) {
      const heard = way.map((p) => carried(from, whereabouts(p), 0).much);
      for (let i = 1; i < heard.length; i++) expect(Math.abs(heard[i] - heard[i - 1])).toBeLessThan(0.05);
    }
  });
  it('hears the street better, and clearer, through an open door', () => {
    const hall = whereabouts(IN_HALL), shut = carried('street', hall, 0), open = carried('street', hall, 1);
    expect(open.much).toBeGreaterThan(shut.much * 4);
    expect(open.pitch).toBeGreaterThan(shut.pitch * 4);
    expect(carried('hall', hall, 1)).toEqual(carried('hall', hall, 0));
  });
  it('hears the fire loudest beside it, less from the hall, least from upstairs', () => {
    const at = (p: { x: number; y: number; z: number }): number => carried('bar', whereabouts(p), 0).much * distant(Math.hypot(p.x - HEARTH_AT.x, p.y - HEARTH_AT.y, p.z - HEARTH_AT.z));
    expect(at({ x: -3, y: 0, z: -2.9 })).toBeGreaterThan(at(IN_HALL) * 2);
    expect(at(IN_HALL)).toBeGreaterThan(at(IN_CINEMA) * 2);
  });
});

describe('what is underfoot', () => {
  it('is stone outside, carpet on the rugs and the stairs, and boards elsewhere', () => {
    expect(ground(STREET, RUGS)).toBe('stone');
    expect(ground({ x: 0.2, y: 0, z: 2 }, RUGS)).toBe('carpet');
    expect(ground({ x: -2, y: 0, z: 2 }, RUGS)).toBe('wood');
    expect(ground({ x: -0.9, y: 0, z: -2.38 }, RUGS)).toBe('carpet');
    expect(ground({ x: 4, y: 1, z: 1 }, RUGS)).toBe('carpet');
    expect(ground(IN_CINEMA, RUGS)).toBe('carpet');
    // Each floor has its own: under the cinema's rug, the hall's boards.
    expect(ground({ x: 2, y: UP, z: 0 }, RUGS)).toBe('carpet');
    expect(ground({ x: 2, y: 0, z: 0 }, RUGS)).toBe('wood');
  });
});

describe('the clock', () => {
  const at = (h: number, m: number, s: number): Date => new Date(2026, 11, 25, h, m, s);
  it('strikes the hour once as it comes, and never one it slept through', () => {
    expect(strikes(at(14, 59, 59), at(15, 0, 0))).toBe(3);
    expect(strikes(at(23, 59, 59), new Date(2026, 11, 26, 0, 0, 0))).toBe(12);
    expect(strikes(at(15, 0, 0), at(15, 0, 1))).toBe(0);
    expect(strikes(null, at(15, 0, 0))).toBe(0);
    expect(strikes(at(14, 20, 0), at(15, 10, 0))).toBe(0);
  });
  it('ticks as the pendulum reaches each end', () => {
    for (let t = 0, was = beatOf(0); t < 6; t += 1 / 120) {
      const beat = beatOf(t);
      if (beat !== was) expect(Math.abs(Math.sin(t * Math.PI))).toBeGreaterThan(0.999);
      was = beat;
    }
  });
});

describe('what is heard of a guest', () => {
  const make = (i = 0) => {
    const spec = CAST[i](), rig = new Rig(spec.bones), a = new Animator(rig, spec, { setBlink() {}, setGaze() {} });
    const m: Motion = { speed: 0, turn: 0, seated: false, seat: null, gazeYaw: 0, gazePitch: 0, talking: 0 }, v = new Vector3(), w = new Vector3();
    const at = (bone: string, to: Vector3): Vector3 => { rig.root.updateMatrixWorld(true); return rig.bone(bone).getWorldPosition(to); };
    return { spec, rig, a, m, at, v, w };
  };
  it('is a step each time a foot comes down in front, left and right by turns, and none standing', () => {
    for (const speed of [1.4, 3.6]) {
      const { a, m, at, v } = make(), steps: string[] = [];
      for (let i = 0; i < 120; i++) a.update(1 / 60, m);
      a.onStep = () => { steps.push(at('footL', v).z > at('footR', v).z ? 'L' : 'R'); };
      for (let i = 0; i < 60; i++) a.update(1 / 60, m);
      expect(steps).toEqual([]);
      for (let i = 0; i < 240; i++) a.update(1 / 60, { ...m, speed });
      expect(steps.length).toBeGreaterThan(6);
      // The first may fall while the walk is only starting.
      for (let i = 2; i < steps.length; i++) expect(steps[i]).not.toBe(steps[i - 1]);
    }
  });
  it('is one landing after a jump on the spot', () => {
    const { a, m } = make();
    let heard = 0;
    for (let i = 0; i < 60; i++) a.update(1 / 60, m);
    a.onStep = () => heard++;
    for (let i = 0; i < 90; i++) a.update(1 / 60, { ...m, jump: i / 60 < 1.2 ? i / 60 : null });
    expect(heard).toBe(1);
  });
  it('is a clap just as the hands meet', () => {
    for (let c = 0; c < CAST.length; c++) {
      const { a, m, at, v, w } = make(c), apart: number[] = [], claps: number[] = [];
      for (let i = 0; i < 60; i++) a.update(1 / 60, m);
      a.onClap = () => claps.push(apart.length);
      const DT = 1 / 120;
      for (let t = 0; t < LASTS.applaud; t += DT) { a.update(DT, { ...m, emote: { what: 'applaud', t } }); apart.push(at('handL', v).distanceTo(at('handR', w))); }
      expect(claps.length).toBeGreaterThan(6);
      for (const i of claps) {
        // The moment they are nearest, within a tenth of a second either way, is this one or the frame before.
        const from = Math.max(0, i - 12), near = apart.slice(from, i + 13), nearest = from + near.indexOf(Math.min(...near));
        expect(Math.abs(nearest - i)).toBeLessThanOrEqual(1);
      }
    }
  });
});
