import { BoxGeometry, CylinderGeometry, ExtrudeGeometry, Group, MeshPhysicalMaterial, MeshStandardMaterial, Path, PlaneGeometry, RepeatWrapping, Shape, SphereGeometry, TorusGeometry, type BufferGeometry } from 'three';
import { add, frame, mould, rbox, turned, worldUV, type Place } from '../../render/geometry';
import type { Materials } from '../../render/materials/library';
import { PALETTE, type Prop } from '../prop';
import { drawn, SERIF } from './signs';

const { PI, sin, cos, sqrt } = Math;
export const MACHINE = { w: 0.44, d: 0.36, base: 0.74, shoulder: 0.585, h: 0.79, stand: 0.52, reel: { r: 0.14, wide: 0.074, apart: 0.084, y: 0.308, tall: 0.125 }, card: { y: 0.178, w: 0.31, h: 0.09 }, awards: { y: 0.482, w: 0.352, h: 0.178 }, cup: { y: 0.03, z: 0.405 }, lever: { x: 0.262, y: 0.35, z: 0.25, long: 0.27 }, moon: 0.692 } as const;
const HALF = MACHINE.w / 2, F = MACHINE.d;

const nameplate = () => drawn(1200, 170, (g, W, H) => {
  const leaf = g.createLinearGradient(0, H * 0.2, 0, H * 0.8);
  leaf.addColorStop(0, '#f6e0a0'); leaf.addColorStop(0.5, '#c0923c'); leaf.addColorStop(0.55, '#e8c777'); leaf.addColorStop(1, '#a67a2b');
  g.fillStyle = '#4c0d18'; g.fillRect(0, 0, W, H); g.strokeStyle = leaf; g.lineWidth = 6; g.strokeRect(12, 12, W - 24, H - 24);
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `700 98px ${SERIF}`;
  const text = [...'MIDNIGHT BELL'], gap = 80; text.forEach((c, i) => { const x = W / 2 + (i - (text.length - 1) / 2) * gap; g.fillStyle = '#1c0408'; g.fillText(c, x + 4, H * 0.54 + 4); g.fillStyle = leaf; g.fillText(c, x, H * 0.54); });
});

const casting = () => {
  const map = drawn(512, 512, (g, W, H) => {
    g.fillStyle = '#b9b2a1'; g.fillRect(0, 0, W, H);
    const scroll = (x: number, y: number, r: number, turn: number, way: number): void => { g.beginPath(); for (let k = 0; k <= 40; k++) { const t = k / 40, a = turn + way * t * PI * 2.6, d = r * (1 - t * 0.86); g.lineTo(x + cos(a) * d, y + sin(a) * d); } g.stroke(); };
    for (const [paint, wide, off] of [['#6a6456', 15, 4], ['#ddd6c5', 9, 0], ['#fffaf0', 3, -2]] as const) {
      g.strokeStyle = g.fillStyle = paint; g.lineWidth = wide; g.lineCap = 'round';
      for (const x of [0, 256, 512]) for (const y of [0, 256, 512]) { for (let q = 0; q < 4; q++) { const a = (q * PI) / 2 + PI / 4; scroll(x + cos(a) * 88 + off, y + sin(a) * 88 + off, 46, a + PI, q % 2 ? 1 : -1); } g.beginPath(); g.arc(x + off, y + off, wide * 1.3, 0, PI * 2); g.fill(); for (let q = 0; q < 4; q++) { const a = (q * PI) / 2; g.beginPath(); g.ellipse(x + cos(a) * 56 + off, y + sin(a) * 56 + off, 26, wide * 0.6, a, 0, PI * 2); g.fill(); } }
    }
  });
  map.wrapS = map.wrapT = RepeatWrapping;
  return map;
};

export function bandit(mats: Materials): Prop {
  const g = new Group(), { brass, iron } = mats, oak = mats.wood(PALETTE.mahogany, 0.9), dark = mats.wood(PALETTE.walnut, 0.8), { base, reel, shoulder, h: H } = MACHINE;
  const put = (geometry: BufferGeometry, material: Parameters<typeof add>[2], at: Place = {}, on = g): void => { add(on, geometry, material, { cast: false, ...at }); };
  const nickel = new MeshStandardMaterial({ color: 0xd6cfc0, metalness: 0.72, roughness: 0.34, envMapIntensity: 3 }), cast = new MeshStandardMaterial({ map: casting(), color: 0xe4ddcd, metalness: 0.62, roughness: 0.4, envMapIntensity: 3 }), enamel = new MeshPhysicalMaterial({ color: 0x12264e, roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.08, envMapIntensity: 1.8 }), wine = new MeshPhysicalMaterial({ color: 0x5c1020, roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.08, envMapIntensity: 1.8 });
  const relief: [number, number][] = [[0.012, 0], [0.012, 0.014], [0.004, 0.016], [0, 0.008], [-0.008, 0.006], [-0.014, 0.002], [-0.014, 0]];

  const S = MACHINE.stand, W = 0.52, top = base - 0.03;
  put(rbox(W, top - 0.06, S - 0.06, 0.005), oak, { y: 0.03 + top / 2, z: (S - 0.06) / 2, cast: true });
  put(mould(W, S - 0.06, [[0.024, 0], [0.024, 0.08], [0.017, 0.09], [0.015, 0.1], [0.004, 0.115], [0, 0.12]]), oak, { z: (S - 0.06) / 2 });
  put(mould(W, S - 0.06, [[0, 0], [0.008, 0.01], [0.012, 0.024], [0.026, 0.042], [0.03, 0.055]]), oak, { y: top - 0.055, z: (S - 0.06) / 2 });
  put(rbox(W + 0.07, 0.03, S, 0.008), oak, { y: base - 0.015, z: S / 2, cast: true });
  const door = new Group(); door.position.set(0, 0.4, S - 0.06); g.add(door);
  put(new PlaneGeometry(0.4, 0.44), dark, { z: 0.001 }, door); put(frame(0.4, 0.44, relief), oak, {}, door); put(frame(0.28, 0.32, [[0.02, 0.001], [0, 0.011], [-0.002, 0.011]]), dark, {}, door); put(worldUV(new PlaneGeometry(0.28, 0.32)), dark, { z: 0.011 }, door);
  put(turned([[0, 0], [0.022, 0], [0.022, 0.003], [0.009, 0.006], [0.008, 0.014], [0, 0.015]], 20).rotateX(PI / 2), brass, { x: 0.165, z: 0.012 }, door);
  put(rbox(0.004, 0.011, 0.002, 0.0008), iron, { x: 0.165, y: -0.002, z: 0.0265 }, door);
  for (const s of [-1, 1]) { const side = new Group(); side.position.set((s * W) / 2, 0.4, (S - 0.06) / 2); side.rotation.y = (s * PI) / 2; g.add(side); put(new PlaneGeometry(0.34, 0.44), dark, { z: 0.001 }, side); put(frame(0.34, 0.44, relief), oak, {}, side); }
  put(rbox(W + 0.03, 0.045, 0.004, 0.001), brass, { y: 0.042, z: S - 0.034 });

  const m = new Group(); m.position.y = base; g.add(m);
  for (const s of [-1, 1]) {
    put(rbox(0.018, shoulder - 0.02, F - 0.03, 0.004), oak, { x: s * (HALF - 0.012), y: shoulder / 2, z: (F - 0.03) / 2 + 0.005, cast: true }, m);
    const side = new Group(); side.position.set(s * (HALF - 0.003), 0.3, 0.17); side.rotation.y = (s * PI) / 2; m.add(side);
    put(frame(0.24, 0.42, [[0.008, 0], [0.008, 0.004], [0.002, 0.006], [0, 0]]), nickel, {}, side);
  }
  put(rbox(MACHINE.w, 0.022, F + 0.02, 0.006), nickel, { y: 0.011, z: (F + 0.02) / 2, cast: true }, m);
  put(rbox(MACHINE.w - 0.01, 0.02, F - 0.02, 0.006), oak, { y: shoulder - 0.004, z: (F - 0.02) / 2 + 0.005, cast: true }, m);
  put(new BoxGeometry(MACHINE.w - 0.03, shoulder - 0.02, 0.01), iron, { y: shoulder / 2, z: 0.012 }, m);

  const face = new Shape(), rise = H - shoulder, R = (HALF * HALF + rise * rise) / (2 * rise), cy = H - R, a0 = Math.asin(HALF / R);
  face.moveTo(-HALF, 0.02); face.lineTo(HALF, 0.02); face.lineTo(HALF, shoulder);
  for (let i = 1; i <= 40; i++) { const a = a0 - (i / 40) * 2 * a0; face.lineTo(sin(a) * R, cy + cos(a) * R); }
  face.lineTo(-HALF, 0.02);
  const hole = (x: number, y: number, w: number, h: number): void => { const p = new Path(); p.moveTo(x - w / 2, y - h / 2); p.lineTo(x - w / 2, y + h / 2); p.lineTo(x + w / 2, y + h / 2); p.lineTo(x + w / 2, y - h / 2); p.closePath(); face.holes.push(p); };
  for (const i of [-1, 0, 1]) hole(i * reel.apart, reel.y, reel.wide - 0.002, reel.tall);
  hole(0, 0.072, 0.13, 0.062);
  put(worldUV(new ExtrudeGeometry(face, { depth: 0.014, bevelEnabled: true, bevelSize: 0.002, bevelThickness: 0.002, bevelSegments: 2 }), 0.11), cast, { z: F - 0.018, cast: true }, m);
  put(new BoxGeometry(0.15, 0.08, 0.004), iron, { y: 0.075, z: F - 0.045 }, m);

  for (const i of [-1, 0, 1]) put(frame(reel.wide, reel.tall, [[0.0045, 0], [0.0045, 0.005], [0.001, 0.007], [-0.002, 0.002], [-0.002, -0.01]]), brass, { x: i * reel.apart, y: reel.y, z: F - 0.002 }, m);
  for (const i of [-1.5, -0.5, 0.5, 1.5]) put(new BoxGeometry(0.006, reel.r * 2 + 0.02, reel.r * 2), iron, { x: i * reel.apart, y: reel.y, z: F - 0.02 - reel.r }, m);
  for (const s of [-1, 1]) {
    put(new CylinderGeometry(0.0001, 0.011, 0.024, 3).rotateX(PI / 2).rotateZ((s * PI) / 2).scale(1, 1, 0.4), brass, { x: s * 0.142, y: reel.y, z: F + 0.002 }, m);
    put(new PlaneGeometry(0.044, 0.126), enamel, { x: s * 0.186, y: reel.y, z: F + 0.0006 }, m); put(frame(0.044, 0.126, [[0.003, 0], [0.003, 0.003], [0, 0.003], [0, 0]]), brass, { x: s * 0.186, y: reel.y, z: F }, m);
    for (let k = 0; k < 5; k++) { const y = reel.y + (k - 2) * 0.023, r = k === 2 ? 0.0085 : 0.005; for (let j = 0; j < 2; j++) put(new CylinderGeometry(0.0001, r, 0.003, 4).rotateX(PI / 2).rotateZ((j * PI) / 4).scale(j ? 0.55 : 1, j ? 0.55 : 1, 1), brass, { x: s * 0.186, y, z: F + 0.0018 }, m); }
  }
  for (const [{ w, h, y }] of [[MACHINE.awards], [MACHINE.card]]) put(frame(w, h, [[0.009, 0], [0.009, 0.005], [0.004, 0.008], [0, 0.005], [0, 0.001]]), brass, { y, z: F - 0.001 }, m);
  for (const s of [-1, 1]) for (const y of [0.05, shoulder - 0.012]) put(new SphereGeometry(0.006, 10, 8).scale(1, 1, 0.6), brass, { x: s * 0.203, y, z: F }, m);
  for (const s of [-1, 1]) { put(new PlaneGeometry(0.1, 0.066), wine, { x: s * 0.137, y: 0.076, z: F + 0.0006 }, m); put(frame(0.1, 0.066, [[0.003, 0], [0.003, 0.003], [0, 0.003], [0, 0]]), brass, { x: s * 0.137, y: 0.076, z: F }, m); for (let k = 0; k < 7; k++) { const a = -PI / 2 + ((k + 0.5) / 7) * PI; put(rbox(0.0028, 0.046, 0.003, 0.0008), brass, { x: s * 0.137 + sin(a) * 0.024, y: 0.048 + cos(a) * 0.024, z: F + 0.0015, rz: -a }, m); } }

  const arc = (r: number, tube: number): BufferGeometry => new TorusGeometry(R - r, tube, 8, 60, a0 * 2).rotateZ(PI / 2 - a0);
  put(arc(0.006, 0.0055), brass, { y: cy, z: F }, m); put(arc(0.019, 0.002), brass, { y: cy, z: F }, m);
  const sky = new Shape(), r2 = R - 0.022, low = 0.632, wide = sqrt(r2 * r2 - (low - cy) ** 2), a2 = Math.asin(wide / r2);
  sky.moveTo(-wide, low); for (let i = 0; i <= 36; i++) { const a = -a2 + (i / 36) * 2 * a2; sky.lineTo(sin(a) * r2, cy + cos(a) * r2); } sky.closePath();
  put(new ExtrudeGeometry(sky, { depth: 0.001, bevelEnabled: false }), enamel, { z: F }, m);
  for (let i = 0; i < 25; i++) { const a = (i / 24 - 0.5) * PI * 1.18, from = 0.05, x = sin(a), y = cos(a), at = MACHINE.moon; let to = from; while (to < 0.2 && at + y * to > low + 0.004 && Math.hypot(x * to, at + y * to - cy) < r2 - 0.005) to += 0.002; const long = to - from; if (long > 0.012) put(new CylinderGeometry(i % 2 ? 0.0012 : 0.0028, 0.0008, long, 4), brass, { x: x * (from + long / 2), y: at + y * (from + long / 2), z: F + 0.002, rz: -a }, m); }
  put(new TorusGeometry(0.044, 0.004, 10, 44), brass, { y: MACHINE.moon, z: F + 0.003 }, m);
  put(new PlaneGeometry(0.33, 0.0468), new MeshPhysicalMaterial({ map: nameplate(), roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.05, envMapIntensity: 1.5 }), { y: 0.607, z: F + 0.0045 }, m); put(rbox(0.34, 0.056, 0.004, 0.002), brass, { y: 0.607, z: F + 0.002 }, m);

  put(turned([[0, 0], [0.05, 0], [0.07, 0.008], [0.082, 0.026], [0.085, 0.04], [0.081, 0.04], [0.077, 0.027], [0.066, 0.012], [0, 0.008]], 40).scale(1, 1, 0.62), nickel, { y: 0.0225, z: MACHINE.cup.z, cast: true }, m);
  put(rbox(0.05, 0.028, 0.02, 0.005), brass, { x: 0.13, y: shoulder + 0.012, z: 0.25 }, m); put(rbox(0.004, 0.003, 0.024, 0.001), iron, { x: 0.13, y: shoulder + 0.0255, z: 0.25 }, m);
  const { lever } = MACHINE;
  put(turned([[0, 0], [0.05, 0], [0.05, 0.006], [0.036, 0.014], [0.03, 0.034], [0, 0.036]], 28).rotateZ(-PI / 2), nickel, { x: HALF - 0.004, y: lever.y, z: lever.z, cast: true }, m);

  return { object: g, boxes: [{ x: 0, z: S / 2, w: W + 0.07, d: S, h: 1.55 }], seats: [] };
}
