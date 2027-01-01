import { describe, expect, it } from 'vitest';
import { SLOTS } from '../src/characters/rig';
import { CAST } from '../src/characters/cast';
import { HATS } from '../src/characters/cast/millinery';
import { Bench, buildCharacter } from '../src/characters/body';
import { lighterReady } from '../src/characters/lighter';
import { Rig } from '../src/characters/rig';
import { CAME_AS, dressed, isLook, nameOf, RAILS, offered, type Look } from '../src/characters/wardrobe';
import { fitFor } from '../src/characters/cast/extras';
import { PIECES } from '../src/characters/pieces';
import { SPARE } from '../src/characters/spare';
import { allowed, cameWith, EXTRAS, fromLabels, labelsOf, lookOf, outfitOf, tellLook } from '../src/characters/wardrobe';
import { isMessage } from '../src/net/protocol';

const names = CAST.map((make) => make().name);

describe.each(names.map((name, i) => [name, i] as const))('the %s at the mirror', (_name, i) => {
  it('is offered everything on each rail once, first of all what they came in', () => {
    RAILS.forEach((_, rail) => {
      const all = offered(i, rail), called = all.map((n) => (n ? nameOf(i, rail, n) : cameWith(i, rail)));
      expect(all[0]).toBe(0);
      for (const n of all) expect(isLook(CAME_AS.map((_, k) => (k === rail ? n : 0)))).toBe(true);
      expect(new Set(called).size, called.join()).toBe(called.length);
      expect(called.length).toBeGreaterThan(5);
    });
  });

  it('keeps their own figure, and has a bone for all that hangs', () => {
    const own = dressed(i);
    for (let c = 1; c <= CAST.length + PIECES.length + SPARE.length; c++) {
      const s = dressed(i, [0, c, 0, 0, 0]), rig = new Rig(s.bones);
      expect(s.wear.bust).toBe(own.wear.bust);
      expect(s.wear.shoes).toEqual(own.wear.shoes); expect(s.wear.gloves).toEqual(own.wear.gloves);
      expect(s.bones.length).toBeLessThanOrEqual(SLOTS - 4);
      if (s.wear.skirt || s.wear.jacket?.long) for (const b of ['between', 'skirtL', 'hemR', 'lapL', 'drapeR']) expect(rig.has(b), `${c} ${b}`).toBe(true);
    }
    expect(dressed(i, [0, 0, 1, 1, 0]).wear.gloves).toBeUndefined(); expect(dressed(i, [0, 0, 1, 1, 0]).wear.shoes).toBeUndefined();
    expect(dressed(i, [1, 0, 0, 0, 0]).furMask).toBeUndefined();
  });

  it('has every hat rest on the head: over the eyes, and pressing fur only up there', () => {
    const own = dressed(i), eye = Math.max(...own.eyes.map((e) => e.pos[1])), top = Math.max(...own.body.filter((p) => p.bone === 'head').map((p) => p.max[1]));
    for (const { name, make } of HATS) {
      const hat = make(own);
      expect(hat.mask(0, top + 0.01, 0.03), name).toBeLessThan(0.02);
      expect(hat.mask(0, eye - 0.06, 0.1), name).toBeGreaterThan(0);
    }
  });
});

it('trusts no look it cannot make', () => {
  for (const bad of [null, [0, 0, 0], [0, 0, 0, 99, 0], [0, 0, 0, 0, 99], [0, -1, 0, 0, 0], [0.5, 0, 0, 0, 0], ['1', 0, 0, 0, 0]]) expect(isLook(bad)).toBe(false);
  const state = (w: unknown): unknown => ({ t: 'state', s: { i: 1, x: 0, z: 0, yaw: 0, seat: -1, gy: 0, gp: 0, y: 0, w } });
  expect(isMessage(state([2, 9, 1, 3]))).toBe(true); expect(isMessage(state(undefined))).toBe(true);
  for (const bad of [[1, 2, 3], [1, 2, 3, -4], [1, 2, 3, 1000], 'coat']) expect(isMessage(state(bad))).toBe(false);
});

it('builds the same guest with what is on the bench as from nothing, and nothing handed out is handed out twice', async () => {
  await lighterReady;
  const bench = new Bench(), cell = 0.06, build = (look: Look, b?: Bench) => { const s = dressed(5, look); return buildCharacter(s, new Rig(s.bones), cell, b); };
  const first = build([0, 4, 0, 0, 0], bench);
  for (const g of [first.skin, ...first.garments]) (g.getAttribute('position').array as Float32Array).fill(0);
  for (const look of [[0, 4, 0, 0, 0], [10, 4, 0, 0, 0], [10, 4, 1, 0, 0], [0, 4, 0, 1, 8], [0, 0, 0, 0, 0]] as const) {
    const a = build(look), b = build(look, bench);
    expect(b.garments.length).toBe(a.garments.length);
    [[a.skin, b.skin], [a.fur, b.fur], ...a.garments.map((g, i) => [g, b.garments[i]])].forEach(([x, y]) => {
      for (const name of Object.keys(x.attributes)) expect(y.getAttribute(name).array, `${look} ${name}`).toEqual(x.getAttribute(name).array);
      expect(y.index!.array).toEqual(x.index!.array);
    });
  }
}, 40000);

describe.each(PIECES.map((p) => [p.name, p] as const))('the shop\u2019s %s', (_name, piece) => {
  it('fits every guest, with the hat, gloves and shoes that go with it', () => {
    names.forEach((name, i) => {
      const look = outfitOf(i, piece), she = name === 'Rabbit' || name === 'Cat', { wear } = dressed(i, look), says = (rail: number): string => (look[rail] ? nameOf(i, rail, look[rail]) : cameWith(i, rail));
      expect(isLook(look), name).toBe(true); expect(says(1)).toContain(piece.name); expect(!!wear.cape, name).toBe(piece.id === 'phantom'); expect(!!wear.skirt, name).toBe(she && piece.id === 'opening-night');
      if (piece.hat) expect(says(0), name).toBe(piece.hat); expect(says(2), name).toBe(piece.gloves);
      if (she || piece.id !== 'opening-night') expect(says(3), name).toBe(piece.shoes); else expect(wear.shoes).toEqual(dressed(i).wear.shoes);
    });
  });
  it('is worn by nobody who has not paid, and leaves the rest of what they had on', () => {
    names.forEach((_, i) => {
      const look = outfitOf(i, piece); expect(allowed(look, [piece.id])).toEqual(look);
      const bare = allowed(look, PIECES.filter((p) => p !== piece).map((p) => p.id)); expect(bare[1]).toBe(0); expect(bare[2]).toBe(look[2]);
    });
  });
});

it('takes from nobody what the house gives', () => { for (const look of [[10, 10, 9, 11, 11], [1, 1, 1, 1, 1], CAME_AS] as Look[]) expect(allowed(look, [])).toEqual(look); });

it.each(SPARE)('hangs the $name at the mirror for every guest, free, with its shoes', ({ name, shoes, wear }) => {
  names.forEach((who, i) => {
    const at = (rail: number, what: string): number => offered(i, rail).find((n) => n && nameOf(i, rail, n) === what) ?? 0, look: Look = [0, at(1, name), 0, at(3, shoes), 0];
    expect(look[1] && look[3], who).toBeGreaterThan(0); expect(allowed(look, [])).toEqual(look);
    const on = dressed(i, look).wear; expect(on.jacket, who).toEqual(wear.jacket); expect(on.trousers, who).toEqual(wear.trousers); expect(on.shoes, who).toEqual(wear.shoes);
    expect(fromLabels(labelsOf(look)), who).toEqual(look);
  });
});

it('gives the Monkey\u2019s suit, cap and shoes to everybody else', () => {
  names.forEach((who, i) => { for (const [rail, what] of [[0, 'Bellhop cap'], [1, 'Bellhop'], [3, 'Page patent']] as const) expect(who === 'Monkey' ? cameWith(i, rail) : offered(i, rail).map((n) => nameOf(i, rail, n)), who).toContain(what); });
});

describe.each(names.map((name, i) => [name, i] as const))('women\u2019s clothes on the %s', (name, i) => {
  const she = name === 'Rabbit' || name === 'Cat';
  const rail = (r: number): string[] => offered(i, r).map((n) => (n ? nameOf(i, r, n) : cameWith(i, r)));

  it(she ? 'are all there for her' : 'are trousers, without the pearls', () => {
    for (const c of [3, 5]) {
      const w = dressed(i, [0, c, 0, 0, 0]).wear;
      expect(!!w.skirt).toBe(she); expect(!!w.trousers).toBe(!she); expect(w.jersey).toBeDefined();
      if (!she) expect(w.beads).toBeUndefined();
      expect(/skirt/.test(nameOf(i, 1, c))).toBe(she);
    }
    expect(rail(1).length).toBe(CAST.length + SPARE.length);
  });

  it(she ? 'come with their shoes' : 'leave him in his own shoes, even from a look kept from before', () => {
    const shoes = rail(3);
    for (const pair of ['Plum heels', 'Brown strap shoes']) expect(shoes.includes(pair), pair).toBe(she);
    if (!she) for (const n of [4, 6]) { expect(dressed(i, [0, 0, 0, n, 0]).wear.shoes).toEqual(dressed(i).wear.shoes); expect(nameOf(i, 3, n)).toBe('As you came'); }
  });
});

describe.each(names.map((name, i) => [name, i] as const))('accessories on the %s', (name, i) => {
  it('sit on the face and never in it, the whole way round, with the eye behind the glass', () => {
    const own = dressed(i), eye = own.eyes.find((e) => e.pos[0] > 0)!;
    for (const what of ['horn', 'wire', 'dark', 'pinceNez', 'monocle'] as const) {
      const { at, yaw, pitch, r, gap } = fitFor(own, what as never);
      const c = Math.cos(yaw), s = Math.sin(yaw), q = Math.cos(pitch), t = Math.sin(pitch);
      for (let k = 0; k < 48; k++) {
        const a = Math.cos((k / 48) * 2 * Math.PI) * r, b = Math.sin((k / 48) * 2 * Math.PI) * r;
        expect(gap(at[0] + c * a + s * t * b, at[1] + q * b, at[2] - s * a + c * t * b), `${what} ${k}`).toBeGreaterThan(what === 'horn' ? 0.0045 : 0.0022);
      }
      expect(Math.hypot(at[0] - eye.pos[0], at[1] - eye.pos[1]), what).toBeLessThan(r);
      expect(at[2] - eye.pos[2], what).toBeLessThan(0.07);
    }
  });
  it('are worn one at a time, and pearls by women only', () => {
    const she = name === 'Rabbit' || name === 'Cat', pearls = EXTRAS.findIndex((e) => /pearls/i.test(e.name)) + 2;
    expect(!!dressed(i, [0, 0, 0, 0, pearls]).wear.beads).toBe(she);
    const flower = EXTRAS.findIndex((e) => /carnation/i.test(e.name)) + 2, scarf = EXTRAS.findIndex((e) => /scarf/i.test(e.name)) + 2;
    const w = dressed(i, [0, 0, 0, 0, scarf]).wear;
    expect(w.scarf).toBeDefined(); expect(w.beads ?? w.pinned ?? w.jacket?.flower).toBeUndefined();
    const f = dressed(i, [0, 0, 0, 0, flower]).wear;
    expect(f.pinned ?? f.jacket?.flower).toBeDefined(); expect(f.scarf ?? f.beads).toBeUndefined();
  });
});

it('tells of an accessory beside the clothes, so that older pages still see the clothes', () => {
  const told = tellLook([0, 0, 0, 0, 3]);
  expect(told).toEqual({ a: 3 }); expect(lookOf(undefined, 3)).toEqual([0, 0, 0, 0, 3]);
  expect(tellLook([1, 2, 0, 0, 0])).toEqual({ w: [1, 2, 0, 0] }); expect(lookOf([1, 2, 0, 0], undefined)).toEqual([1, 2, 0, 0, 0]);
  const state = (more: object): unknown => ({ t: 'state', s: { i: 1, x: 0, z: 0, yaw: 0, seat: -1, gy: 0, gp: 0, y: 0, ...more } });
  expect(isMessage(state(told))).toBe(true); for (const a of [-1, 0.5, 'x', 100]) expect(isMessage(state({ a }))).toBe(false);
});
