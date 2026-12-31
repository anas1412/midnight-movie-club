import { BoxGeometry, CatmullRomCurve3, CircleGeometry, CylinderGeometry, DoubleSide, ExtrudeGeometry, Group, MeshPhysicalMaterial, MeshStandardMaterial, PlaneGeometry, Shape, SphereGeometry, TorusGeometry, TubeGeometry, Vector3, type BufferGeometry } from 'three';
import { MOST_FROM_ONE, MOST_LOST } from '../../../server/limits.js';
import { seeded } from '../../core/math';
import { add, frame, mould, rbox, turned, worldUV, type Place } from '../../render/geometry';
import type { Materials } from '../../render/materials/library';
import { PALETTE, type Prop } from '../prop';
import { askew, Chips } from './chips';
import { CREAM, drawn, fitted, INK, SERIF, WINE } from './signs';

export const DESK = { w: 1.35, d: 0.88, top: 1.05, grille: 0.64, window: 0.215 } as const;
export const CAGE = { x0: -0.25, x1: 0.3, deep: 0.42, floor: 0.28, stand: { x: 0, z: 0.25 } } as const;
const { PI } = Math, SPRING = 1.44, RAIL = 1.84, HEAD = 2.0;

const sign = () => drawn(1500, 210, (g, W, H) => {
  const ground = g.createLinearGradient(0, 0, 0, H);
  ground.addColorStop(0, '#0d1a14'); ground.addColorStop(1, '#07100c');
  g.fillStyle = ground; g.fillRect(0, 0, W, H);
  const leaf = g.createLinearGradient(0, H * 0.2, 0, H * 0.8);
  leaf.addColorStop(0, '#f0d68c'); leaf.addColorStop(0.5, '#b98c37'); leaf.addColorStop(0.55, '#e2bf6a'); leaf.addColorStop(1, '#a67a2b');
  g.strokeStyle = leaf; g.lineWidth = 5; g.strokeRect(20, 20, W - 40, H - 40); g.lineWidth = 2; g.strokeRect(31, 31, W - 62, H - 62);
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `700 112px ${SERIF}`;
  const letters = [...'CASHIER'], gap = 148, x0 = W / 2 - (gap * (letters.length - 1)) / 2;
  letters.forEach((c, i) => { const x = x0 + i * gap; g.fillStyle = '#6b1420'; g.fillText(c, x + 5, H * 0.53 + 5); g.fillStyle = leaf; g.fillText(c, x, H * 0.53); });
  for (const s of [-1, 1]) {
    const x = W / 2 + s * 610;
    g.beginPath(); g.moveTo(x - 38, H / 2); g.lineTo(x, H / 2 - 22); g.lineTo(x + 38, H / 2); g.lineTo(x, H / 2 + 22); g.closePath(); g.fillStyle = leaf; g.fill();
    g.fillStyle = '#07100c'; g.beginPath(); g.arc(x, H / 2, 8, 0, PI * 2); g.fill();
  }
});
const marble = () => drawn(1024, 560, (g, W, H) => {
  const r = seeded(31);
  g.fillStyle = '#14251d'; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(${20 + r() * 40},${50 + r() * 45},${40 + r() * 30},0.12)`; g.beginPath(); g.ellipse(r() * W, r() * H, 20 + r() * 90, 8 + r() * 34, r() * 3, 0, PI * 2); g.fill(); }
  for (let i = 0; i < 96; i++) {
    let x = r() * W, y = r() * H, a = -0.5 + r() * 0.7;
    g.strokeStyle = `rgba(214,222,206,${0.08 + r() * 0.34})`; g.lineWidth = 0.6 + r() * 2.2; g.beginPath(); g.moveTo(x, y);
    for (let k = 0; k < 14; k++) { a += (r() - 0.5) * 0.9; x += Math.cos(a) * 26; y += Math.sin(a) * 26; g.lineTo(x, y); }
    g.stroke();
  }
});
const terms = () => drawn(620, 860, (g, W) => {
  g.fillStyle = CREAM; g.fillRect(0, 0, W, 860);
  for (let i = 0, r = seeded(8); i < 500; i++) { g.fillStyle = `rgba(120,84,40,${r() * 0.07})`; g.fillRect(r() * W, r() * 860, 2 + r() * 14, 1 + r() * 3); }
  g.strokeStyle = WINE; g.lineWidth = 6; g.strokeRect(26, 26, W - 52, 808); g.lineWidth = 2; g.strokeRect(38, 38, W - 76, 784);
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = WINE; fitted(g, 'RULES OF THE HOUSE', W / 2, 105, 50, W - 120);
  g.fillStyle = INK; g.fillRect(W / 2 - 90, 145, 180, 3);
  const rule = (y: number, big: string, small: string): void => { fitted(g, big, W / 2, y, 54, W - 120); fitted(g, small, W / 2, y + 45, 31, W - 110, 'italic'); };
  rule(205, '1 to 3 coins a minute', 'while the door is open to everyone'); rule(330, '1 to 50 coins', 'is what a game takes'); rule(455, `${MOST_LOST} coins a day`, 'is the most you can lose'); rule(580, `${MOST_FROM_ONE} coins a day`, 'is the most you win from one guest'); rule(705, '18 or older', 'to play for coins');
});
const register = () => drawn(512, 512, (g, W, H) => {
  g.fillStyle = '#9a7430'; g.fillRect(0, 0, W, H);
  g.strokeStyle = '#4e3712'; g.lineWidth = 5;
  for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
    const cx = 64 + x * 128, cy = 64 + y * 128;
    for (let k = 0; k < 8; k++) { const a = (k / 8) * PI * 2; g.beginPath(); g.ellipse(cx + Math.cos(a) * 28, cy + Math.sin(a) * 28, 24, 9, a, 0, PI * 2); g.stroke(); }
    g.beginPath(); g.arc(cx, cy, 58, 0, PI * 2); g.stroke();
  }
  g.globalAlpha = 0.5; g.strokeStyle = '#e6c67a'; g.lineWidth = 2; for (let i = 0; i <= 4; i++) { g.strokeRect(i * 128, -5, 1, H + 10); g.strokeRect(-5, i * 128, W + 10, 1); }
});

export function cashier(mats: Materials): Prop {
  const g = new Group(), wood = mats.wood(PALETTE.mahogany, 0.9), dark = mats.wood(PALETTE.walnut, 0.7), { brass, iron, paper } = mats, { w: W, d: D, top, grille: G, window: O } = DESK, half = W / 2;
  const put = (geometry: BufferGeometry, material: Parameters<typeof add>[2], at: Place = {}, on = g): void => { add(on, geometry, material, { cast: false, ...at }); };
  const slab = new MeshPhysicalMaterial({ map: marble(), roughness: 0.16, clearcoat: 0.7, clearcoatRoughness: 0.08, envMapIntensity: 2.2 }), old = new MeshStandardMaterial({ color: 0x8c6a2e, metalness: 1, roughness: 0.48, envMapIntensity: 3 });
  const body = D - 0.1;

  put(rbox(W, 0.86, 0.05, 0.005), wood, { y: 0.54, z: body - 0.025, cast: true });
  for (const s of [-1, 1]) put(rbox(0.05, 0.86, body, 0.005), wood, { x: s * (half - 0.025), y: 0.54, z: body / 2, cast: true });
  put(rbox(W - 0.08, 0.03, body - 0.04, 0.003), dark, { y: CAGE.floor - 0.015, z: body / 2 });
  put(mould(W, body, [[0.03, 0], [0.03, 0.1], [0.022, 0.112], [0.02, 0.125], [0.006, 0.142], [0, 0.15]]), wood, { z: body / 2 });
  put(mould(W, body, [[0, 0], [0.008, 0.012], [0.012, 0.03], [0.034, 0.055], [0.04, 0.075]]), wood, { y: 0.93, z: body / 2 });
  for (let i = 0; i < 27; i++) put(rbox(0.024, 0.026, 0.02, 0.002), wood, { x: -half + 0.025 + i * 0.05, y: 0.925, z: body + 0.008 });
  const relief: [number, number][] = [[0.012, 0], [0.012, 0.014], [0.004, 0.016], [0, 0.008], [-0.008, 0.006], [-0.014, 0.002], [-0.014, 0]];
  const panel = (w: number, h: number, at: Place): void => {
    const p = new Group(); p.position.set(at.x ?? 0, at.y ?? 0, at.z ?? 0); p.rotation.y = at.ry ?? 0; g.add(p);
    put(new PlaneGeometry(w, h), dark, { z: 0.001 }, p); put(frame(w, h, relief), wood, {}, p); put(frame(w - 0.11, h - 0.11, [[0.022, 0.001], [0, 0.011], [-0.002, 0.011]]), dark, {}, p); put(worldUV(new PlaneGeometry(w - 0.11, h - 0.11)), dark, { z: 0.011 }, p);
  };
  for (const x of [-0.43, 0, 0.43]) panel(0.35, 0.62, { x, y: 0.54, z: body });
  for (const s of [-1, 1]) { panel(0.4, 0.62, { x: s * half, y: 0.54, z: body / 2, ry: (s * PI) / 2 }); for (const x of [0.215]) for (const y of [0.29, 0.79]) put(new SphereGeometry(0.008, 10, 8), brass, { x: s * x, y, z: body + 0.002 }); }
  put(rbox(W + 0.02, 0.05, 0.004, 0.001), brass, { y: 0.05, z: body + 0.032 });
  put(new CylinderGeometry(0.017, 0.017, W - 0.06, 16).rotateZ(PI / 2), brass, { y: 0.17, z: D + 0.03, cast: true });
  for (const x of [-0.5, 0, 0.5]) { put(new TubeGeometry(new CatmullRomCurve3([new Vector3(x, 0.24, body), new Vector3(x, 0.24, body + 0.05), new Vector3(x, 0.215, D + 0.025), new Vector3(x, 0.17, D + 0.03)]), 12, 0.008, 8), brass); put(new CylinderGeometry(0.022, 0.022, 0.008, 16).rotateX(PI / 2), brass, { x, y: 0.24, z: body + 0.004 }); put(new SphereGeometry(0.024, 14, 10), brass, { x, y: 0.17, z: D + 0.03 }); }
  for (const s of [-1, 1]) put(new SphereGeometry(0.024, 14, 10), brass, { x: s * (half - 0.03), y: 0.17, z: D + 0.03 });

  put(rbox(W + 0.09, 0.04, D + 0.02 - CAGE.deep, 0.016, 1.44), slab, { y: top - 0.02, z: (D + 0.02 + CAGE.deep) / 2, cast: true });
  for (const [a, b] of [[-half - 0.045, CAGE.x0], [CAGE.x1, half + 0.045]]) put(rbox(b - a, 0.04, CAGE.deep + 0.03, 0.006, 1.44), slab, { x: (a + b) / 2, y: top - 0.0205, z: CAGE.deep / 2, cast: true });

  for (const s of [-1, 1]) for (const z of [0.03, G]) {
    put(rbox(0.055, HEAD - top, 0.055, 0.004), wood, { x: s * (half - 0.028), y: (top + HEAD) / 2, z, cast: true });
    put(mould(0.055, 0.055, [[0.014, 0], [0.014, 0.05], [0.006, 0.062], [0, 0.07]]), wood, { x: s * (half - 0.028), y: top, z });
    put(mould(0.055, 0.055, [[0, 0], [0.005, 0.008], [0.014, 0.022], [0.014, 0.04]]), wood, { x: s * (half - 0.028), y: HEAD - 0.04, z });
  }
  const curb = (half - 0.055 - O) / 1, sill = top + 0.03;
  for (const s of [-1, 1]) { put(rbox(curb, 0.03, 0.045, 0.006), wood, { x: s * (O + curb / 2), y: top + 0.015, z: G }); put(rbox(0.045, 0.03, G - 0.08, 0.006), wood, { x: s * (half - 0.028), y: top + 0.015, z: G / 2 }); }
  const bar = (from: number, to: number): BufferGeometry => {
    const long = to - from, knop = from < SPRING - 0.1 ? SPRING - 0.19 - from : -1;
    return turned([[0, 0], [0.014, 0], [0.014, 0.012], [0.0085, 0.02], ...(knop > 0 ? [[0.0085, knop], [0.0125, knop + 0.004], [0.0125, knop + 0.01], [0.009, knop + 0.014], [0.018, knop + 0.028], [0.009, knop + 0.042], [0.0125, knop + 0.046], [0.0125, knop + 0.052], [0.0085, knop + 0.056]] as [number, number][] : []), [0.0085, long - 0.012], [0.013, long - 0.006], [0.013, long], [0, long]], 10);
  };
  const flat = (length: number, y: number, at: Place): void => put(rbox(length, 0.016, 0.022, 0.004), brass, { y, ...at });
  const STEP = 0.082;
  for (const s of [-1, 1]) {
    for (let i = 0; i < 5; i++) put(bar(sill, RAIL), brass, { x: s * (O + 0.02 + i * STEP + 0.055), y: sill, z: G, cast: true });
    put(turned([[0, 0], [0.02, 0], [0.02, 0.02], [0.012, 0.03], [0.012, SPRING - top - 0.02], [0.019, SPRING - top - 0.01], [0.019, SPRING - top + 0.012], [0, SPRING - top + 0.014]], 18), brass, { x: s * O, y: top, z: G, cast: true });
    flat(half - 0.055 - O, SPRING, { x: s * (O + (half - 0.055 - O) / 2), z: G });
    for (let i = 0; i < 7; i++) put(bar(sill, RAIL), brass, { x: s * (half - 0.028), y: sill, z: 0.1 + i * 0.078 });
    flat(G - 0.08, SPRING, { x: s * (half - 0.028), z: G / 2, ry: PI / 2 }); flat(G - 0.08, RAIL, { x: s * (half - 0.028), z: G / 2, ry: PI / 2 });
  }
  put(new TorusGeometry(O, 0.0115, 10, 40, PI), brass, { y: SPRING, z: G, cast: true });
  put(new TorusGeometry(O - 0.026, 0.005, 8, 36, PI), brass, { y: SPRING, z: G });
  for (let i = -2; i <= 2; i++) { const x = i * 0.082, y = SPRING + Math.sqrt(O * O - x * x); put(bar(y, RAIL), brass, { x, y, z: G }); }
  for (let i = 0; i <= 10; i++) { const a = (i / 10) * PI; put(new SphereGeometry(0.0085, 8, 6), brass, { x: Math.cos(a) * (O - 0.013), y: SPRING + Math.sin(a) * (O - 0.013), z: G }); }
  flat(W - 0.11, RAIL, { z: G }); flat(W - 0.11, HEAD - 0.012, { z: G });
  const curl = (s: number): BufferGeometry => {
    const points: Vector3[] = [];
    for (let k = 0; k <= 26; k++) { const t = k / 26, a = t * PI * 3.1, r = 0.034 * (1 - t * 0.8); points.push(new Vector3(s * (0.036 - Math.cos(a) * r), Math.sin(a) * r * 1.02 * (t < 0.02 ? 0.4 : 1), 0)); }
    return new TubeGeometry(new CatmullRomCurve3(points), 22, 0.0046, 5);
  };
  const high = (RAIL + HEAD) / 2 - 0.006;
  for (let i = 0; i < 8; i++) {
    const x = (i - 3.5) * 0.153;
    for (const s of [-1, 1]) for (const v of [-1, 1]) put(curl(s).rotateX(v < 0 ? PI : 0), brass, { x, y: high + v * 0.032, z: G });
    put(new SphereGeometry(0.0095, 10, 8), brass, { x, y: high, z: G });
    if (i) put(new CylinderGeometry(0.0055, 0.0055, HEAD - RAIL, 8), brass, { x: x - 0.0765, y: (RAIL + HEAD) / 2, z: G });
  }

  put(rbox(W + 0.03, 0.27, G + 0.05, 0.005), wood, { y: HEAD + 0.135, z: (G + 0.05) / 2, cast: true });
  put(mould(W + 0.03, G + 0.05, [[0, 0], [0.008, 0.005], [0.008, 0.02], [0, 0.026]]), wood, { y: HEAD, z: (G + 0.05) / 2 });
  put(mould(W + 0.03, G + 0.05, [[0, 0], [0.01, 0.006], [0.012, 0.022], [0.03, 0.04], [0.052, 0.052], [0.056, 0.074], [0.064, 0.078], [0.064, 0.095], [0, 0.1]]), wood, { y: HEAD + 0.235, z: (G + 0.05) / 2 });
  for (let i = 0; i < 28; i++) put(rbox(0.022, 0.018, 0.016, 0.002), wood, { x: -half + (i * W) / 27, y: HEAD + 0.232, z: G + 0.057 });
  for (const s of [-1, 1]) put(turned([[0, 0], [0.034, 0], [0.034, 0.012], [0.014, 0.024], [0.012, 0.034], [0.03, 0.056], [0.032, 0.072], [0.018, 0.094], [0.007, 0.104], [0.005, 0.122], [0, 0.126]], 20), brass, { x: s * (half - 0.02), y: HEAD + 0.332, z: G });
  put(new PlaneGeometry(1.14, 0.16), new MeshPhysicalMaterial({ map: sign(), roughness: 0.14, clearcoat: 1, clearcoatRoughness: 0.05, envMapIntensity: 1.6 }), { y: HEAD + 0.133, z: G + 0.053 });
  put(frame(1.14, 0.16, [[0.017, 0], [0.017, 0.007], [0.011, 0.012], [0.004, 0.009], [0, 0.002]]), brass, { y: HEAD + 0.133, z: G + 0.05 });
  for (const x of [-0.6, 0.6]) for (const y of [0.05, 0.215]) put(new SphereGeometry(0.0055, 8, 6), brass, { x, y: HEAD + y, z: G + 0.052 });

  put(worldUV(new PlaneGeometry(W - 0.05, HEAD - top)), mats.wood(0x3a1c12, 0.5), { y: (top + HEAD) / 2, z: 0.012 });
  const holes = new Group(); holes.position.set(-0.39, 1.48, 0.012); g.add(holes);
  const cols = 4, rows = 3, cw = 0.105, ch = 0.125, deep = 0.12, r = seeded(5);
  put(new PlaneGeometry(cols * cw, rows * ch), mats.wood(0x1e100a, 0.3), { y: (rows * ch) / 2, z: 0.004 }, holes);
  for (let i = 0; i <= cols; i++) put(rbox(i % cols ? 0.007 : 0.014, rows * ch + 0.014, deep, 0.002), dark, { x: (i - cols / 2) * cw, y: (rows * ch) / 2, z: deep / 2 }, holes);
  for (let i = 0; i <= rows; i++) put(rbox(cols * cw + 0.014, i % rows ? 0.007 : 0.014, deep, 0.002), dark, { y: i * ch, z: deep / 2 }, holes);
  for (let i = 0; i < cols; i++) for (let k = 0; k < rows; k++) {
    const x = (i - cols / 2 + 0.5) * cw, y = k * ch + 0.007;
    put(rbox(0.03, 0.012, 0.002, 0.001), brass, { x, y: y - 0.004, z: deep + 0.001 }, holes);
    if ((i + k) % 3 === 0) for (let n = 0; n < 5; n++) put(new CylinderGeometry(0.012, 0.012, 0.085, 10).rotateX(PI / 2), n % 2 ? paper : mats.straw, { x: x + (n % 3 - 1) * 0.025 + (n > 2 ? 0.0125 : 0), y: y + 0.013 + (n > 2 ? 0.021 : 0), z: 0.055 + r() * 0.012 }, holes);
    else if ((i + k) % 3 === 1) for (let n = 0; n < 7; n++) put(new BoxGeometry(0.003, 0.07 + r() * 0.03, 0.09), n % 3 ? paper : mats.felt(0x9fb0a0), { x: x - 0.036 + n * 0.007, y: y + 0.045, z: 0.06, rz: -0.1 - r() * 0.08 }, holes);
    else for (let n = 0; n < 4; n++) { put(new BoxGeometry(0.08, 0.013, 0.09), mats.felt(0xa9b795), { x: x + r() * 0.004, y: y + 0.0065 + n * 0.0145, z: 0.058, ry: (r() - 0.5) * 0.06 }, holes); put(new BoxGeometry(0.018, 0.0136, 0.0905), paper, { x, y: y + 0.0065 + n * 0.0145, z: 0.0582 }, holes); }
  }

  const safe = new Group(); safe.position.set(0.045, 1.52, 0.014); g.add(safe);
  const steel = new MeshStandardMaterial({ color: 0x4a6355, metalness: 0.35, roughness: 0.4, envMapIntensity: 2 });
  put(rbox(0.36, 0.4, 0.03, 0.006), iron, { z: 0.015 }, safe); put(rbox(0.3, 0.34, 0.035, 0.01), steel, { z: 0.032 }, safe); put(frame(0.255, 0.295, [[0.004, 0], [0.004, 0.003], [0, 0.003], [0, 0]]), brass, { z: 0.049 }, safe);
  for (const y of [-0.11, 0.11]) { put(new CylinderGeometry(0.011, 0.011, 0.07, 12), brass, { x: -0.158, y, z: 0.042 }, safe); for (const e of [-0.037, 0.037]) put(new SphereGeometry(0.0125, 10, 8), brass, { x: -0.158, y: y + e, z: 0.042 }, safe); }
  put(turned([[0.034, 0], [0.034, 0.004], [0.03, 0.01], [0.014, 0.012], [0.012, 0.022], [0, 0.022]], 28).rotateX(PI / 2), brass, { y: 0.055, z: 0.049 }, safe);
  for (let i = 0; i < 24; i++) { const a = (i / 24) * PI * 2; put(new BoxGeometry(0.0014, i % 6 ? 0.005 : 0.009, 0.001), iron, { x: Math.sin(a) * 0.027, y: 0.055 + Math.cos(a) * 0.027, z: 0.0605, rz: -a }, safe); }
  put(new CylinderGeometry(0.016, 0.018, 0.026, 18).rotateX(PI / 2), brass, { y: -0.055, z: 0.06 }, safe);
  for (let i = 0; i < 3; i++) { const a = 0.4 + (i * PI * 2) / 3; put(new CylinderGeometry(0.0055, 0.0065, 0.062, 10), brass, { x: Math.sin(a) * 0.036, y: -0.055 + Math.cos(a) * 0.036, z: 0.066, rz: -a }, safe); put(new SphereGeometry(0.0105, 12, 8), brass, { x: Math.sin(a) * 0.07, y: -0.055 + Math.cos(a) * 0.07, z: 0.066 }, safe); }

  put(new PlaneGeometry(0.265, 0.3675), new MeshStandardMaterial({ map: terms(), roughness: 0.85 }), { x: 0.44, y: 1.63, z: 0.02 });
  put(frame(0.265, 0.3675, [[0.022, 0], [0.022, 0.014], [0.013, 0.018], [0.004, 0.01], [0, 0.006]]), brass, { x: 0.44, y: 1.63, z: 0.014 });

  const till = new Group(); till.position.set(-0.445, top, 0.22); till.rotation.y = 0.26; g.add(till);
  const cast = new MeshStandardMaterial({ map: register(), metalness: 0.9, roughness: 0.42, envMapIntensity: 3 }), side = new Shape();
  put(rbox(0.33, 0.022, 0.3, 0.004), dark, { y: 0.011 }, till); put(rbox(0.31, 0.07, 0.28, 0.005), wood, { y: 0.057, cast: true }, till); put(rbox(0.27, 0.05, 0.008, 0.003), dark, { y: 0.057, z: 0.141 }, till); put(new TorusGeometry(0.014, 0.003, 6, 16), brass, { y: 0.055, z: 0.148 }, till);
  side.moveTo(-0.12, 0); side.lineTo(0.13, 0); side.lineTo(0.13, 0.03); side.bezierCurveTo(0.12, 0.07, 0.05, 0.08, 0.03, 0.13); side.lineTo(0.015, 0.19); side.lineTo(-0.1, 0.19); side.lineTo(-0.12, 0.17); side.closePath();
  const shell = new ExtrudeGeometry(side, { depth: 0.29, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.004, bevelSegments: 2, curveSegments: 14 }).translate(0, 0, -0.145).rotateY(-PI / 2);
  { const uv = shell.getAttribute('uv'); for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 4.5, uv.getY(i) * 4.5); }
  put(shell, cast, { y: 0.094, cast: true }, till);
  const cream = new MeshStandardMaterial({ color: 0xeadfc6, roughness: 0.35 });
  for (let row = 0; row < 4; row++) for (let k = 0; k < 7; k++) { const z = 0.121 - row * 0.023, y = 0.094 + 0.043 + row * 0.019 + (row === 3 ? 0.012 : 0), x = (k - 3) * 0.036; put(new CylinderGeometry(0.0028, 0.0028, 0.024, 5, 1, true), brass, { x, y: y - 0.008, z, rx: 0.5 }, till); put(new CylinderGeometry(0.0118, 0.0118, 0.004, 14), brass, { x, y: y + 0.004, z: z + 0.005, rx: 0.5 }, till); put(new CylinderGeometry(0.0095, 0.0095, 0.0052, 12), k === 6 ? mats.bakelite : cream, { x, y: y + 0.0045, z: z + 0.0052, rx: 0.5 }, till); }
  put(rbox(0.27, 0.085, 0.07, 0.006), cast, { y: 0.325, z: -0.04, cast: true }, till); put(frame(0.225, 0.045, [[0.007, 0], [0.007, 0.006], [0, 0.003]]), brass, { y: 0.327, z: -0.005 }, till);
  put(new PlaneGeometry(0.225, 0.045), new MeshPhysicalMaterial({ map: drawn(500, 100, (c) => { c.fillStyle = '#0c0907'; c.fillRect(0, 0, 500, 100); c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `700 74px ${SERIF}`; ['0', '1', '0', '0'].forEach((n, i) => { const x = 95 + i * 104; c.fillStyle = CREAM; c.fillRect(x - 38, 10, 76, 80); c.fillStyle = INK; c.fillText(n, x, 54); }); }), roughness: 0.1, clearcoat: 1 }), { y: 0.327, z: -0.0035 }, till);
  put(turned([[0, 0], [0.04, 0], [0.034, 0.012], [0.016, 0.018], [0.018, 0.03], [0, 0.036]], 16).scale(1.5, 1, 0.7), brass, { y: 0.367, z: -0.04 }, till);
  put(new TubeGeometry(new CatmullRomCurve3([new Vector3(0.15, 0.2, -0.02), new Vector3(0.175, 0.2, -0.02), new Vector3(0.18, 0.18, 0.03), new Vector3(0.18, 0.16, 0.08)]), 14, 0.006, 8), brass, {}, till); put(turned([[0, 0], [0.008, 0.003], [0.012, 0.02], [0.008, 0.04], [0, 0.044]], 14).rotateZ(-PI / 2), dark, { x: 0.182, y: 0.16, z: 0.08 }, till);

  const lamp = new Group(); lamp.position.set(-0.46, top, 0.52); g.add(lamp);
  put(turned([[0, 0], [0.058, 0], [0.058, 0.006], [0.045, 0.014], [0.014, 0.022], [0.0075, 0.04], [0.0075, 0.12], [0.012, 0.126], [0.0075, 0.132], [0.0065, 0.25], [0, 0.252]], 24), brass, { cast: true }, lamp);
  const green = new MeshPhysicalMaterial({ color: 0x0c5a36, roughness: 0.12, clearcoat: 1, side: DoubleSide, emissive: 0x0d6b3c, emissiveIntensity: 0.55 });
  put(new CylinderGeometry(0.056, 0.056, 0.21, 32, 1, true, PI * 0.5, PI).rotateZ(PI / 2).rotateX(PI / 2 - 0.3), green, { y: 0.236, z: 0.022 }, lamp);
  for (const s of [-1, 1]) put(new CircleGeometry(0.056, 28, -0.3 * s, PI).rotateY((s * PI) / 2), green, { x: s * 0.105, y: 0.236, z: 0.022 }, lamp);
  put(new CylinderGeometry(0.009, 0.009, 0.15, 10).rotateZ(PI / 2), mats.glow(0xffdf9e, 1.6), { y: 0.25, z: 0.022, receive: false }, lamp); for (const s of [-1, 1]) put(new SphereGeometry(0.009, 10, 8), brass, { x: s * 0.108, y: 0.25, z: 0.022 }, lamp);

  const tray = new Group(); tray.position.set(0.475, top, 0.34); tray.rotation.y = -0.06; g.add(tray);
  put(rbox(0.3, 0.016, 0.2, 0.004), dark, { y: 0.008, cast: true }, tray); for (const s of [-1, 1]) { put(rbox(0.3, 0.03, 0.008, 0.002), dark, { y: 0.022, z: s * 0.097 }, tray); put(rbox(0.008, 0.03, 0.2, 0.002), dark, { x: s * 0.147, y: 0.022 }, tray); }
  const bank = new Chips(0.0195, 0.0043, 400);
  for (let k = 0; k < 5; k++) for (let row = 0; row < 3; row++) { const n = 9 + Math.floor(r() * 16); for (let i = 0; i < n; i++) bank.put([3, 5, 4, 2, 1][k], (k - 2) * 0.055 + (r() - 0.5) * 0.0016, 0.0185 + i * 0.0045, (row - 1) * 0.056 + (r() - 0.5) * 0.0016, askew(i + row + k * 5)); }
  bank.done(); tray.add(bank.mesh);

  const coin = new CylinderGeometry(0.0145, 0.0145, 0.0021, 14);
  for (const [x, z, n] of [[0.235, 0.52, 12], [0.271, 0.54, 8], [0.251, 0.565, 5], [0.29, 0.505, 15]]) for (let i = 0; i < n; i++) put(coin, brass, { x: x + (r() - 0.5) * 0.002, y: top + 0.0012 + i * 0.0023, z: z + (r() - 0.5) * 0.002 });
  const scale = new Group(); scale.position.set(0.47, top, 0.14); scale.rotation.y = 0.2; g.add(scale);
  put(turned([[0, 0], [0.05, 0], [0.05, 0.008], [0.03, 0.014], [0.008, 0.022], [0.006, 0.05], [0.011, 0.056], [0.006, 0.062], [0.0045, 0.2], [0.009, 0.208], [0, 0.222]], 20), old, { cast: true }, scale);
  put(new TubeGeometry(new CatmullRomCurve3([new Vector3(-0.09, 0.182, 0), new Vector3(-0.045, 0.196, 0), new Vector3(0, 0.198, 0), new Vector3(0.045, 0.21, 0), new Vector3(0.09, 0.204, 0)]), 24, 0.0032, 6), old, {}, scale);
  for (const [s, y] of [[-1, 0.182], [1, 0.204]]) { const low = y - 0.115; for (let k = 0; k < 3; k++) { const a = (k * PI * 2) / 3; put(new TubeGeometry(new CatmullRomCurve3([new Vector3(s * 0.09, y, 0), new Vector3(s * 0.09 + Math.cos(a) * 0.033, low, Math.sin(a) * 0.033)]), 2, 0.0009, 4), old, {}, scale); } put(turned([[0, -0.012], [0.02, -0.009], [0.035, 0], [0.036, 0.001], [0.02, -0.0075], [0, -0.0105]], 20), old, { x: s * 0.09, y: low }, scale); }
  for (let i = 0; i < 4; i++) put(coin, brass, { x: 0.47 - 0.088, y: top + 0.0585 + i * 0.0022, z: 0.158 });

  const bell = { x: 0.5, z: G + 0.12 };
  put(turned([[0, 0], [0.036, 0], [0.036, 0.005], [0.03, 0.01], [0, 0.01]], 24), iron, { ...bell, y: top }); put(turned([[0.034, 0.012], [0.033, 0.022], [0.024, 0.036], [0.009, 0.043], [0, 0.044]], 28), brass, { ...bell, y: top, cast: true }); put(turned([[0, 0.042], [0.0035, 0.042], [0.0035, 0.052], [0.0075, 0.054], [0.0075, 0.058], [0, 0.06]], 14), brass, { ...bell, y: top });
  put(rbox(0.13, 0.012, 0.07, 0.004), slab, { x: -0.49, y: top + 0.006, z: G + 0.125 }); put(turned([[0, 0], [0.02, 0], [0.022, 0.02], [0.013, 0.03], [0.014, 0.036], [0, 0.036]], 18), mats.bakelite, { x: -0.52, y: top + 0.012, z: G + 0.125 });
  put(new CylinderGeometry(0.0022, 0.0034, 0.17, 8), dark, { x: -0.455, y: top + 0.075, z: G + 0.12, rz: -0.55, rx: 0.2 });
  return { object: g, boxes: [{ x: 0, z: (D + 0.02) / 2, w: W + 0.09, d: D + 0.02, h: 2.3 }], seats: [] };
}
