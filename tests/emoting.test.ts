import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import type { Motion } from '../src/characters/animator';
import type { Character } from '../src/characters/character';
import { EMOTES, LASTS, NOD, saysOf, type Emote } from '../src/characters/emotes';
import { Bindings, DEFAULT_BINDINGS } from '../src/core/bindings';
import type { Input } from '../src/core/input';
import { isMessage } from '../src/net/protocol';
import type { FollowCamera } from '../src/player/camera';
import { angleDelta } from '../src/core/math';
import { Player } from '../src/player/controller';
import type { Seat } from '../src/player/seats';
import { pointedAt } from '../src/ui/wheel';

const DT = 1 / 60;
const ONCE = EMOTES.filter((what) => what !== 'dance');
const seat = { x: 0, y: 0.43, z: 0, yaw: 0, tail: 1, width: 0.6, front: 0.45, arm: 0.2, occupant: null } as unknown as Seat;

function guest(active: boolean) {
  const keys = { x: 0, z: 0, clap: false, point: false }, shown: { emote?: Motion['emote'] } = {}, began: Emote[] = [];
  const body = { name: active ? 'me' : 'them', radius: 0.3, tailReach: 1, noseReach: 0.3, height: 1.4, group: { visible: true }, place() {}, eyes: (v: Vector3) => v, anchor: (v: Vector3) => v,
    update: (_: number, m: Motion) => { shown.emote = m.emote && { ...m.emote }; } } as unknown as Character;
  const view = { yaw: 0, pitch: 0, inside: false, firstPerson: false, snap() {}, update() {} } as unknown as FollowCamera;
  const p = new Player(body, { axis: () => keys, isHeld: (a: string) => (a === 'applaud' && keys.clap) || (a === 'point' && keys.point) } as unknown as Input, view, [], { halfWidth: 1e3, halfDepth: 1e3, height: 3 }, [], { x: 0, z: 0, yaw: 0 });
  p.present = true; p.active = active;
  p.began = (what) => began.push(what);
  return { p, view, keys, shown, began, run: (s: number, each?: () => void) => { for (let i = 0; i < Math.round(s / DT); i++) { p.update(DT); each?.(); } } };
}

describe('an emote', () => {
  it.each(ONCE)('%s plays once, standing or seated, and is over', (what) => {
    for (const sits of [false, true]) {
      const me = guest(true);
      if (sits) me.p.setSeat({ ...seat });
      me.p.emote(what);
      me.run(LASTS[what] - 0.1);
      expect(me.shown.emote?.what).toBe(what);
      me.run(0.2);
      expect(me.shown.emote).toBeNull();
      expect(me.began).toEqual([what]);
    }
  });
  it('ends when the guest walks off or jumps, and does not begin on the way', () => {
    const me = guest(true);
    me.p.emote('wave'); me.run(0.3); me.keys.z = 1; me.run(0.05);
    expect(me.shown.emote).toBeNull();
    me.p.emote('wave'); me.run(0.05);
    expect(me.shown.emote).toBeNull();
    me.keys.z = 0; me.run(1);
    me.p.emote('laugh'); me.run(0.3); me.p.jump(); me.run(0.05);
    expect(me.shown.emote).toBeNull();
  });
  it('goes on while the walking keys move a film instead', () => {
    const me = guest(true);
    me.p.still = true; me.keys.x = 1;
    me.p.emote('laugh'); me.run(0.5);
    expect(me.shown.emote?.what).toBe('laugh');
  });
  it('a dance goes on until the guest moves off, and needs both feet', () => {
    const me = guest(true);
    me.p.emote('dance'); me.run(60);
    expect(me.shown.emote?.what).toBe('dance');
    me.keys.x = 1; me.run(0.05);
    expect(me.shown.emote).toBeNull();
    me.keys.x = 0; me.run(1); me.p.emote('dance'); me.run(1); me.p.jump(); me.run(0.05);
    expect(me.shown.emote).toBeNull();
    const sat = guest(true);
    sat.p.setSeat({ ...seat }); sat.p.emote('dance'); sat.run(0.2);
    expect(sat.shown.emote).toBeNull();
    expect(sat.began).toEqual([]);
  });
  it('a point lasts as long as its key is held, and turns the guest to where they look', () => {
    const me = guest(true);
    me.keys.point = true; me.view.yaw = 0.5; me.p.emote('point'); me.run(8);
    expect(me.shown.emote?.what).toBe('point');
    expect(Math.abs(angleDelta(me.p.yaw, me.view.yaw + Math.PI))).toBeLessThan(0.02);
    me.keys.point = false; me.run(0.05);
    expect(me.shown.emote).toBeNull();
  });
  it('a seated guest points to the side and behind them without looking ahead again', () => {
    const me = guest(true);
    me.p.setSeat({ ...seat }); me.view.yaw = Math.PI + 1.9; me.run(0.1);
    expect(me.p.gaze.yaw).toBeLessThan(1);
    me.p.emote('point'); me.run(0.1);
    expect(me.p.gaze.yaw).toBeCloseTo(1.9);
  });
  it('a guest looks as far up or down as their player does, in the share the others are told of', () => {
    const me = guest(true);
    me.view.pitch = 0.5; me.view.yaw = Math.PI; me.run(0.1);
    expect(me.p.gaze.pitch).toBeCloseTo(0.5 * NOD);
  });
  it('a second tap goes on from the first, and a wave is not made longer by it', () => {
    for (const [what, longer] of [['point', true], ['applaud', true], ['wave', false]] as const) {
      const me = guest(true);
      me.p.emote(what); me.run(LASTS[what] - 0.5); me.p.emote(what); me.run(1);
      expect(me.shown.emote?.what === what, what).toBe(longer);
      me.run(LASTS[what]);
      expect(me.shown.emote, what).toBeNull();
    }
  });
  it('a guest who waves in first person stays as they stand, and one who does nothing turns with the view', () => {
    const me = guest(true), view = me.view as { firstPerson: boolean; yaw: number };
    view.firstPerson = true; view.yaw = Math.PI + 1; me.p.emote('wave'); me.run(1);
    expect(me.p.yaw).toBeCloseTo(0);
    me.run(3);
    expect(me.p.yaw).toBeCloseTo(1, 1);
  });
  it('applause lasts as long as its key is held, and a tap is a few claps', () => {
    const me = guest(true);
    me.keys.clap = true; me.p.emote('applaud'); me.run(8);
    expect(me.shown.emote?.what).toBe('applaud');
    me.keys.clap = false; me.run(0.05);
    expect(me.shown.emote).toBeNull();
  });
});

describe('in another browser', () => {
  function hear(what: Emote, seconds: number, act?: (me: ReturnType<typeof guest>, t: number) => void, deaf: (t: number) => boolean = () => false) {
    const me = guest(true), them = guest(false), log: { mine: boolean; theirs: boolean; apart: number }[] = [];
    me.p.emote(what);
    for (let i = 0; i < seconds / DT; i++) {
      act?.(me, i * DT);
      me.run(DT);
      if (i % 4 === 0 && !deaf(i * DT)) { const e = me.p.emoting; them.p.remote = { x: 0, z: 0, yaw: 0, gazeYaw: 0, gazePitch: 0, y: 0, emote: e ? { ...e } : undefined }; }
      them.run(DT);
      log.push({ mine: !!me.shown.emote, theirs: !!them.shown.emote, apart: me.shown.emote && them.shown.emote ? Math.abs(me.shown.emote.t - them.shown.emote.t) : 0 });
    }
    return { me, them, log };
  }
  it.each(ONCE)('%s begins and ends with them', (what) => {
    const { them, log } = hear(what, 5);
    expect(them.began).toEqual([what]);
    expect(log.filter((l) => l.mine !== l.theirs).length).toBeLessThan(10);
    expect(Math.max(...log.map((l) => l.apart))).toBeLessThan(0.15);
    expect(log.at(-1)!.theirs).toBe(false);
  });
  it('a dance is seen for as long as it goes on, and stops with them', () => {
    const { them, log } = hear('dance', 12, (me, t) => { if (t > 10) me.keys.x = 1; });
    expect(log[Math.round(9.9 / DT)].theirs).toBe(true);
    expect(log.at(-1)!.theirs).toBe(false);
    expect(them.began).toEqual(['dance']);
  });
  it('a dancer whose browser falls silent stands still, and dances on when it is back', () => {
    const { them, log } = hear('dance', 9, undefined, (t) => t > 2 && t < 6);
    expect(log[Math.round(5 / DT)].theirs).toBe(false);
    expect(log.at(-1)!.theirs).toBe(true);
    expect(them.began).toEqual(['dance']);
  });
  it('a dance turned into another is seen to, without a stop', () => {
    const { them, log } = hear('dance', 4, (me, t) => { if (Math.abs(t - 2) < DT / 2) me.p.emote('dance', 'shimmy'); });
    expect(them.shown.emote?.dance).toBe('shimmy');
    expect(log.slice(20).every((l) => l.theirs)).toBe(true);
    expect(them.began).toEqual(['dance']);
  });
  it('the same one again is seen again', () => {
    const { them } = hear('wave', 6, (me, t) => { if (Math.abs(t - 3) < DT / 2) me.p.emote('wave'); });
    expect(them.began).toEqual(['wave', 'wave']);
  });
  it('nobody applauds for ever once their browser falls silent, nor starts over because of it', () => {
    const { them, log } = hear('applaud', 9, (me) => { me.keys.clap = true; }, (t) => t > 2);
    expect(log.at(-1)!.theirs).toBe(false);
    expect(them.began).toEqual(['applaud']);
  });
});

it('travels as an extra that may be left out, and only when it makes sense', () => {
  const s = { i: 0, x: 0, z: 0, yaw: 0, seat: -1, gy: 0, gp: 0, y: 0 }, ok = (more: object): boolean => isMessage({ t: 'state', s: { ...s, ...more } });
  expect(ok({})).toBe(true);
  expect(ok({ e: 1, et: 12.5 })).toBe(true);
  expect(ok({ e: 3, et: 1, d: 2 })).toBe(true);
  for (const bad of [{ e: 1 }, { et: 1 }, { e: -1, et: 0 }, { e: 0.5, et: 0 }, { e: 1, et: -1 }, { e: 1, et: Infinity }, { e: 'wave', et: 0 }, { d: 1 }, { e: 3, et: 0, d: -1 }, { e: 3, et: 0, d: 'shimmy' }]) expect(ok(bad), JSON.stringify(bad)).toBe(false);
});

it('is told in words to those who cannot see it', () => {
  expect(saysOf('laugh', ['Fox'])).toBe('Fox laughs');
  expect(saysOf('wave', ['You'])).toBe('You wave');
  expect(saysOf('applaud', ['You', 'Max'])).toBe('You and Max applaud');
  expect(saysOf('laugh', ['A', 'B', 'C'])).toBe('A, B and C laugh');
  expect(saysOf('laugh', ['A', 'B', 'C', 'D'])).toBe('A, B and 2 others laugh');
});

it('has keys of its own', () => {
  const b = new Bindings(), all = Object.values(DEFAULT_BINDINGS).flat();
  expect(['KeyG', 'Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit6'].map((k) => b.actionFor(k))).toEqual(['emotes', ...EMOTES]);
  expect(new Set(all).size).toBe(all.length);
});

it('is picked on the wheel by where the mouse goes, the first at the top and on clockwise', () => {
  expect(pointedAt(3, -8, 3)).toBe(-1);
  expect([pointedAt(0, -60, 3), pointedAt(60, 35, 3), pointedAt(-60, 35, 3)]).toEqual([0, 1, 2]);
  expect([pointedAt(-5, -60, 8), pointedAt(60, 0, 8), pointedAt(0, 60, 8), pointedAt(-60, 0, 8)]).toEqual([0, 2, 4, 6]);
});
