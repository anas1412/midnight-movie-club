import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { Animator, type Motion } from '../src/characters/animator';
import { CAST } from '../src/characters/cast';
import { LASTS } from '../src/characters/emotes';
import { Rig } from '../src/characters/rig';
import { ARCH, HALL, STAIR_PATH, UP } from '../src/world/layout';
import { beatOf, callOf, carried, CLOCK_AT, distant, FILES, strikes, takesOf, whereabouts } from '../src/world/sounds';

const STREET = { x: 1, y: 0, z: 5 }, IN_HALL = { x: 0.3, y: 0, z: 1.4 }, IN_BAR = { x: -1, y: 0, z: -3 }, IN_CINEMA = { x: 0, y: UP, z: 0 };

describe('where a sound is heard', () => {
  it('knows each part of the house, and shares the stairs and the arch between two', () => {
    expect(whereabouts(STREET).street).toBe(1);
    expect(whereabouts(IN_HALL).hall).toBe(1);
    expect(whereabouts(IN_BAR).bar).toBe(1);
    expect(whereabouts({ x: -3.6, y: 0, z: 2 }).bar).toBe(1);
    expect(whereabouts(IN_CINEMA).cinema).toBe(1);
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
  it('hears nothing of the house from the street while the door is shut', () => {
    for (const from of ['hall', 'bar', 'cinema'] as const) expect(carried(from, whereabouts(STREET), 0).much).toBe(0);
  });
  it('hears the clock loudest beside it, less from the bar, least from upstairs', () => {
    const at = (p: { x: number; y: number; z: number }): number => carried('hall', whereabouts(p), 0).much * distant(Math.hypot(p.x - CLOCK_AT.x, p.y - CLOCK_AT.y, p.z - CLOCK_AT.z));
    expect(at({ x: 3.7, y: 0, z: -0.8 })).toBeGreaterThan(at(IN_BAR) * 2);
    expect(at(IN_BAR)).toBeGreaterThan(at(IN_CINEMA));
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
  it('has a call of its own for every guest', () => {
    const names = FILES.map(([name]) => name);
    for (const make of CAST) expect(names).toContain(callOf(make().name));
  });
  it('has real recordings of the roulette ball and the chips, several of each knock', () => { expect(FILES.map(([name]) => name)).toContain('rim'); for (const kind of ['fret', 'diamond', 'settle', 'chips']) expect(takesOf(kind), kind).toBeGreaterThan(3); expect(takesOf('clink')).toBe(0); });
  it('has real recordings of the chain and the food at the aquarium', () => { expect(takesOf('chain')).toBeGreaterThan(0); expect(takesOf('flakes')).toBeGreaterThan(1); });
  it('has real recordings of the slot machine, several of each', () => { for (const name of ['whirr', 'jackpot']) expect(FILES.map(([n]) => n)).toContain(name); for (const kind of ['pull', 'stop', 'coin', 'pay']) expect(takesOf(kind), kind).toBeGreaterThan(2); });
  it('is a laugh once as it begins and once as it is over, broken off or not, and none for one long begun', () => {
    const { a, m } = make(), heard: boolean[] = [], DT = 1 / 60;
    a.onLaugh = (on) => heard.push(on);
    const run = (what: 'laugh' | 'wave' | null, from: number, to: number): void => { for (let t = from; t < to; t += DT) a.update(DT, { ...m, emote: what && { what, t } }); };
    run(null, 0, 1); run('wave', 0, LASTS.wave); run(null, 0, 1);
    expect(heard).toEqual([]);
    run('laugh', 0, LASTS.laugh); run(null, 0, 1);
    expect(heard).toEqual([true, false]);
    run('laugh', 0, 0.8); run(null, 0, 1);
    expect(heard).toEqual([true, false, true, false]);
    run('laugh', 2, LASTS.laugh); run(null, 0, 1);
    expect(heard).toHaveLength(4);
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
        const from = Math.max(0, i - 12), near = apart.slice(from, i + 13), nearest = from + near.indexOf(Math.min(...near));
        expect(Math.abs(nearest - i)).toBeLessThanOrEqual(1);
      }
    }
  });
});
