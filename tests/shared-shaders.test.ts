import { Texture } from 'three';
import { describe, expect, it } from 'vitest';
import { bends, clothMaterial, creaseData, setBend } from '../src/characters/clothes';
import { CAST } from '../src/characters/cast';
import { furMaterial } from '../src/characters/fur';
import { Rig } from '../src/characters/rig';
import type { Materials } from '../src/render/materials/library';

// three writes one shader for all materials with the same key. With a key each, the guests' clothes and
// coats took ten seconds of loading to write over and over.
const mats = { maps: () => ({ map: new Texture(), normalMap: new Texture(), roughnessMap: new Texture() }) } as unknown as Materials;

describe('one shader', () => {
  it('for every cloth', () => {
    const made = [
      clothMaterial({ weave: 'worsted', color: 0x203040 }, mats), clothMaterial({ weave: 'velvet', color: 0x802020 }, mats),
      clothMaterial({ weave: 'poplin', color: 0xffffff, stripe: { color: 0x2040a0, gap: 0.01, width: 0.002 } }, mats),
    ];
    expect(new Set(made.map((m) => m.customProgramCacheKey())).size).toBe(1);
    // And each its own cloth all the same.
    expect(new Set(made.map((m) => m.weaveLook.x)).size).toBeGreaterThan(1);
    expect(made.map((m) => m.stripe.z)).toEqual([0, 0, 0.8]);
  });
  it('for every coat of a kind', () => {
    const key = (m: { customProgramCacheKey(): string }): string => m.customProgramCacheKey();
    expect(key(furMaterial(16, 0.02))).toBe(key(furMaterial(16, 0.05)));
    expect(key(furMaterial(0, 0.02))).toBe(key(furMaterial(0, 0.05)));
    expect(key(furMaterial(0, 0, 40))).toBe(key(furMaterial(0, 0, 70)));
    expect(key(furMaterial(0, 0, 40))).not.toBe(key(furMaterial(0, 0.02)));
  });
});

describe('the joints that crease cloth', () => {
  it('are as many on every guest as the shader reads', () => {
    for (const spec of CAST) {
      const joints = bends(new Rig(spec().bones)), data = creaseData(joints);
      expect(joints).toHaveLength(6);
      expect(data).toHaveLength(48);
      setBend(data, 5, 0.5);
      expect(data[43]).toBe(0.5);
      expect([...data.slice(40, 43)]).toEqual(joints[5].at.toArray().map(Math.fround));
      expect([...data.slice(44, 47)]).toEqual(joints[5].axis.toArray().map(Math.fround));
    }
  });
});
