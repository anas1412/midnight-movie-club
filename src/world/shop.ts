import { AdditiveBlending, BoxGeometry, BufferGeometry, CanvasTexture, CircleGeometry, CatmullRomCurve3, CylinderGeometry, ExtrudeGeometry, Group, MeshBasicNodeMaterial, MeshPhysicalMaterial, MeshStandardMaterial, PlaneGeometry, Shape, SphereGeometry, SRGBColorSpace, TorusGeometry, TubeGeometry, Vector3, type Object3D } from 'three/webgpu';
import { color, exp, float, length, smoothstep as smooth, uv, vec2 } from 'three/tsl';
import { add, frame, mould, rbox, turned, worldUV } from '../render/geometry';
import type { Materials } from '../render/materials/library';
import { PALETTE } from './prop';
import { wall } from './room';
import type { Box } from './colliders';
import { GAMES, GROUND_FLOOR, HALL, PARTITION, UP } from './layout';

export const NOOK_END = { x: -3.63, z: 3.72 };
export const KEEPER = { x: 0, y: 0.11, z: -0.38, yaw: Math.PI };
export const COUNTER = { deep: 0.98, y: 0.83 }, FORM = { x: -0.58, z: -1.32 }, RAIL = { y: 0.57 };
const CASE = 0.6;
export const SMALL = { coins: { x: 0.24, z: -0.88 }, notice: { x: 0.4, z: -0.82 }, ledger: { x: 0, z: -0.87 } };
export const SHOP_LAMP = { x: NOOK_END.x, y: 1.72, z: NOOK_END.z - 1.2, color: 0xffc480, power: 2.4, reach: 4.5 };
export const SHOP = { x: NOOK_END.x, half: 0.82, stand: { x: NOOK_END.x, z: 1.46 }, near: 1.25, top: { x: NOOK_END.x, y: 0.95, z: NOOK_END.z - COUNTER.deep } };
export const SHOP_BOXES: Box[] = [
  { minX: GROUND_FLOOR.x0 - 0.05, maxX: HALL.x0 - PARTITION + 0.05, minZ: NOOK_END.z - COUNTER.deep, maxZ: GROUND_FLOOR.z1 + 0.05, height: 2.6 },
  { minX: NOOK_END.x + FORM.x - 0.24, maxX: NOOK_END.x + FORM.x + 0.24, minZ: NOOK_END.z + FORM.z - 0.24, maxZ: NOOK_END.z + FORM.z + 0.24, height: 1.2 },
];
export const atCounter = ({ x, z }: { x: number; z: number }): boolean => Math.abs(x - SHOP.x) < SHOP.half + 0.1 && z > SHOP.near;
export const shopInSight = ({ x, y, z }: { x: number; y: number; z: number }): boolean => y < UP && x > GROUND_FLOOR.x0 && z > GAMES.z1 && z < GROUND_FLOOR.z1 && (x < HALL.x0 - PARTITION || (z < HALL.z0 && x < 0));

type P = [number, number];
const wire = (pts: Vector3[], r: number, n = 10): TubeGeometry => new TubeGeometry(new CatmullRomCurve3(pts), n, r, 6);
const rod = (a: Vector3, b: Vector3, r: number): BufferGeometry => { const o = new Group(); o.position.copy(a).lerp(b, 0.5); o.lookAt(b); o.updateMatrix(); return new CylinderGeometry(r, r, a.distanceTo(b), 10).rotateX(Math.PI / 2).applyMatrix4(o.matrix); };
const live = <T extends Object3D>(o: T): T => { o.userData.dynamic = true; return o; };

function reach(poly: P[], c: P, a: number): number {
  let best = Infinity; const dx = Math.cos(a), dy = Math.sin(a);
  poly.forEach(([x, y], i) => {
    const [u, v] = poly[(i + 1) % poly.length], ex = u - x, ey = v - y, det = ex * dy - ey * dx;
    if (Math.abs(det) < 1e-9) return;
    const t = (ex * (y - c[1]) - ey * (x - c[0])) / det, s = (dx * (y - c[1]) - dy * (x - c[0])) / det;
    if (t > 1e-3 && s >= -1e-4 && s <= 1.0001) best = Math.min(best, t);
  });
  return best;
}
function web(mats: Materials, g: Group, poly: P[], c: P, angles: number[], rings: number[], z: number, r: number): void {
  const sag = 0.1;
  const long = angles.map((a) => reach(poly, c, a)), at = (i: number, d: number): Vector3 => new Vector3(c[0] + Math.cos(angles[i]) * d, c[1] + Math.sin(angles[i]) * d, z);
  angles.forEach((_, i) => { if (long[i] < 50) add(g, rod(at(i, 0.012), at(i, long[i]), r), mats.brass, { cast: false }); });
  for (const ring of rings) for (let i = 0; i < angles.length; i++) {
    const j = (i + 1) % angles.length, a = Math.min(ring, long[i]), b = Math.min(ring, long[j]);
    if (a >= long[i] - 0.01 && b >= long[j] - 0.01) continue;
    const p = at(i, a), q = at(j, b), m = p.clone().lerp(q, 0.5), home = new Vector3(c[0], c[1], z);
    m.lerp(home, sag);
    add(g, wire([p, p.clone().lerp(q, 0.25).lerp(home, sag * 0.72), m, p.clone().lerp(q, 0.75).lerp(home, sag * 0.72), q], r * 0.72, 12), mats.brass, { cast: false });
  }
}

const halo = (tint: number, power: number): MeshBasicNodeMaterial => {
  const m = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending });
  const d = length(vec2(uv().x.sub(0.5).mul(2), uv().y.sub(0.5).mul(2)));
  m.colorNode = color(tint).mul(exp(d.mul(d).mul(-2.6))).mul(smooth(float(1), float(0.6), d)).mul(power);
  return m;
};

const pane = (tint: number): MeshBasicNodeMaterial => {
  const m = new MeshBasicNodeMaterial(), d = length(uv().sub(0.5)).mul(2);
  m.colorNode = color(tint).mul(float(1).sub(d.mul(d).mul(0.68)));
  return m;
};

const SPRING = 1.76, INNER = 0.42, OUTER = 0.56, LEG = 0.49, FRONT = -0.6, WING = { from: LEG, to: 0.86, under: 1.9, top: 2.08 };

function lettering(text: string, r: number, tall: number): Group {
  const w = r * 2 + tall * 2, h = r + tall, c = document.createElement('canvas'), g = c.getContext('2d')!, k = 1600, W = (c.width = Math.round(w * k)), H = (c.height = Math.round(h * k));
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `italic 700 ${Math.round(tall * k)}px Georgia, "Times New Roman", serif`; g.fillStyle = '#f1cf83';
  const wide = [...text].map((l) => g.measureText(l).width / k), all = wide.reduce((a, b) => a + b, 0);
  let a = -all / 2 / r;
  [...text].forEach((l, i) => {
    a += wide[i] / 2 / r;
    g.save(); g.translate(W / 2 + Math.sin(a) * r * k, H - Math.cos(a) * r * k); g.rotate(a); g.fillText(l, 0, 0); g.restore();
    a += wide[i] / 2 / r;
  });
  const map = new CanvasTexture(c), out = live(new Group()); map.colorSpace = SRGBColorSpace; map.anisotropy = 8;
  add(out, new PlaneGeometry(w, h).translate(0, h / 2, 0).rotateY(Math.PI), new MeshStandardMaterial({ map, transparent: true, roughness: 0.35, metalness: 0.35, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.5 }), { cast: false, receive: false });
  return out;
}

const arc = (r: number, from: number, to: number, n = 40): P[] => Array.from({ length: n + 1 }, (_, i) => { const a = from + ((to - from) * i) / n; return [Math.cos(a) * r, SPRING + Math.sin(a) * r]; });
const cutOut = (outline: P[], deep: number): BufferGeometry => { const s = new Shape(); outline.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y))); s.closePath(); return worldUV(new ExtrudeGeometry(s, { depth: deep, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.004, bevelOffset: -0.004, bevelSegments: 2 })); };

const RAISED = [[0.014, 0], [0.014, 0.007], [0.007, 0.012], [0, 0.005], [0, -0.004]] as [number, number][];
const CORNICE = [[0, -0.045], [0.006, -0.03], [0.012, -0.024], [0.014, 0], [0.022, 0.012], [0.036, 0.03], [0.056, 0.044], [0.062, 0.05], [0.062, 0.066], [-0.05, 0.066]] as [number, number][];

function cupboard(mats: Materials, g: Group, x0: number, x1: number, z: number, doors: number): void {
  const wood = mats.wood(PALETTE.walnut, 0.8), trim = mats.wood(PALETTE.mahogany, 0.8), { brass } = mats, clear = new MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: 0.03, roughness: 0.04, envMapIntensity: 1.6, depthWrite: false });
  const x = (x0 + x1) / 2, w = x1 - x0, deep = FRONT - z, mid = z + deep / 2, floor = CASE - 0.02, top = COUNTER.y;
  add(g, rbox(w, floor, deep, 0.004), wood, { x, y: floor / 2, z: mid });
  add(g, rbox(w + 0.004, 0.16, deep + 0.03, 0.01), trim, { x, y: 0.08, z: mid - 0.012 });
  const each = (w - 0.03) / doors;
  for (let i = 0; i < doors; i++) {
    const at = x0 + 0.015 + each * (i + 0.5), h = floor - 0.21, y = 0.185 + h / 2;
    add(g, rbox(each - 0.012, h, 0.016, 0.003), wood, { x: at, y, z: z - 0.004 });
    add(g, frame(each - 0.14, h - 0.12, RAISED).rotateY(Math.PI), wood, { x: at, y, z: z - 0.012, cast: false });
    add(g, rbox(each - 0.18, h - 0.16, 0.009, 0.0045), wood, { x: at, y, z: z - 0.012, cast: false });
    add(g, turned([[0, 0], [0.007, 0], [0.006, 0.01], [0.014, 0.018], [0.013, 0.026], [0, 0.03]], 12), brass, { x: at + (doors > 1 ? (i ? -1 : 1) : -Math.sign(x)) * (each / 2 - 0.035), y: y + 0.03, z: z - 0.011, rx: -Math.PI / 2, cast: false });
  }
  add(g, rbox(w + 0.004, 0.022, deep + 0.016, 0.006), trim, { x, y: floor + 0.004, z: mid - 0.006, cast: false });
  add(g, rbox(w - 0.02, 0.012, deep - 0.02, 0.004), mats.felt(PALETTE.green), { x, y: CASE - 0.004, z: mid, cast: false });
  add(g, rbox(w, top - CASE - 0.02, 0.014, 0.003), wood, { x, y: (top + CASE) / 2 - 0.01, z: FRONT - 0.007, cast: false });
  for (const at of [x0 + 0.008, x1 - 0.008]) add(g, rbox(0.014, top - CASE - 0.01, 0.014, 0.003), brass, { x: at, y: (top + CASE) / 2 - 0.01, z: z + 0.008, cast: false });
  for (const [dz, wide] of [[z + 0.012, 0.036], [FRONT - 0.03, 0.06]]) add(g, rbox(w + 0.006, 0.024, wide, 0.006), trim, { x, y: top - 0.012, z: dz });
  for (const at of [x0 + 0.015, x1 - 0.015]) add(g, rbox(0.03, 0.024, deep, 0.006), trim, { x: at, y: top - 0.012, z: mid });
  add(g, new BoxGeometry(w - 0.06, 0.006, 0.01), mats.glow(0xffc684, 1.3), { x, y: top - 0.028, z: z + 0.024, cast: false, receive: false });
  for (const pane of [new BoxGeometry(w - 0.03, top - CASE - 0.024, 0.003).translate(x, (top + CASE) / 2 - 0.012, z + 0.006), new BoxGeometry(w - 0.05, 0.004, deep - 0.05).translate(x, top - 0.004, mid)]) live(add(g, pane, clear, { cast: false, receive: false }));
}

export const HATS_AT = [{ x: -0.665, y: CASE + 0.003, z: -0.75 }, { x: 0.02, y: CASE + 0.003, z: -0.79 }, { x: 0.665, y: CASE + 0.003, z: -0.75 }];
export const HUNG_AT = [{ x: -0.67, z: -0.38, turn: 0.2 }, { x: 0.77, z: -0.2, turn: 0 }, { x: -0.76, z: -0.18, turn: 0.2 }, { x: 0.67, z: -0.4, turn: 0.2 }];

export function buildShop(mats: Materials, g: Group): void {
  const { brass } = mats, all = new Group(); g.add(all); all.position.set(NOOK_END.x, 0, NOOK_END.z);
  const wood = mats.wood(PALETTE.walnut, 0.8), shade = mats.glow(0xe9b878, 0.95);
  const back = wall(mats, 1.76, undefined, HALL.height); back.rotation.y = Math.PI; back.position.z = 0.03; all.add(back);
  live(add(all, new PlaneGeometry(1.5, 1.5).rotateY(Math.PI), halo(0xffa040, 0.24), { y: 1.36, z: -0.03, cast: false, receive: false }));

  cupboard(mats, all, -0.47, 0.47, -COUNTER.deep + 0.02, 2);
  for (const s of [-1, 1]) {
    const mid = s * (WING.from + WING.to) / 2, wide = WING.to - WING.from;
    cupboard(mats, all, Math.min(s * 0.47, s * 0.86), Math.max(s * 0.47, s * 0.86), -COUNTER.deep + 0.09, 1);
    add(all, rbox(wide, WING.top, 0.012, 0.003), mats.felt(PALETTE.green), { x: mid, y: WING.top / 2, z: -0.075, cast: false });
    add(all, rbox(0.022, WING.top, -FRONT - 0.03, 0.003), wood, { x: s * (LEG - 0.011), y: WING.top / 2, z: FRONT / 2 - 0.015 });
    add(all, rbox(0.022, WING.top, -FRONT - 0.03, 0.003), wood, { x: s * (WING.to - 0.03), y: WING.top / 2, z: FRONT / 2 - 0.015, cast: false });
    add(all, rbox(0.045, WING.top - COUNTER.y, 0.05, 0.004), wood, { x: s * (WING.to - 0.02), y: (WING.top + COUNTER.y) / 2, z: FRONT - 0.02 });
    add(all, rbox(wide, WING.top - WING.under, 0.05, 0.004), wood, { x: mid, y: (WING.top + WING.under) / 2, z: FRONT - 0.02 });
    add(all, frame(wide - 0.12, WING.top - WING.under - 0.09, RAISED).rotateY(Math.PI), wood, { x: mid + s * 0.012, y: (WING.top + WING.under) / 2 - 0.012, z: FRONT - 0.044, cast: false });
    add(all, rbox(wide, 0.03, -FRONT, 0.004), wood, { x: mid, y: WING.top + 0.01, z: FRONT / 2 - 0.02 });
    add(all, mould(0.28, -FRONT, CORNICE.map(([o, y]) => [o, WING.top + y])), wood, { x: s * 0.7, z: FRONT / 2 - 0.045 });
    add(all, new BoxGeometry(wide - 0.08, 0.008, 0.014), mats.glow(0xffc684, 1.3), { x: mid, y: WING.under + 0.006, z: FRONT + 0.03, cast: false, receive: false });
    add(all, new CylinderGeometry(0.007, 0.007, wide - 0.04, 10), brass, { x: mid, y: 1.68, z: -0.3, rz: Math.PI / 2 });
    for (const dx of [-0.017, 0, 0.017]) add(all, turned([[0.0075, COUNTER.y + 0.1], [0.0075, SPRING - 0.1]], 8), wood, { x: s * 0.455 + dx, z: FRONT - 0.081, cast: false });
    add(all, rbox(0.084, 0.09, 0.1, 0.005), wood, { x: s * 0.455, y: COUNTER.y + 0.045, z: FRONT - 0.04 });
    add(all, rbox(0.17, 0.05, 0.11, 0.008), wood, { x: s * 0.485, y: SPRING - 0.03, z: FRONT - 0.045 });
    add(all, rbox(0.18, 0.014, 0.12, 0.004), brass, { x: s * 0.485, y: SPRING - 0.062, z: FRONT - 0.045, cast: false });
    const lamp = new Group(); lamp.position.set(s * 0.455, 1.42, FRONT - 0.09); all.add(lamp);
    add(lamp, turned([[0, 0], [0.03, 0], [0.033, 0.008], [0.02, 0.016], [0, 0.018]], 20), brass, { rx: -Math.PI / 2, cast: false });
    add(lamp, wire([new Vector3(0, 0, 0), new Vector3(0, -0.03, -0.05), new Vector3(0, -0.02, -0.095), new Vector3(0, 0.04, -0.1)], 0.005, 14), brass, { cast: false });
    add(lamp, new CylinderGeometry(0.012, 0.017, 0.04, 12), brass, { y: 0.05, z: -0.1, cast: false });
    add(lamp, new CylinderGeometry(0.036, 0.062, 0.085, 24, 1, true), shade, { y: 0.115, z: -0.1, cast: false, receive: false });
    add(lamp, new CylinderGeometry(0.0625, 0.0625, 0.006, 24, 1, true), mats.velvet(PALETTE.oxblood), { y: 0.074, z: -0.1, cast: false });
    const boxes: [number, number, number, number][] = s < 0 ? [[0.14, 0.14, PALETTE.green, -0.7], [0.105, 0.1, PALETTE.cream, -0.68]] : [[0.13, 0.17, PALETTE.oxblood, 0.7]];
    let y = WING.top + 0.066;
    for (const [r, h, tint, x] of boxes) {
      add(all, new CylinderGeometry(r, r, h, 40), mats.felt(tint), { x, y: y + h / 2, z: -0.45 });
      add(all, turned([[0, h - 0.035], [r + 0.006, h - 0.035], [r + 0.006, h + 0.002], [r, h + 0.006], [0, h + 0.006]], 40), mats.felt(tint), { x, y, z: -0.45 });
      add(all, new CylinderGeometry(r + 0.007, r + 0.007, 0.012, 40, 1, true), brass, { x, y: y + h - 0.018, z: -0.45, cast: false });
      y += h + 0.006;
    }
  }

  const flank: P[] = [[OUTER, SPRING - 0.06], [LEG, SPRING - 0.06], [LEG, COUNTER.y]], mirror = (pts: P[]): P[] => pts.map(([x, y]): P => [-x, y]).reverse();
  add(all, cutOut([...mirror(flank), ...arc(OUTER, Math.PI, 0), ...flank, [INNER, COUNTER.y], ...arc(INNER, 0, Math.PI), [-INNER, COUNTER.y]], 0.07), wood, { z: FRONT - 0.075 });
  for (const [r, thick] of [[INNER + 0.012, 0.006], [OUTER - 0.012, 0.006]]) add(all, new TorusGeometry(r, thick, 8, 64, Math.PI), brass, { y: SPRING, z: FRONT - 0.079, cast: false });
  const name = lettering('The Spider & the Fly', (INNER + OUTER) / 2 - 0.002, 0.092); name.position.set(0, SPRING, FRONT - 0.082); all.add(name);
  add(all, rbox(INNER * 2 + 0.02, 0.05, 0.06, 0.008), wood, { y: SPRING - 0.025, z: FRONT - 0.04 });
  add(all, rbox(INNER * 2 + 0.02, 0.01, 0.066, 0.003), brass, { y: SPRING - 0.052, z: FRONT - 0.04, cast: false });
  const SECTORS = 9;
  const panes = [pane(0xf0a548), pane(0xc4591c)];
  for (let i = 0; i < SECTORS; i++) live(add(all, new CircleGeometry(INNER, 6, (i / SECTORS) * Math.PI, Math.PI / SECTORS).rotateY(Math.PI), panes[i % 2], { y: SPRING, z: FRONT - 0.03, cast: false, receive: false }));
  web(mats, all, arc(INNER, 0, Math.PI, 36), [0, SPRING + 0.001], Array.from({ length: SECTORS + 1 }, (_, i) => (i / SECTORS) * Math.PI), [0.08, 0.14, 0.205, 0.275, 0.35], FRONT - 0.036, 0.004);

  const thread = 0.2, drop = live(new Group()); drop.position.set(0.3, SPRING - 0.05, FRONT - 0.05); all.add(drop);
  add(drop, new CylinderGeometry(0.0013, 0.0013, thread, 6), brass, { y: -thread / 2, cast: false }); add(drop, new SphereGeometry(0.02, 20, 16).scale(1, 1.25, 0.9), brass, { y: -thread }); add(drop, new SphereGeometry(0.012, 16, 12), brass, { y: -thread - 0.032 });
  for (const s of [1, -1]) for (let i = 0; i < 4; i++) { const q = 0.7 - i * 0.45; add(drop, wire([[0, -thread - 0.016, 0], [s * 0.028, -thread - 0.016 + q * 0.042, 0.003], [s * 0.047, -thread - 0.025 + q * 0.075, 0], [s * 0.05, -thread - 0.042 + q * 0.11, -0.003]].map((p) => new Vector3(p[0], p[1], p[2])), 0.0022, 12), brass, { cast: false }); }
  const { x, z } = FORM;
  add(all, turned([[0, 0], [0.25, 0], [0.26, 0.01], [0.26, 0.05], [0.25, 0.06], [0, 0.06]], 48), wood, { x, z }); add(all, new TorusGeometry(0.259, 0.006, 8, 64).rotateX(Math.PI / 2), brass, { x, y: 0.045, z, cast: false });
  add(all, turned([[0, 0.06], [0.1, 0.06], [0.04, 0.08], [0.012, 0.12], [0.012, 1.0], [0, 1.0]], 32), brass, { x, z });
}
