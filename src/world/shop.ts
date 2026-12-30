import { AdditiveBlending, BoxGeometry, CatmullRomCurve3, CylinderGeometry, ExtrudeGeometry, Group, MeshBasicNodeMaterial, PlaneGeometry, Shape, SphereGeometry, TubeGeometry, Vector3, type Object3D } from 'three/webgpu';
import { color, exp, mix, sin, smoothstep as smooth, time, uniform, uv } from 'three/tsl';
import { clamp, smoothstep } from '../core/math';
import { add, rbox, turned, worldUV } from '../render/geometry';
import type { Materials } from '../render/materials/library';
import { STAIRS, UP } from './layout';
import { mergeStatic } from '../render/merge';
import { panel, relief } from './props/spandrel';
import { PALETTE } from './prop';

type P = [number, number];
const LONG = 2.6, MID = UP / 2, WIDE = 0.17, GAP = 0.09, EACH = (LONG - GAP) / 4;
const HATCH = { from: GAP / 2 + EACH, seam: GAP / 2 + EACH * 2, to: GAP / 2 + EACH * 3 };
const WIDE_OPEN = 1.5;
export const SHOP = { x: STAIRS.second.x0 - HATCH.seam, half: EACH, stand: { x: STAIRS.second.x0 - HATCH.seam, z: 1.72 }, near: 1.6, balls: { x: STAIRS.second.x0 - HATCH.seam - EACH / 2, y: 0.985, z: STAIRS.second.z0 - 0.06 } };
const under = (x: number): number => MID + (MID * x) / LONG;
const slab = (pts: P[], thick: number): ExtrudeGeometry => { const s = new Shape(); pts.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y))); return worldUV(new ExtrudeGeometry(s, { depth: thick, bevelEnabled: false })); };

export const FORM = { x: 1.77, z: 3.42 }, LAMP = { x: 2.1, y: 1.93, z: 3.3 }, SHELF = { x: 2.27, y: 1.63, z: 3.88 };
export const KEEPER = { x: 2.4, y: 0.11, z: 3.61, yaw: Math.PI - 0.12 };
export const SHOP_LAMP = { x: LAMP.x, y: LAMP.y - 0.03, z: LAMP.z, color: 0xffc480, power: 2.6, reach: 4.5 };

const HINGE = 0.066, REED = 0.021, CLEAR = 0.004, FLOOR = 0.006;
const swing = (open: number, late: number): number => { const t = clamp((open - 0.2 - late) / 0.72, 0, 1); return 0.045 * smoothstep(0.07 + late, 0.13 + late, open) + (WIDE_OPEN - 0.045) * t * t * (3 - 2 * t); };

export function shopFront(mats: Materials, g: Group): (open: number) => void {
  const trim = mats.wood(PALETTE.mahogany), wall = mats.wood(PALETTE.walnut), inner = mats.wood(0x1d3a3a, 0.4), dark = mats.wood(PALETTE.soot, 0.2), top = (x: number): number => under(x) - WIDE - CLEAR, line = (x: number): number => top(x) - GAP * 0.7;
  add(g, slab([[0, under(0) - WIDE], [LONG, 3.4 - WIDE], [LONG, 3.4], [0, under(0)]], 0.026), trim, { cast: false });
  add(g, relief([[0, under(0) - WIDE], [LONG, 3.4 - WIDE], [LONG, 3.4 - WIDE + 0.05], [0, under(0) - WIDE + 0.05]], [[0, 0], [0, 0.058], [0.004, 0.068], [0.012, 0.072], [0.018, 0.068], [0.022, 0.05]]), trim, { cast: false });
  const bay = (to: Object3D, i: number, dx: number, dz: number, from: number): void => {
    const a = GAP / 2 + i * EACH, x0 = i ? a : 0, x1 = i === 3 ? LONG : a + EACH, all = new Group(), foot = from ? FLOOR : 0;
    all.position.set(-dx, 0, -dz); to.add(all);
    const lo = x0 + from, hi = x1 - from;
    add(all, slab([[lo, foot], [hi, foot], [hi, top(hi)], [lo, top(lo)]], 0.022), wall, { z: -0.022 });
    add(all, relief([[lo, foot], [hi, foot], [hi, 0.17], [lo, 0.17]], [[0, 0], [0, 0.034], [0.004, 0.04], [0.02, 0.04]]), trim, { cast: false });
    add(all, relief([[lo, 0.945], [hi, 0.945], [hi, 1.025], [lo, 1.025]], [[0, 0], [0, 0.026], [0.008, 0.038], [0.016, 0.04], [0.022, 0.054], [0.03, 0.057]]), trim, { cast: false });
    for (const x of [lo, hi - REED]) if (x > 0 && x + REED < LONG) add(all, relief([[x, foot], [x + REED, foot], [x + REED, top(x + REED)], [x, top(x)]], [[0, 0], [0, 0.05], [0.0025, 0.0575], [0.0065, 0.0625], [0.0095, 0.064]]), wall, { cast: false });
    const x2 = a + GAP / 2, x3 = a + EACH - GAP / 2;
    panel(mats, all, x2, x3, 0.23, () => 0.89); panel(mats, all, x2, x3, 1.08, line);
    if (!from) return;
    const back = new Group(); back.position.z = -0.022; back.rotation.y = Math.PI; all.add(back);
    add(back, relief([[-hi, foot], [-lo, foot], [-lo, top(lo)], [-hi, top(hi)]], [[0, 0], [0, 0.003], [0.05, 0.003], [0.056, 0.0005]]), inner, { cast: false });
  };
  bay(g, 0, 0, 0, 0); bay(g, 3, 0, 0, 0);
  for (const [x, w] of [[HATCH.from, 0.03], [HATCH.to, 0.03]]) add(g, slab([[x - w, 0], [x + w / 2, 0], [x + w / 2, top(x + w / 2) + 0.05], [x - w, top(x - w) + 0.05]], 0.02), dark, { z: -0.046, cast: false });
  add(g, relief([[HATCH.from - 0.03, under(HATCH.from - 0.03) - 0.4], [HATCH.to + 0.03, under(HATCH.to + 0.03) - 0.4], [HATCH.to + 0.03, under(HATCH.to + 0.03) - 0.05], [HATCH.from - 0.03, under(HATCH.from - 0.03) - 0.05]], [[0, 0], [0, 0.016], [0.006, 0.02], [0.012, 0.016], [0.016, 0.016]]), trim, { z: -0.046, cast: false });
  const leaves = ([[1, HATCH.from], [2, HATCH.to]] as const).map(([i, pivot]) => {
    const leaf = new Group();
    bay(leaf, i, pivot, HINGE, 0.0008);
    if (i === 2) add(leaf, slab([[HATCH.seam - 0.02, FLOOR], [HATCH.seam + 0.02, FLOOR], [HATCH.seam + 0.02, top(HATCH.seam) - 0.03], [HATCH.seam - 0.02, top(HATCH.seam) - 0.03]], 0.012), dark, { x: -pivot, z: -0.036 - HINGE, cast: false });
    mergeStatic(leaf);
    leaf.position.set(pivot, 0, HINGE); leaf.userData.swings = true; g.add(leaf);
    return leaf;
  });
  const pins = new Group(); pins.position.set(HATCH.seam + EACH / 2 - HATCH.to, 0.985, 0.057 - HINGE); pins.userData.dynamic = true; leaves[1].add(pins);
  add(pins, turned([[0, 0], [0.046, 0], [0.046, 0.003], [0.041, 0.006], [0.037, 0.0035], [0, 0.0035]], 40), mats.brass, { rx: Math.PI / 2, cast: false });
  const balls = new Group(); pins.add(balls);
  for (const [x, y] of [[-0.0165, 0.0095], [0.0165, 0.0095], [0, -0.019]]) add(balls, new SphereGeometry(0.0125, 24, 16), mats.brass, { x, y, z: 0.008, cast: false });

  const sign = new Group(), arm = 0.37, high = under(HATCH.seam) - 0.085; sign.position.set(HATCH.seam, high, 0); g.add(sign);
  add(sign, turned([[0, 0], [0.04, 0], [0.04, 0.005], [0.03, 0.012], [0.012, 0.016], [0, 0.016]], 32), mats.brass, { rx: Math.PI / 2, z: 0.026, cast: false });
  add(sign, new CylinderGeometry(0.0065, 0.0065, arm - 0.02, 12), mats.iron, { rx: Math.PI / 2, z: 0.026 + arm / 2 });
  add(sign, new SphereGeometry(0.012, 16, 12), mats.brass, { z: arm + 0.022, cast: false });
  const curl = (r: number, turns: number, from: number): TubeGeometry => new TubeGeometry(new CatmullRomCurve3(Array.from({ length: 40 }, (_, k) => { const t = k / 39, a = from + t * turns * Math.PI * 2, q = r * (1 - 0.78 * t); return new Vector3(0, Math.sin(a) * q, Math.cos(a) * q); })), 70, 0.004, 8);
  add(sign, curl(0.05, 1.4, Math.PI / 2), mats.iron, { y: -0.056, z: 0.1 }); add(sign, curl(0.034, 1.3, Math.PI / 2), mats.iron, { y: -0.04, z: 0.19 });
  const hung = new Group(); hung.position.set(0, -0.006, arm - 0.01); hung.userData.dynamic = true; sign.add(hung);
  for (const [x, drop] of [[-0.062, 0.1], [0.062, 0.1], [0, 0.185]]) {
    add(hung, new CylinderGeometry(0.0022, 0.0022, drop - 0.04, 8), mats.brass, { x, y: -0.016 - (drop - 0.04) / 2, cast: false });
    add(hung, new SphereGeometry(0.042, 32, 24), mats.brass, { x, y: -drop - 0.012 });
  }
  add(hung, new CylinderGeometry(0.005, 0.005, 0.15, 10), mats.brass, { y: -0.016, rz: Math.PI / 2, cast: false });
  for (const x of [-0.075, 0.075]) add(hung, new SphereGeometry(0.009, 12, 10), mats.brass, { x, y: -0.016, cast: false });

  const wide = uniform(0), across = uv().x.sub(0.5).abs().mul(2), away = uv().y.oneMinus(), beat = sin(time.mul(1.7)).mul(0.08).add(sin(time.mul(4.3).add(1)).mul(0.05)).add(0.87);
  const step = smooth(0.0, 0.16, sin(time.mul(0.37)).sub(uv().x.sub(0.5).mul(1.5)).abs()).mul(0.75).add(0.25);
  const slit = exp(away.mul(-34)).mul(smooth(0.42, 0.62, across).oneMinus()).mul(beat).mul(step).mul(0.9);
  const pool = smooth(away.mul(0.1).add(0.3), away.mul(0.42).add(0.6), across).oneMinus().mul(exp(away.mul(-2.6))).mul(smooth(0.7, 1, away).oneMinus()).mul(0.42);
  const lit = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending });
  lit.colorNode = color(0xff9a45).mul(mix(slit, pool, wide));
  const floor = add(g, new PlaneGeometry((HATCH.to - HATCH.from) * 1.75, 1.9).rotateX(-Math.PI / 2), lit, { x: HATCH.seam, y: 0.016, z: 0.95 - 0.01, cast: false, receive: false });
  floor.userData.dynamic = true; floor.renderOrder = 2;
  const crack = add(g, new PlaneGeometry(HATCH.to - HATCH.from - 0.01, FLOOR), mats.glow(0xffa94e, 2.2), { x: HATCH.seam, y: FLOOR / 2, z: -0.02, cast: false, receive: false }); crack.userData.dynamic = true;
  return (open) => {
    leaves[1].rotation.y = swing(open, 0); leaves[0].rotation.y = -swing(open, 0.05);
    balls.position.z = -0.007 * smoothstep(0, 0.04, open) * (1 - smoothstep(0.1, 0.2, open));
    hung.rotation.x = Math.sin(open * 21) * 0.16 * smoothstep(0.02, 0.12, open) * (1 - open) ** 1.4;
    wide.value = smoothstep(0.1, 0.75, open);
    crack.visible = open < 0.08;
  };
}

export function endWall(mats: Materials, g: Group, width: number, height: number): void {
  const trim = mats.wood(PALETTE.mahogany);
  add(g, rbox(width, height, 0.022, 0.004), mats.wood(PALETTE.walnut), { x: width / 2, y: height / 2, z: -0.013 });
  add(g, rbox(width, 0.16, 0.04, 0.012), trim, { x: width / 2, y: 0.08, z: 0.02, cast: false });
  add(g, rbox(width, 0.06, 0.055, 0.014), trim, { x: width / 2, y: 0.985, z: 0.0275, cast: false });
  panel(mats, g, 0.09, width - 0.09, 0.23, () => 0.89); panel(mats, g, 0.09, width - 0.09, 1.08, () => 2.1); panel(mats, g, 0.09, width - 0.09, 2.2, () => height - 0.12);
}

const X0 = STAIRS.second.x1, X1 = STAIRS.second.x0, Z1 = 4.0;
const ceil = (x: number): number => MID + (MID * (X1 - x)) / LONG - 0.385;
export const COUNTER = { x0: 1.98, x1: 2.86, z0: 3.07, z1: 3.33, y: 0.83 };

export function shopInside(mats: Materials, g: Group): void {
  const teal = mats.wood(0x1d3a3a, 0.4), dark = mats.wood(PALETTE.walnut, 0.8), red = mats.wood(PALETTE.mahogany, 0.9), { brass } = mats;
  const back = slab([[X0 + 0.02, 0], [X1, 0], [X1, ceil(X1)], [X0 + 0.02, ceil(X0)]], 0.012); add(g, back, teal, { z: Z1 - 0.034, cast: false });
  for (let x = X0 + 0.16; x < X1; x += 0.14) add(g, rbox(0.006, ceil(x) - 0.02, 0.008, 0.002), dark, { x, y: ceil(x) / 2, z: Z1 - 0.036, cast: false });
  add(g, new BoxGeometry(0.012, 1.5, 1), teal, { x: X1 - 0.01, y: 0.75, z: 3.5, cast: false });
  const long = Math.hypot(LONG, MID), roof = add(g, worldUV(new BoxGeometry(long, 0.02, 0.945)), mats.plaster, { x: (X0 + X1) / 2, y: (ceil(X0) + ceil(X1)) / 2, z: 3.5275, rz: -Math.atan2(MID, LONG) }); roof.castShadow = false;
  const { x0, x1, z0, z1, y } = COUNTER, w = x1 - x0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  add(g, rbox(w - 0.04, y - 0.03, z1 - z0 - 0.05, 0.006), dark, { x: cx, y: (y - 0.03) / 2, z: cz + 0.01 });
  add(g, rbox(w, 0.032, z1 - z0, 0.01), red, { x: cx, y: y - 0.016, z: cz });
  for (let i = 0; i < 2; i++) { const px = x0 + 0.04 + (w - 0.08) * (i + 0.5) / 2; add(g, rbox(0.34, 0.56, 0.014, 0.008), red, { x: px, y: 0.42, z: z0 + 0.03, cast: false }); add(g, rbox(0.27, 0.49, 0.014, 0.01), dark, { x: px, y: 0.42, z: z0 + 0.024, cast: false }); }
  add(g, new CylinderGeometry(0.008, 0.008, w - 0.06, 10), brass, { x: cx, y: 0.09, z: z0 - 0.0, rz: Math.PI / 2, cast: false });
  const tray = turned([[0, 0.002], [0.05, 0.002], [0.062, 0.01], [0.066, 0.01], [0.054, 0], [0, 0]], 32); add(g, tray, brass, { x: 2.2, y, z: 3.17 });
  add(g, new CylinderGeometry(0.008, 0.008, 0.66, 10), brass, { x: 1.27, y: 1.66, z: 3.72, rz: Math.PI / 2 });
  add(g, rbox(0.86, 0.022, 0.2, 0.005), red, { x: 2.27, y: 1.63, z: 3.88 });
  for (const x of [1.92, 2.62]) add(g, rbox(0.016, 0.1, 0.14, 0.004), brass, { x, y: 1.57, z: 3.9, cast: false });
  const st = turned([[0, 0], [0.16, 0], [0.17, 0.012], [0.165, 0.03], [0.05, 0.045], [0.022, 0.07], [0.016, 0.12], [0.016, 1.0], [0, 1.0]], 32); add(g, st, dark, { x: FORM.x, z: FORM.z });
  add(g, new CylinderGeometry(0.0045, 0.0045, 0.34, 8), brass, { x: LAMP.x, y: LAMP.y + 0.23, z: LAMP.z, cast: false });
  add(g, turned([[0.02, 0.075], [0.05, 0.06], [0.1, 0.01], [0.105, 0], [0.098, 0], [0.046, 0.054], [0.02, 0.068]], 32), brass, { x: LAMP.x, y: LAMP.y, z: LAMP.z, cast: false });
  add(g, new SphereGeometry(0.028, 16, 12), mats.glow(0xffc070, 2.4), { x: LAMP.x, y: LAMP.y + 0.012, z: LAMP.z, cast: false, receive: false });
}
