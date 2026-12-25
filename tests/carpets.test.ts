import { Group, Mesh, Texture } from 'three';
import { describe, expect, it } from 'vitest';
import { carpet, CARPETS, LAID, type CarpetImages } from '../src/world/props/carpets';

describe('the carpets', () => {
  it('each lie with the pattern as it was woven, not stretched', () => {
    const images = { rug: new Texture(), runner: new Texture() } as CarpetImages;
    for (const at of Object.values(LAID)) {
      const g = new Group(), { aspect, upright } = CARPETS[at.which], w = upright ? 1 : aspect, h = upright ? aspect : 1;
      carpet(g, images, at.which, at.width, at);
      const geo = (g.children[0] as Mesh).geometry, pos = geo.getAttribute('position'), uv = geo.getAttribute('uv'), n = geo.getAttribute('normal');
      const top = Array.from({ length: pos.count }, (_, i) => i).filter((i) => n.getY(i) > 0.9), a = top[0];
      // Pixels to the metre, along each edge of the top that leaves its first corner.
      const fine = top.filter((i) => (pos.getX(i) === pos.getX(a)) !== (pos.getZ(i) === pos.getZ(a))).map((i) =>
        Math.hypot((uv.getX(i) - uv.getX(a)) * w, (uv.getY(i) - uv.getY(a)) * h) / Math.hypot(pos.getX(i) - pos.getX(a), pos.getZ(i) - pos.getZ(a)));
      expect(fine).toHaveLength(2);
      expect(fine[0] / fine[1]).toBeGreaterThan(0.98);
      expect(fine[0] / fine[1]).toBeLessThan(1.02);
      // And not mirrored: seen from above, going round the top goes round the photograph the same way.
      const [p, q] = top.filter((i) => i !== a).slice(0, 2);
      const floor = (pos.getX(p) - pos.getX(a)) * -(pos.getZ(q) - pos.getZ(a)) + (pos.getZ(p) - pos.getZ(a)) * (pos.getX(q) - pos.getX(a));
      const photo = (uv.getX(p) - uv.getX(a)) * (uv.getY(q) - uv.getY(a)) - (uv.getY(p) - uv.getY(a)) * (uv.getX(q) - uv.getX(a));
      expect(Math.sign(floor)).toBe(Math.sign(photo));
    }
  });
});
