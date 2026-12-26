import { describe, expect, it } from 'vitest';
import { Comings, GONE } from '../src/net/comings';
import { isMessage } from '../src/net/protocol';
import { Giving, LATE, REPEATED, STANDS } from '../src/play/giving';

/** What each says, heard by the other. */
const pass = (from: Giving, by: number, to: Giving, me: number): ReturnType<Giving['hear']> => { const { o, k } = from.told; return to.hear(by, me, o, k); };

describe('giving', () => {
  it('goes from one to the other, once', () => {
    const a = new Giving(98), b = new Giving(5);
    a.offer(4);
    expect(pass(a, 1, b, 4)).toBeNull();
    expect(b.from(4)).toBe(1); expect(b.from(3)).toBeNull();
    b.answer(1, true);
    expect(b.from(4)).toBeNull();
    // Still being held out, as far as anyone here has heard: it is not offered twice.
    pass(a, 1, b, 4); expect(b.from(4)).toBeNull();
    expect(pass(b, 4, a, 1)).toBe('taken'); expect(a.to).toBeNull();
    expect(pass(b, 4, a, 1)).toBeNull();
    // Another offer is a new one, numbers going round or not.
    a.offer(4); pass(a, 1, b, 4); expect(b.from(4)).toBe(1);
    expect(pass(b, 4, a, 1)).toBeNull();
    b.answer(1, false); expect(pass(b, 4, a, 1)).toBe('refused');
  });
  it('lapses, but not for someone who took it at the last moment', () => {
    const a = new Giving(1), b = new Giving(1);
    a.offer(2); pass(a, 0, b, 2); b.answer(0, true);
    expect(a.tick(STANDS - 0.1)).toBe(false); expect(a.tick(0.2)).toBe(true); expect(a.told).toEqual({});
    a.tick(LATE / 2); expect(pass(b, 2, a, 0)).toBe('taken');
    const c = new Giving(1); c.offer(2); c.withdraw(); c.tick(LATE + 0.1); expect(c.hear(2, 0, undefined, [0, 2, 1])).toBeNull();
    b.tick(REPEATED + 0.1); expect(b.told).toEqual({});
  });
  it('ignores answers from others and to others, and forgets who has gone', () => {
    const a = new Giving(1); a.offer(2);
    expect(a.hear(3, 0, undefined, [0, 2, 1])).toBeNull(); expect(a.hear(2, 0, undefined, [5, 2, 1])).toBeNull(); expect(a.hear(2, 0, undefined, [0, 1, 1])).toBeNull();
    a.hear(2, 0, [0, 7]); expect(a.from(0)).toBe(2);
    a.forget(2); expect(a.from(0)).toBeNull(); expect(a.to).toBeNull();
  });
  it('is trusted only when it makes sense', () => {
    const state = (more: object): unknown => ({ t: 'state', s: { i: 1, x: 0, z: 0, yaw: 0, seat: -1, gy: 0, gp: 0, y: 0, ...more } });
    expect(isMessage(state({ o: [3, 99], k: [2, 0, 1] }))).toBe(true);
    for (const bad of [{ o: [1] }, { o: [1, 100] }, { o: [1, -1] }, { o: 'x' }, { k: [1, 2] }, { k: [1, 2, 0.5] }]) expect(isMessage(state(bad)), JSON.stringify(bad)).toBe(false);
  });
});

describe('comings and goings', () => {
  const room = (...all: [number, string][]): Map<number, string> => new Map(all);
  it('says who comes and who leaves, but not who was there', () => {
    const c = new Comings();
    expect(c.roster(room([1, 'Ann'], [2, 'Bo']))).toEqual([]);
    expect(c.roster(room([1, 'Ann'], [2, 'Bo'], [5, 'Cy']))).toEqual([{ i: 5, name: 'Cy' }]);
    c.roster(room([2, 'Bo'], [5, 'Cy']));
    expect(c.tick(GONE - 0.1)).toEqual([]); expect(c.tick(0.2)).toEqual(['Ann']); expect(c.tick(9)).toEqual([]);
  });
  it('keeps quiet when someone is back at once, or only changes guest', () => {
    const c = new Comings();
    c.roster(room([1, 'Ann'], [2, 'Bo']));
    c.roster(room([2, 'Bo'])); c.tick(1); expect(c.roster(room([1, 'Ann'], [2, 'Bo']))).toEqual([]); expect(c.tick(9)).toEqual([]);
    expect(c.roster(room([1, 'Ann'], [7, 'Bo']))).toEqual([]); expect(c.tick(9)).toEqual([]);
  });
  it('starts afresh in another room', () => {
    const c = new Comings();
    c.roster(room([1, 'Ann'])); c.roster(room()); c.forget();
    expect(c.tick(9)).toEqual([]); expect(c.roster(room([3, 'Di']))).toEqual([]);
  });
});
