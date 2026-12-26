import { describe, expect, it } from 'vitest';
import { SLOTS } from '../src/characters/rig';
import { CAST } from '../src/characters/cast';
import { HATS } from '../src/characters/cast/millinery';
import { Bench, buildCharacter } from '../src/characters/body';
import { lighterReady } from '../src/characters/lighter';
import { Rig } from '../src/characters/rig';
import { CAME_AS, dressed, isLook, nameOf, RAILS, sameLook, turned, type Look } from '../src/characters/wardrobe';
import { isMessage } from '../src/net/protocol';

const names = CAST.map((make) => make().name);

describe.each(names.map((name, i) => [name, i] as const))('the %s at the mirror', (_name, i) => {
  it('comes to everything on each rail once, and back to what they came in', () => {
    RAILS.forEach((_, rail) => {
      const seen = new Set<string>();
      let look: Look = CAME_AS, n = 0;
      do { look = turned(i, look, rail, 1); expect(isLook(look)).toBe(true); expect(seen.has(nameOf(i, rail, look[rail]))).toBe(false); seen.add(nameOf(i, rail, look[rail])); } while (!sameLook(look, CAME_AS) && ++n < 40);
      expect(sameLook(look, CAME_AS)).toBe(true);
      expect(seen.size).toBeGreaterThan(5);
      const back = turned(i, turned(i, CAME_AS, rail, 1), rail, -1);
      expect(sameLook(back, CAME_AS)).toBe(true);
    });
  });

  it('keeps their own figure, and has a bone for all that hangs', () => {
    const own = dressed(i);
    for (let c = 1; c <= 9; c++) {
      const s = dressed(i, [0, c, 0, 0]), rig = new Rig(s.bones);
      expect(s.wear.bust).toBe(own.wear.bust);
      expect(s.wear.shoes).toEqual(own.wear.shoes); expect(s.wear.gloves).toEqual(own.wear.gloves);
      // Two eyes and their lids go in among them.
      expect(s.bones.length).toBeLessThanOrEqual(SLOTS - 4);
      if (s.wear.skirt || s.wear.jacket?.long) for (const b of ['between', 'skirtL', 'hemR', 'lapL', 'drapeR']) expect(rig.has(b), `${c} ${b}`).toBe(true);
    }
    expect(dressed(i, [0, 0, 1, 1]).wear.gloves).toBeUndefined(); expect(dressed(i, [0, 0, 1, 1]).wear.shoes).toBeUndefined();
    expect(dressed(i, [1, 0, 0, 0]).furMask).toBeUndefined();
  });

  it('has every hat rest on the head: over the eyes, and pressing fur only up there', () => {
    const own = dressed(i), eye = Math.max(...own.eyes.map((e) => e.pos[1])), top = Math.max(...own.body.filter((p) => p.bone === 'head').map((p) => p.max[1]));
    for (const { name, make } of HATS) {
      const hat = make(own);
      // The middle of the hat is over the head, and its fur is pressed there and nowhere near the chin.
      expect(hat.mask(0, top + 0.01, 0.03), name).toBeLessThan(0.02);
      expect(hat.mask(0, eye - 0.06, 0.1), name).toBeGreaterThan(0);
    }
  });
});

it('trusts no look it cannot make', () => {
  for (const bad of [null, [0, 0, 0], [0, 0, 0, 99], [0, -1, 0, 0], [0.5, 0, 0, 0], ['1', 0, 0, 0]]) expect(isLook(bad)).toBe(false);
  const state = (w: unknown): unknown => ({ t: 'state', s: { i: 1, x: 0, z: 0, yaw: 0, seat: -1, gy: 0, gp: 0, y: 0, w } });
  expect(isMessage(state([2, 9, 1, 3]))).toBe(true); expect(isMessage(state(undefined))).toBe(true);
  for (const bad of [[1, 2, 3], [1, 2, 3, -4], [1, 2, 3, 1000], 'coat']) expect(isMessage(state(bad))).toBe(false);
});

it('builds the same guest with what is on the bench as from nothing, and nothing handed out is handed out twice', async () => {
  await lighterReady;
  const bench = new Bench(), cell = 0.06, build = (look: Look, b?: Bench) => { const s = dressed(5, look); return buildCharacter(s, new Rig(s.bones), cell, b); };
  const first = build([0, 4, 0, 0], bench);
  for (const g of [first.skin, ...first.garments]) (g.getAttribute('position').array as Float32Array).fill(0);
  for (const look of [[0, 4, 0, 0], [10, 4, 0, 0], [10, 4, 1, 0], [0, 4, 0, 1], [0, 0, 0, 0]] as const) {
    const a = build(look), b = build(look, bench);
    expect(b.garments.length).toBe(a.garments.length);
    [[a.skin, b.skin], [a.fur, b.fur], ...a.garments.map((g, i) => [g, b.garments[i]])].forEach(([x, y]) => {
      for (const name of Object.keys(x.attributes)) expect(y.getAttribute(name).array, `${look} ${name}`).toEqual(x.getAttribute(name).array);
      expect(y.index!.array).toEqual(x.index!.array);
    });
  }
}, 40000);

describe.each(names.map((name, i) => [name, i] as const))('women\u2019s clothes on the %s', (name, i) => {
  const she = name === 'Rabbit' || name === 'Cat';
  const rail = (r: number): string[] => { const all: string[] = []; let look: Look = CAME_AS; do { all.push(nameOf(i, r, look[r])); look = turned(i, look, r, 1); } while (!sameLook(look, CAME_AS)); return all; };

  it(she ? 'are all there for her' : 'are trousers, without the pearls', () => {
    for (const c of [3, 5]) {
      const w = dressed(i, [0, c, 0, 0]).wear;
      expect(!!w.skirt).toBe(she); expect(!!w.trousers).toBe(!she); expect(w.jersey).toBeDefined();
      if (!she) expect(w.beads).toBeUndefined();
      expect(/skirt/.test(nameOf(i, 1, c))).toBe(she);
    }
    // Every guest still has eight outfits besides their own.
    expect(rail(1).length).toBe(9);
  });

  it(she ? 'come with their shoes' : 'leave him in his own shoes, even from a look kept from before', () => {
    const shoes = rail(3);
    expect(shoes.includes('Plum heels')).toBe(name === 'Rabbit'); expect(shoes.includes('Brown strap shoes')).toBe(name === 'Cat');
    if (!she) for (const n of [4, 6]) { expect(dressed(i, [0, 0, 0, n]).wear.shoes).toEqual(dressed(i).wear.shoes); expect(nameOf(i, 3, n)).toBe('As you came'); }
  });
});
