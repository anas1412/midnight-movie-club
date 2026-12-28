import { CylinderGeometry, ExtrudeGeometry, Group, Shape, SphereGeometry } from 'three';
import { add, rbox } from '../../render/geometry';
import type { Materials } from '../../render/materials/library';
import { PALETTE } from '../prop';

type Point = [x: number, y: number];

function board(outline: Point[], thick: number): ExtrudeGeometry {
  const s = new Shape();
  outline.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y)));
  s.closePath();
  const ease = Math.min(0.006, thick / 2);
  return new ExtrudeGeometry(s, { depth: thick - ease, bevelEnabled: true, bevelThickness: ease, bevelSize: ease, bevelOffset: -ease, bevelSegments: 1 });
}

function panel(mats: Materials, g: Group, x0: number, x1: number, y: number, top: (x: number) => number): void {
  const wood = mats.wood(PALETTE.walnut);
  for (const [inset, z, thick] of [[0, 0, 0.018], [0.055, 0.012, 0.018]] as const) {
    const a = x0 + inset, b = x1 - inset, foot = y + inset;
    const drop = inset * Math.hypot(1, (top(x1) - top(x0)) / (x1 - x0));
    const ya = top(a) - drop, yb = top(b) - drop;
    if (Math.max(ya, yb) < foot + 0.04) continue;
    const cut = (from: number, to: number, yFrom: number, yTo: number): number => from + ((to - from) * (foot - yFrom)) / (yTo - yFrom);
    const outline: Point[] = ya < foot ? [[cut(a, b, ya, yb), foot], [b, foot], [b, yb]] : yb < foot ? [[a, foot], [cut(a, b, ya, yb), foot], [a, ya]] : [[a, foot], [b, foot], [b, yb], [a, ya]];
    add(g, board(outline, thick), wood, { z, cast: false });
  }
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
  if (tall) add(g, rbox(length, 0.06, 0.055, 0.014), trim, { x: length / 2, y: 0.985, z: 0.0275, cast: false });
  for (let i = 0; i < n; i++) {
    const x0 = gap + i * wide, x1 = x0 + wide - gap;
    if (tall) panel(mats, g, x0, x1, 0.28, () => 0.84);
    panel(mats, g, x0, x1, tall ? 1.1 : 0.16 + gap, line);
  }
}

export function cupboard(mats: Materials, g: Group, width: number, height: number): void {
  const trim = mats.wood(PALETTE.mahogany), leaf = mats.wood(PALETTE.walnut);
  const w = 0.7, h = 1.95, frame = 0.085, mid = width / 2;
  for (const s of [-1, 1]) add(g, rbox(frame, h + frame, 0.045, 0.012), trim, { x: mid + s * (w + frame) / 2, y: (h + frame) / 2, z: 0.0225, cast: false });
  add(g, rbox(w, frame, 0.045, 0.012), trim, { x: mid, y: h + frame / 2, z: 0.0225, cast: false });
  add(g, rbox(w - 0.006, h - 0.01, 0.022, 0.004), leaf, { x: mid, y: h / 2 + 0.003, z: 0.011, cast: false });
  const door = new Group();
  door.position.set(mid - w / 2, 0, 0.022);
  g.add(door);
  for (const [a, b] of [[0.09, 0.32], [0.38, 0.61]]) {
    panel(mats, door, a, b, 0.2, () => 0.82);
    panel(mats, door, a, b, 1.0, () => 1.84);
  }
  add(door, new CylinderGeometry(0.02, 0.022, 0.012, 16), mats.brass, { x: 0.05, y: 0.91, z: 0.004, rx: Math.PI / 2, cast: false });
  add(door, new CylinderGeometry(0.008, 0.008, 0.04, 10), mats.brass, { x: 0.05, y: 0.91, z: 0.022, rx: Math.PI / 2, cast: false });
  add(door, new SphereGeometry(0.022, 16, 12), mats.brass, { x: 0.05, y: 0.91, z: 0.05, cast: false });
  panel(mats, g, 0.09, width - 0.09, h + frame + 0.09, () => height - 0.12);
}
