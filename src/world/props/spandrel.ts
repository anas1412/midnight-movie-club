import { BufferGeometry, ExtrudeGeometry, Float32BufferAttribute, Group, Shape } from 'three';
import { add, rbox, worldUV } from '../../render/geometry';
import type { Materials } from '../../render/materials/library';
import { PALETTE } from '../prop';

export type Point = [x: number, y: number];

function board(outline: Point[], thick: number): ExtrudeGeometry {
  const s = new Shape();
  outline.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y)));
  s.closePath();
  const ease = Math.min(0.006, thick / 2);
  return new ExtrudeGeometry(s, { depth: thick - ease, bevelEnabled: true, bevelThickness: ease, bevelSize: ease, bevelOffset: -ease, bevelSegments: 1 });
}

export function inset(outline: Point[], by: number): Point[] {
  const n = outline.length, sides = outline.map(([x, y], i) => {
    const [u, v] = outline[(i + 1) % n], l = Math.hypot(u - x, v - y), nx = -(v - y) / l, ny = (u - x) / l;
    return { nx, ny, d: nx * x + ny * y + by };
  });
  return sides.map((b, i) => {
    const a = sides[(i + n - 1) % n], det = a.nx * b.ny - a.ny * b.nx;
    return [(a.d * b.ny - b.d * a.ny) / det, (a.nx * b.d - b.nx * a.d) / det];
  });
}

export function relief(outline: Point[], steps: readonly (readonly [inset: number, z: number])[]): BufferGeometry {
  const pos: number[] = [], rings = steps.map(([by, z]) => inset(outline, by).map(([x, y]): [number, number, number] => [x, y, z])), n = outline.length, last = rings[rings.length - 1];
  for (let r = 1; r < rings.length; r++) for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, a = rings[r - 1][i], b = rings[r - 1][j], c = rings[r][j], d = rings[r][i];
    pos.push(...a, ...b, ...c, ...a, ...c, ...d);
  }
  for (let i = 1; i < n - 1; i++) pos.push(...last[0], ...last[i], ...last[i + 1]);
  const g = new BufferGeometry().setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return worldUV(g);
}

const CARVED = [[0, 0], [0.001, 0.016], [0.007, 0.024], [0.015, 0.024], [0.022, 0.015], [0.026, 0.004], [0.04, 0.004], [0.072, 0.019], [0.077, 0.019]] as const;

export function panel(mats: Materials, g: Group, x0: number, x1: number, foot: number, top: (x: number) => number): void {
  const ya = top(x0), yb = top(x1), cut = x0 + ((x1 - x0) * (foot - ya)) / (yb - ya);
  if (Math.max(ya, yb) < foot + 0.2) return;
  const outline: Point[] = ya < foot + 0.01 ? [[cut, foot], [x1, foot], [x1, yb]] : yb < foot + 0.01 ? [[x0, foot], [cut, foot], [x0, ya]] : [[x0, foot], [x1, foot], [x1, yb], [x0, ya]];
  add(g, relief(outline, CARVED), mats.wood(PALETTE.walnut), { cast: false });
}

export function endWall(mats: Materials, g: Group, width: number, height: number): void {
  const trim = mats.wood(PALETTE.mahogany);
  add(g, rbox(width, height, 0.022, 0.004), mats.wood(PALETTE.walnut), { x: width / 2, y: height / 2, z: -0.013 });
  add(g, rbox(width, 0.16, 0.04, 0.012), trim, { x: width / 2, y: 0.08, z: 0.02, cast: false });
  add(g, rbox(width, 0.06, 0.055, 0.014), trim, { x: width / 2, y: 0.985, z: 0.0275, cast: false });
  panel(mats, g, 0.09, width - 0.09, 0.23, () => 0.89); panel(mats, g, 0.09, width - 0.09, 1.08, () => 2.1); panel(mats, g, 0.09, width - 0.09, 2.2, () => height - 0.12);
}

export function flightSide(mats: Materials, g: Group, length: number, y0: number, y1: number, ceiling = Infinity): void {
  const trim = mats.wood(PALETTE.mahogany);
  const under = (x: number): number => y0 + ((y1 - y0) * x) / length;
  const WIDE = 0.17;
  const end = Math.min(length, ((ceiling - y0) / (y1 - y0)) * length);
  const foot = Math.max(0, ((WIDE - y0) / (y1 - y0)) * length);
  add(g, board([[foot, under(foot) - WIDE], [end, under(end) - WIDE], [end, under(end)], [0, under(0)], ...(foot > 0 ? [[0, 0] as Point] : [])], 0.026), trim, { cast: false });
  add(g, rbox(length, 0.16, 0.04, 0.012), trim, { x: length / 2, y: 0.08, z: 0.02, cast: false });
  const gap = 0.09, n = Math.max(1, Math.round(length / 0.7)), wide = (length - gap) / n;
  const line = (x: number): number => Math.min(under(x), ceiling) - WIDE - gap * 0.7;
  const tall = y0 > 1.3;
  if (tall) add(g, board([[0, 0], [length, 0], [length, under(length) - WIDE / 2], [0, y0 - WIDE / 2]], 0.02), mats.wood(PALETTE.walnut), { z: -0.022 });
  if (tall) add(g, rbox(length, 0.06, 0.055, 0.014), trim, { x: length / 2, y: 0.985, z: 0.0275, cast: false });
  for (let i = 0; i < n; i++) {
    const x0 = gap + i * wide, x1 = x0 + wide - gap;
    if (tall) panel(mats, g, x0, x1, 0.23, () => 0.89);
    panel(mats, g, x0, x1, tall ? 1.08 : 0.16 + gap, line);
  }
}
