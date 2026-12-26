import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { CAST } from '../src/characters/cast';
import { bent, leanFor, radiusOf, reachOf } from '../src/characters/gesture';
import { Rig } from '../src/characters/rig';
import { COFFEE, knobAt, standOff } from '../src/world/props/refreshments';

describe.each(CAST.map((make) => [make().name, make] as const))('the %s at the coffee machine', (_name, make) => {
  it('has the lever and the cup in reach without lying down on the counter', () => {
    const spec = make(), rig = new Rig(spec.bones), r = reachOf(spec, rig), chest = rig.rest('chest'), off = standOff(radiusOf(rig));
    const spot = (p: readonly [number, number, number]): Vector3 => new Vector3(-(p[0] - COFFEE.stand), p[1] - chest.y, off - p[2] - chest.z);
    const spots = [[-1, spot(knobAt(0))], [-1, spot(knobAt(0.5))], [-1, spot(knobAt(1))], [1, spot(COFFEE.cup)]] as const, lean = leanFor(r, rig, spots);
    expect(lean).toBeLessThan(0.47);
    for (const [side, at] of spots) expect(bent(at.clone(), lean, chest.y - rig.rest('spine').y).distanceTo(r.shoulder.clone().setX(r.shoulder.x * side))).toBeLessThan(r.upper + r.fore + r.palm);
    expect(off - radiusOf(rig)).toBeGreaterThan(COFFEE.front);
  });
});
it('turns the lever about one point', () => { expect(knobAt(0)[1]).toBeCloseTo(COFFEE.up[1]); expect(knobAt(1)[1]).toBeCloseTo(COFFEE.down[1], 1); expect(knobAt(1)[2]).toBeGreaterThan(knobAt(0)[2]); });
