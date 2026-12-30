import { BufferAttribute, BufferGeometry, Group, SphereGeometry } from 'three';
import { add, mould, rbox, turned } from '../../render/geometry';
import type { Materials } from '../../render/materials/library';
import { COCKTAIL } from '../layout';
import type { Prop } from '../prop';

const EBONY = 0x26140d, STREAK = 0x452517, IVORY = 0x8f8168;

function wedges(w: number, d: number, odd: 0 | 1): BufferGeometry {
  const edge: [number, number][] = [], corners: [number, number][] = [[1, 1], [1, -1], [-1, -1], [-1, 1]];
  corners.forEach(([x, z], i) => { const [p, q] = corners[(i + 1) % 4]; for (let k = 0; k < 4; k++) edge.push([(x + (p - x) * k / 4) * w / 2, (z + (q - z) * k / 4) * d / 2]); });
  const pos: number[] = [], uv: number[] = [];
  for (let i = odd; i < edge.length; i += 2) {
    const a = edge[i], b = edge[(i + 1) % edge.length], along = Math.atan2(a[1] + b[1], a[0] + b[0]), c = Math.cos(along), s = Math.sin(along);
    for (const [x, z] of [[0, 0], a, b]) { pos.push(x, 0, z); uv.push(x * c + z * s + i * 0.37, z * c - x * s); }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  g.computeVertexNormals();
  return g;
}

function fluted(tall: number): BufferGeometry {
  const rows = 14, r = (t: number): number => 0.0125 + 0.0215 * Math.sin(Math.min(1, t / 0.82) * Math.PI / 2) ** 1.3 - 0.007 * Math.max(0, (t - 0.82) / 0.18) ** 2;
  const g = turned(Array.from({ length: rows + 1 }, (_, i): [number, number] => [r(i / rows), (i / rows) * tall]), 60), p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)), k = 1 - 0.13 * Math.abs(Math.sin(a * 6)) ** 0.7; p.setXYZ(i, p.getX(i) * k, p.getY(i), p.getZ(i) * k); }
  g.computeVertexNormals();
  return g;
}

export function cocktailTable(mats: Materials): Prop {
  const { w: W, d: D, h: H } = COCKTAIL, ebony = mats.wood(EBONY, 1), streak = mats.wood(STREAK, 1), ivory = mats.wood(IVORY, 0.6), g = new Group();
  const w = W - 0.06, d = D - 0.06;
  add(g, rbox(w + 0.01, 0.03, d + 0.01, 0.003), ebony, { y: H - 0.016 });
  add(g, mould(w, d, [[-0.004, H], [0, H + 0.009], [0.006, H + 0.0125], [0.012, H + 0.012], [0.03, H - 0.002], [0.03, H - 0.02], [0.024, H - 0.026], [0.008, H - 0.034], [-0.01, H - 0.034]]), ebony);
  const fw = w - 0.12, fd = d - 0.12;
  add(g, wedges(fw, fd, 0), ebony, { y: H + 0.0006, cast: false });
  add(g, wedges(fw, fd, 1), streak, { y: H + 0.0006, cast: false });
  add(g, mould(fw, fd, [[0.004, H - 0.001], [0.004, H + 0.001], [0, H + 0.001], [0, H - 0.001]]), ivory, { cast: false });
  const aw = W - 0.17, ad = D - 0.17, low = H - 0.092;
  add(g, rbox(aw, 0.062, ad, 0.004), ebony, { y: H - 0.062 });
  add(g, mould(aw, ad, [[-0.004, low - 0.004], [0.006, low - 0.004], [0.008, low + 0.002], [0.006, low + 0.008], [0, low + 0.008]]), ebony, { cast: false });
  const bead = new SphereGeometry(0.0042, 8, 6);
  const row = (long: number, put: (at: number, side: 1 | -1) => { x: number; z: number }): void => {
    const n = Math.round(long / 0.022);
    for (const s of [1, -1] as const) for (let i = 0; i <= n; i++) add(g, bead, ivory, { ...put((i / n - 0.5) * long, s), y: low + 0.018, cast: false });
  };
  row(aw - 0.1, (x, s) => ({ x, z: s * ad / 2 })); row(ad - 0.1, (z, s) => ({ x: s * aw / 2, z }));
  const tall = H - 0.034, leg = fluted(tall - 0.045), shoe = turned([[0, 0], [0.0125, 0], [0.0165, 0.004], [0.0165, 0.01], [0.0125, 0.016], [0.0135, 0.05], [0.0165, 0.053], [0.0165, 0.057], [0, 0.057]], 20);
  const collar = turned([[0, 0], [0.029, 0], [0.031, 0.004], [0.029, 0.008], [0, 0.008]], 24);
  for (const x of [-1, 1]) for (const z of [-1, 1]) {
    const at = { x: x * (W / 2 - 0.078), z: z * (D / 2 - 0.078) };
    add(g, leg, ebony, { ...at, y: 0.045 });
    add(g, shoe, mats.brass, at);
    add(g, collar, ivory, { ...at, y: tall - 0.1, cast: false });
  }
  return { object: g, boxes: [{ x: 0, z: 0, w: W, d: D, h: H }], seats: [] };
}
