import { BoxGeometry, Mesh, MeshStandardMaterial } from 'three';
import { describe, expect, it } from 'vitest';
import { unwrap } from '../src/render/lightmap-uv';
import { horseshoe, outline, plan, shell, type Out } from '../src/render/upholstery';

describe('hide carried round a corner', () => {
  const line = plan(horseshoe(0.9, 0.44, -0.27, 0.13), 0.024), wall: Out[] = [[0.18, 0.5], [0.18, 0.13]];

  it('keeps its grain one size, on the straight and on the outside of the corner', () => {
    const g = shell(line, () => wall), at = g.getAttribute('position'), uv = g.getAttribute('uv');
    for (let i = 0; i + 2 < at.count; i += 2) {
      const far = Math.hypot(at.getX(i + 2) - at.getX(i), at.getZ(i + 2) - at.getZ(i));
      expect(uv.getX(i + 2) - uv.getX(i)).toBeCloseTo(far, 5);
    }
  });

  it('is outlined on the outside of its plan', () => {
    const xs = outline(line, 0.18).map(([x]) => x), zs = outline(line, 0.18).map(([, z]) => z);
    expect(Math.max(...xs)).toBeCloseTo(1.08, 2);
    expect(Math.min(...zs)).toBeCloseTo(-0.45, 2);
  });
});

describe('the light atlas', () => {
  const box = (w: number, h: number, d: number): Mesh => new Mesh(new BoxGeometry(w, h, d).toNonIndexed(), new MeshStandardMaterial());
  /** How many texels a mesh's first face spans, each way. */
  const span = (m: Mesh, w: number, h: number): [number, number] => {
    const uv = m.geometry.getAttribute('uv1'), u = [0, 1, 2].map((i) => uv.getX(i) * w), v = [0, 1, 2].map((i) => uv.getY(i) * h);
    return [Math.max(...u) - Math.min(...u), Math.max(...v) - Math.min(...v)];
  };

  it('gives a thing thinner than a texel a whole one, so that light lands on it', () => {
    const thin = box(0.004, 0.004, 0.004), a = unwrap([thin], 16);
    for (const s of span(thin, a.width, a.height)) expect(s).toBeCloseTo(1, 3);
  });

  it('gives soft furniture as many times the texels as it asks for', () => {
    const plain = box(1, 1, 1), soft = box(1, 1, 1), a = unwrap([plain, soft], 16, undefined, (m) => (m === soft ? 3 : 1));
    expect(span(plain, a.width, a.height)[0]).toBeCloseTo(16, 2);
    expect(span(soft, a.width, a.height)[0]).toBeCloseTo(48, 2);
  });
});
