import { Box3, Group, Mesh, Texture } from 'three';
import { describe, expect, it } from 'vitest';
import { carpet, CARPETS, LAID, type CarpetImages } from '../src/world/props/carpets';
import { COUNTER, NOOK_END, SHOP } from '../src/world/shop';

describe('the carpets', () => {
  it('each lie with the pattern as it was woven, not stretched', () => {
    const images = Object.fromEntries(Object.keys(CARPETS).map((which) => [which, new Texture()])) as CarpetImages;
    for (const at of Object.values(LAID)) {
      const g = new Group(), { aspect, upright } = CARPETS[at.which], w = upright ? 1 : aspect, h = upright ? aspect : 1;
      carpet(g, images, at.which, at.width, at);
      const geo = (g.children[0] as Mesh).geometry, pos = geo.getAttribute('position'), uv = geo.getAttribute('uv'), n = geo.getAttribute('normal');
      const top = Array.from({ length: pos.count }, (_, i) => i).filter((i) => n.getY(i) > 0.9), a = top[0];
      const fine = top.filter((i) => (pos.getX(i) === pos.getX(a)) !== (pos.getZ(i) === pos.getZ(a))).map((i) =>
        Math.hypot((uv.getX(i) - uv.getX(a)) * w, (uv.getY(i) - uv.getY(a)) * h) / Math.hypot(pos.getX(i) - pos.getX(a), pos.getZ(i) - pos.getZ(a)));
      expect(fine).toHaveLength(2);
      expect(fine[0] / fine[1]).toBeGreaterThan(0.98);
      expect(fine[0] / fine[1]).toBeLessThan(1.02);
      const [p, q] = top.filter((i) => i !== a).slice(0, 2);
      const floor = (pos.getX(p) - pos.getX(a)) * -(pos.getZ(q) - pos.getZ(a)) + (pos.getZ(p) - pos.getZ(a)) * (pos.getX(q) - pos.getX(a));
      const photo = (uv.getX(p) - uv.getX(a)) * (uv.getY(q) - uv.getY(a)) - (uv.getY(p) - uv.getY(a)) * (uv.getX(q) - uv.getX(a));
      expect(Math.sign(floor)).toBe(Math.sign(photo));
    }
  });

  it('are all different: no pattern lies in the house twice', () => {
    const laid = Object.values(LAID).map((at) => at.which);
    expect(new Set(laid).size).toBe(laid.length);
  });

  it('lie straight before the counter of the shop, clear of it', () => {
    const g = new Group(), images = Object.fromEntries(Object.keys(CARPETS).map((which) => [which, new Texture()])) as CarpetImages;
    carpet(g, images, LAID.nook.which, LAID.nook.width, LAID.nook);
    expect(g.children[0].rotation.y).toBeCloseTo(0); expect(Math.abs(LAID.nook.x - SHOP.x)).toBeLessThan(0.2);
    expect(new Box3().setFromObject(g).max.z).toBeLessThan(NOOK_END.z - COUNTER.deep + 0.05);
  });
});
