import { BoxGeometry, CylinderGeometry, ExtrudeGeometry, Group, MeshPhysicalMaterial, MeshStandardMaterial, Path, PlaneGeometry, RepeatWrapping, Shape, SphereGeometry, TorusGeometry, type BufferGeometry } from 'three';
import { add, frame, mould, rbox, turned, worldUV, type Place } from '../../render/geometry';
import type { Materials } from '../../render/materials/library';
import { PALETTE, type Prop } from '../prop';
import { drawn, SERIF } from './signs';

const { PI, sin, cos, sqrt } = Math;
export const MACHINE = { w: 0.44, d: 0.36, base: 0.8, shoulder: 0.585, h: 0.79, stand: 0.5, wide: 0.72, seat: { z: 0.84, h: 0.5 }, reel: { r: 0.14, wide: 0.074, apart: 0.084, y: 0.308, tall: 0.125 }, card: { y: 0.178, w: 0.31, h: 0.09 }, awards: { y: 0.482, w: 0.352, h: 0.178 }, cup: { y: 0.03, z: 0.405 }, lever: { x: 0.288, y: 0.28, z: 0.3, long: 0.23 }, moon: 0.692, tube: { x: 0.186, w: 0.044, h: 0.126 } } as const;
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

export function bandit(mats: Materials, nth = 0): Prop {
  const g = new Group(), { brass, iron } = mats, oak = mats.wood(PALETTE.mahogany, 0.9), { base, reel, shoulder, h: H, tube } = MACHINE;
  const put = (geometry: BufferGeometry, material: Parameters<typeof add>[2], at: Place = {}, on = g): void => { add(on, geometry, material, { cast: false, ...at }); };
  const relief = casting(), nickel = new MeshStandardMaterial({ color: 0xd6cfc0, metalness: 0.72, roughness: 0.34, envMapIntensity: 3 }), cast = new MeshStandardMaterial({ map: relief, bumpMap: relief, bumpScale: 2.2, color: 0xe4ddcd, metalness: 0.62, roughness: 0.4, envMapIntensity: 3 }), [sunburst, panel] = nth ? [0x0c4630, 0x12264e] : [0x12264e, 0x5c1020], enamel = new MeshPhysicalMaterial({ color: sunburst, roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.08, envMapIntensity: 1.8 }), wine = new MeshPhysicalMaterial({ color: panel, roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.08, envMapIntensity: 1.8 });

  const S = MACHINE.stand, W = MACHINE.wide, top = base - 0.03, leg = (y: number): [number, number][] => [[0, 0], [0.013, 0], [0.019, 0.012], [0.014, 0.03], [0.012, 0.05], [0.017, y * 0.35], [0.022, y * 0.62], [0.02, y * 0.7], [0.028, y * 0.715], [0.02, y * 0.735], [0.027, y * 0.76], [0.027, y], [0, y]];
  put(rbox(W, 0.03, S, 0.008), oak, { y: base - 0.015, z: S / 2, cast: true });
  put(mould(W - 0.05, S - 0.05, [[0, 0], [0.006, 0.006], [0.01, 0.014], [0.018, 0.02]]), oak, { y: top - 0.02, z: S / 2 });
  for (const s of [-1, 1]) {
    for (const z of [0.05, S - 0.05]) { put(turned(leg(top), 24), oak, { x: s * (W / 2 - 0.05), z, cast: true }); put(rbox(0.056, 0.1, 0.056, 0.004), oak, { x: s * (W / 2 - 0.05), y: top - 0.05, z, cast: true }); put(turned([[0, 0], [0.022, 0], [0.023, 0.02], [0.0165, 0.032], [0, 0.032]], 20), brass, { x: s * (W / 2 - 0.05), z }); }
    put(rbox(0.018, 0.085, S - 0.12, 0.003), oak, { x: s * (W / 2 - 0.045), y: top - 0.045, z: S / 2, cast: true });
    put(rbox(0.014, 0.02, S - 0.12, 0.004), oak, { x: s * (W / 2 - 0.05), y: 0.2, z: S / 2, cast: true });
  }
  put(rbox(W - 0.12, 0.085, 0.018, 0.003), oak, { y: top - 0.045, z: 0.045, cast: true });
  put(rbox(W - 0.12, 0.034, 0.016, 0.003), oak, { y: top - 0.018, z: S - 0.045, cast: true });
  put(new CylinderGeometry(0.011, 0.011, W - 0.1, 16).rotateZ(PI / 2), brass, { y: 0.2, z: 0.17, cast: true });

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
  for (const s of [-1, 1]) hole(s * tube.x, reel.y, tube.w - 0.001, tube.h - 0.001);
  hole(0, 0.072, 0.13, 0.062);
  put(worldUV(new ExtrudeGeometry(face, { depth: 0.014, bevelEnabled: true, bevelSize: 0.002, bevelThickness: 0.002, bevelSegments: 2 }), 0.11), cast, { z: F - 0.018, cast: true }, m);
  put(new BoxGeometry(0.15, 0.08, 0.004), iron, { y: 0.075, z: F - 0.045 }, m);

  for (const i of [-1, 0, 1]) put(frame(reel.wide, reel.tall, [[0.0045, 0], [0.0045, 0.005], [0.001, 0.007], [-0.002, 0.002], [-0.002, -0.01]]), brass, { x: i * reel.apart, y: reel.y, z: F - 0.002 }, m);
  for (const i of [-1.5, -0.5, 0.5, 1.5]) put(new BoxGeometry(0.006, reel.r * 2 + 0.02, reel.r * 2), iron, { x: i * reel.apart, y: reel.y, z: F - 0.02 - reel.r }, m);
  for (const s of [-1, 1]) {
    put(new CylinderGeometry(0.0001, 0.011, 0.024, 3).rotateX(PI / 2).rotateZ((s * PI) / 2).scale(1, 1, 0.4), brass, { x: s * 0.142, y: reel.y, z: F + 0.002 }, m);
    put(new PlaneGeometry(tube.w, tube.h), iron, { x: s * tube.x, y: reel.y, z: F - 0.034 }, m); put(frame(tube.w, tube.h, [[0.004, 0], [0.004, 0.004], [0, 0.005], [-0.001, 0.001], [-0.001, -0.012]]), brass, { x: s * tube.x, y: reel.y, z: F }, m);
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
  const { lever } = MACHINE;
  put(turned([[0, 0], [0.05, 0], [0.05, 0.006], [0.036, 0.014], [0.029, 0.034], [0.026, 0.056], [0.031, 0.06], [0.031, 0.066], [0, 0.066]], 28).rotateZ(-PI / 2), nickel, { x: HALF - 0.004, y: lever.y, z: lever.z, cast: true }, m);

  return { object: g, boxes: [{ x: 0, z: S / 2, w: W, d: S, h: 1.6 }], seats: [] };
}


export function banditSeat(mats: Materials): Prop {
  const g = new Group(), { brass } = mats, oak = mats.wood(PALETTE.mahogany, 0.9), hide = mats.leather(PALETTE.oxblood), H = MACHINE.seat.h;
  add(g, turned([[0, 0], [0.185, 0], [0.19, 0.008], [0.182, 0.018], [0.11, 0.034], [0.05, 0.05], [0.034, 0.085], [0.026, 0.12], [0.03, 0.2], [0.042, 0.235], [0.03, 0.255], [0.024, 0.3], [0.024, H - 0.1], [0.06, H - 0.085], [0.14, H - 0.08], [0.15, H - 0.07], [0, H - 0.07]], 40), oak);
  add(g, turned([[0.186, 0.002], [0.194, 0.004], [0.194, 0.014], [0.186, 0.016]], 40), brass, { cast: false });
  add(g, turned([[0.031, 0.203], [0.046, 0.228], [0.046, 0.242], [0.031, 0.258]], 28), brass, { cast: false });
  add(g, turned([[0, H - 0.075], [0.17, H - 0.075], [0.184, H - 0.062], [0.19, H - 0.04], [0.184, H - 0.016], [0.16, H - 0.002], [0.1, H + 0.008], [0.03, H + 0.004], [0, H + 0.001]], 48), hide);
  for (let i = 0; i < 40; i++) { const a = (i / 40) * PI * 2; add(g, new SphereGeometry(0.0042, 8, 6), brass, { x: cos(a) * 0.183, y: H - 0.064, z: sin(a) * 0.183, cast: false }); }
  add(g, new SphereGeometry(0.011, 12, 8).scale(1, 0.45, 1), hide, { y: H + 0.004, cast: false });
  for (const s of [-1, 1]) add(g, turned([[0, 0], [0.01, 0], [0.008, 0.02], [0.011, 0.1], [0.008, 0.2], [0, 0.2]], 14), oak, { x: s * 0.13, y: H - 0.02, z: -0.145, rx: -0.16 });
  const back = new Shape(), r = 0.2, wide = 0.95;
  back.absarc(0, 0, r, -PI / 2 - wide, -PI / 2 + wide, false); back.absarc(0, 0, r - 0.022, -PI / 2 + wide, -PI / 2 - wide, true); back.closePath();
  const rail = new ExtrudeGeometry(back, { depth: 0.085, bevelEnabled: true, bevelSize: 0.007, bevelThickness: 0.007, bevelSegments: 3, curveSegments: 30 }).rotateX(-PI / 2).scale(1, 1, -1);
  add(g, worldUV(rail), hide, { y: H + 0.16, z: 0.012 });
  return { object: g, boxes: [{ x: 0, z: -0.01, w: 0.38, d: 0.4, h: H + 0.24 }], seats: [{ x: 0, y: H, z: 0.01, tail: 1, width: 0.24, front: 0.18, arm: 0, open: 0.19, from: [0.62, -0.25] }] };
}
