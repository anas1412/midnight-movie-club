import { BufferAttribute, type BufferGeometry, Group, LatheGeometry, Matrix4, MeshPhysicalMaterial, MeshStandardMaterial, OctahedronGeometry, PlaneGeometry, SphereGeometry, TorusGeometry, Vector2, Vector3 } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { add, rbox, turned } from '../../render/geometry';
import type { Materials } from '../../render/materials/library';
import { cellOf, CLOTH, isRed, ORDER, paintOf, WHEEL } from '../../play/cloth';
import { BOWL, DIAMONDS, STEP } from '../../play/spin';
import { seeded } from '../../core/math';
import { PALETTE, type Prop } from '../prop';
import { drawn, redrawn, FELT, GOLD, SERIF } from './signs';

export { cellOf, CLOTH, isRed, ORDER, paintOf, WHEEL } from '../../play/cloth';

const WORDS = 0.024;
function cloth(): ReturnType<typeof drawn> {
  const { w, d, x, zero, column, row, rows, outside } = CLOTH, S = 1400;
  return drawn(w * S, d * S, (c, W, H) => {
    c.fillStyle = FELT; c.fillRect(0, 0, W, H);
    c.strokeStyle = GOLD; c.lineWidth = 5; c.textAlign = 'center'; c.textBaseline = 'middle';
    const cell = (at: { x: number; z: number; w: number; d: number }, text: string, fill: string | null, size: number, turn = Math.PI, nearer = 0): void => {
      const u = (at.x - x + w / 2) * S, v = (at.z + d / 2) * S, cw = at.w * S, ch = at.d * S;
      if (fill) { c.fillStyle = fill; c.fillRect(u - cw / 2, v - ch / 2, cw, ch); }
      c.strokeRect(u - cw / 2, v - ch / 2, cw, ch);
      c.save(); c.translate(u, v - nearer * S); c.rotate(turn); c.fillStyle = '#efe0b8'; c.font = `700 ${size}px ${SERIF}`; c.fillText(text, 0, 0); c.restore();
    };
    for (let n = 0; n <= 36; n++) cell(cellOf(n), String(n), paintOf(n), n ? 62 : 80, n ? Math.PI : -Math.PI / 2);
    for (let r = 0; r < 3; r++) cell({ x: zero - column * 12.5, z: rows + row * (r + 0.5), w: column, d: row }, '2 to 1', null, 36, -Math.PI / 2);
    ['1st 12', '2nd 12', '3rd 12'].forEach((t, i) => cell({ x: zero - column * (i * 4 + 2), z: rows - outside / 2, w: column * 4, d: outside }, t, null, 56, Math.PI, WORDS));
    ['1 to 18', 'EVEN', 'RED', 'BLACK', 'ODD', '19 to 36'].forEach((t, i) => cell({ x: zero - column * (i * 2 + 1), z: rows - outside * 1.5, w: column * 2, d: outside }, t, t === 'RED' ? paintOf(1) : t === 'BLACK' ? paintOf(2) : null, 46, Math.PI, WORDS));
  });
}

const flip = (g: BufferGeometry): void => { const p = g.getAttribute('position').array; for (let i = 0; i < p.length; i += 9) for (let k = 0; k < 3; k++) [p[i + 3 + k], p[i + 6 + k]] = [p[i + 6 + k], p[i + 3 + k]]; };
type Profile = [r: number, y: number][];
const flat = (g: BufferGeometry, reach: number): BufferGeometry => {
  const p = g.getAttribute('position'), uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) { uv[i * 2] = 0.5 + p.getX(i) / reach / 2; uv[i * 2 + 1] = 0.5 - p.getZ(i) / reach / 2; }
  return g.setAttribute('uv', new BufferAttribute(uv, 2));
};
const crisp = (profile: Profile, reach: number, around = 148): BufferGeometry =>
  flat(mergeGeometries(profile.slice(1).map((p, i) => new LatheGeometry([profile[i], p].map(([r, y]) => new Vector2(r, y)), around).toNonIndexed())), reach);

const veneer = (c: CanvasRenderingContext2D, from: number, to: number, leaves: number, tones: readonly string[], seed: number): void => {
  const dice = seeded(seed), part = (Math.PI * 2) / leaves;
  for (let i = 0; i < leaves; i++) {
    const a = i * part;
    c.save(); c.beginPath(); c.arc(0, 0, to, a, a + part + 0.004); c.arc(0, 0, from, a + part + 0.004, a, true); c.closePath(); c.fillStyle = tones[i % tones.length]; c.fill(); c.clip();
    c.rotate(a + part / 2);
    for (let k = 0; k < 90; k++) {
      const y = (dice() - 0.5) * to * part * 1.1, bend = (dice() - 0.5) * 26 * (i % 2 ? 1 : -1);
      c.strokeStyle = dice() < 0.6 ? `rgba(20,6,2,${0.05 + dice() * 0.16})` : `rgba(255,190,120,${0.03 + dice() * 0.07})`; c.lineWidth = 0.8 + dice() * 3.2;
      c.beginPath(); c.moveTo(from * 0.98, y); c.quadraticCurveTo((from + to) / 2, y + bend, to * 1.02, y + bend * 0.3); c.stroke();
    }
    c.restore();
  }
};
const string = (c: CanvasRenderingContext2D, r: number, wide: number, paint: string): void => { c.strokeStyle = paint; c.lineWidth = wide; c.beginPath(); c.arc(0, 0, r, 0, 7); c.stroke(); };

function apron(): ReturnType<typeof drawn> {
  return drawn(2048, 2048, (c) => {
    const S = 1024 / 0.39;
    c.translate(1024, 1024);
    veneer(c, 0.27 * S, 0.352 * S, 32, ['#6b2f16', '#7a3a1c'], 5);
    veneer(c, 0.352 * S, 0.39 * S, 16, ['#8a5228', '#8f572c'], 9);
    string(c, 0.352 * S, 7, '#1a0d07'); string(c, 0.3525 * S, 2.5, '#d8b98a'); string(c, 0.298 * S, 5, '#1a0d07'); string(c, 0.2985 * S, 2, '#d8b98a');
  });
}

export function wheelTable(mats: Materials): Prop {
  const g = new Group(), wood = mats.wood(PALETTE.mahogany, 0.9), dark = mats.wood(PALETTE.walnut, 0.9), { w: W, d: D, top: TOP, bowl } = WHEEL, R = bowl.r;
  add(g, rbox(W, 0.09, D, 0.03), wood, { y: TOP - 0.05 });
  add(g, rbox(W - 0.2, 0.16, 0.7, 0.01), dark, { y: TOP - 0.16, z: 0.125 });
  for (const x of [-W / 2 + 0.25, W / 2 - 0.45]) for (const z of [-0.16, 0.4]) add(g, turned([[0, 0], [0.05, 0], [0.055, 0.03], [0.035, 0.07], [0.05, 0.3], [0.065, 0.55], [0.05, 0.68], [0.075, 0.74], [0.075, TOP - 0.09], [0, TOP - 0.09]], 18), wood, { x, z });
  add(g, new PlaneGeometry(CLOTH.w, CLOTH.d).rotateX(-Math.PI / 2), new MeshStandardMaterial({ map: cloth(), color: 0xa8a8a8, roughness: 0.95 }), { x: CLOTH.x, y: TOP - 0.002, cast: false });
  const at = { x: bowl.x, y: TOP }, polish = new MeshStandardMaterial({ map: apron(), color: 0x7c6a60, roughness: 0.22, envMapIntensity: 2.2 });
  add(g, turned([[R - 0.05, 0], [R + 0.022, 0], [R + 0.026, 0.008], [R + 0.038, 0.014], [R + 0.05, 0.034], [R + 0.049, 0.062], [R + 0.036, 0.086], [R + 0.024, 0.093], [R + 0.018, 0.1], [R + 0.002, BOWL.rim + 0.002], [BOWL.wall + 0.007, BOWL.rim], [BOWL.wall + 0.002, BOWL.rim - 0.005], [BOWL.wall, BOWL.rim - 0.012], [BOWL.wall, BOWL.track]], 96), wood, at);
  add(g, crisp([[BOWL.wall, BOWL.track], [BOWL.lip, BOWL.lipHigh]], 0.39), polish, at);
  add(g, turned([[BOWL.lip, BOWL.lipHigh], [BOWL.lip, 0.004], [0, 0.004]], 64), dark, { ...at, cast: false });
  for (const [r, y, thick] of [[R + 0.0105, BOWL.rim - 0.0012, 0.0022], [BOWL.lip + 0.0008, BOWL.lipHigh - 0.0002, 0.0011], [R + 0.051, 0.048, 0.0024]]) add(g, new TorusGeometry(r, thick, 8, 128).rotateX(Math.PI / 2), mats.brass, { ...at, y: TOP + y, cast: false });
  const tilt = (BOWL.track - BOWL.lipHigh) / (BOWL.wall - BOWL.lip), high = BOWL.lipHigh + (DIAMONDS.r - BOWL.lip) * tilt;
  for (let i = 0; i < DIAMONDS.many; i++) {
    const a = (i / DIAMONDS.many) * Math.PI * 2, out = new Vector3(Math.sin(a), tilt, -Math.cos(a)).normalize(), side = new Vector3(Math.cos(a), 0, Math.sin(a)), up = new Vector3().crossVectors(side, out), [long, wide] = i % 2 ? [side, out] : [out, side];
    const lozenge = new OctahedronGeometry(1).applyMatrix4(new Matrix4().makeBasis(long.multiplyScalar(DIAMONDS.long + 0.003), up.multiplyScalar(DIAMONDS.thick + 0.0045), wide.multiplyScalar(0.0088)));
    if (new Matrix4().makeBasis(long, up, wide).determinant() < 0) flip(lozenge);
    lozenge.computeVertexNormals();
    add(g, lozenge, mats.brass, { x: bowl.x + Math.sin(a) * DIAMONDS.r, y: TOP + high, z: -Math.cos(a) * DIAMONDS.r });
  }
  return { object: g, boxes: [{ x: 0, z: 0, w: W, d: D, h: TOP }], seats: [] };
}

const FACE = 0.29;
function face(): ReturnType<typeof drawn> {
  return drawn(2048, 2048, (c) => {
    const S = 1024 / FACE, wedge = (a: number, r0: number, r1: number): void => { c.beginPath(); c.arc(0, 0, r1 * S, a - STEP / 2, a + STEP / 2); c.arc(0, 0, r0 * S, a + STEP / 2, a - STEP / 2, true); c.closePath(); };
    c.translate(1024, 1024); c.fillStyle = '#2a140a'; c.fillRect(-1024, -1024, 2048, 2048);
    veneer(c, 0.02 * S, 0.128 * S, 16, ['#5e2812', '#74381b'], 3);
    veneer(c, 0.128 * S, BOWL.hub * S, 37, ['#3f1a0c', '#4a2010'], 7);
    for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; c.save(); c.rotate(a); c.fillStyle = i % 2 ? '#c9a05a' : '#1b0e08'; c.beginPath(); c.moveTo(0.078 * S, 0); c.lineTo(0.1 * S, -0.0075 * S); c.lineTo(0.125 * S, 0); c.lineTo(0.1 * S, 0.0075 * S); c.closePath(); c.fill(); c.restore(); }
    string(c, 0.128 * S, 9, '#1b0e08'); string(c, 0.128 * S, 3.5, GOLD);
    ORDER.forEach((n, i) => {
      const a = i * STEP - Math.PI / 2, ink = paintOf(n);
      c.fillStyle = ink; wedge(a, BOWL.hub, FACE); c.fill();
      const deep = c.createRadialGradient(0, 0, BOWL.hub * S, 0, 0, BOWL.mouth * S);
      deep.addColorStop(0, 'rgba(0,0,0,.55)'); deep.addColorStop(0.3, 'rgba(0,0,0,.2)'); deep.addColorStop(0.75, 'rgba(0,0,0,.25)'); deep.addColorStop(1, 'rgba(0,0,0,.6)');
      c.fillStyle = deep; wedge(a, BOWL.hub, BOWL.mouth); c.fill();
      c.strokeStyle = GOLD; c.lineWidth = 3; wedge(a, BOWL.mouth, BOWL.ring); c.stroke();
      c.save(); c.rotate(a + Math.PI / 2); c.translate(0, -0.2595 * S); c.fillStyle = '#f4e8c8'; c.font = `700 112px ${SERIF}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(String(n), 0, 6); c.restore();
    });
  });
}

export function rotor(mats: Materials): Group {
  const g = new Group();
  g.userData.dynamic = true;
  add(g, crisp([[BOWL.ring, 0.012], [BOWL.ring, BOWL.ringHigh], [BOWL.mouth, BOWL.mouthHigh], [BOWL.mouth, BOWL.floor], [BOWL.hub, BOWL.floor], [BOWL.cone, BOWL.coneHigh]], FACE), new MeshPhysicalMaterial({ map: face(), roughness: 0.38, clearcoat: 0.7, clearcoatRoughness: 0.12, envMapIntensity: 1.6 }));
  const high = BOWL.fretHigh - BOWL.floor, long = BOWL.mouth - BOWL.hub;
  add(g, mergeGeometries(Array.from({ length: 37 }, (_, i) => rbox(BOWL.fret * 2, high, long, 0.0009).translate(0, BOWL.floor + high / 2, -(BOWL.hub + long / 2)).rotateY(-(i + 0.5) * STEP))), mats.brass);
  for (const [r, y, thick] of [[BOWL.ring - 0.0006, BOWL.ringHigh, 0.0011], [BOWL.mouth, BOWL.mouthHigh, 0.0009], [BOWL.hub, BOWL.floor + 0.0008, 0.001], [BOWL.cone + 0.001, BOWL.coneHigh + 0.0006, 0.0016]]) add(g, new TorusGeometry(r, thick, 8, 148).rotateX(Math.PI / 2), mats.brass, { y, cast: false });
  add(g, turned([[0, 0.04], [BOWL.cone, 0.04], [BOWL.cone, BOWL.coneHigh], [0.066, 0.058], [0.05, 0.061], [0.036, 0.068], [0.026, 0.08], [0.021, 0.094], [0.022, 0.1], [0.031, 0.105], [0.033, 0.115], [0.03, 0.124], [0.019, 0.13], [0.013, 0.138], [0.012, 0.146], [0.018, 0.153], [0.019, 0.162], [0.013, 0.171], [0.004, 0.176], [0, 0.182]], 48), mats.brass);
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + 0.4;
    add(g, turned([[0, 0], [0.0052, 0], [0.0045, 0.02], [0.0036, 0.034], [0.0062, 0.038], [0.0036, 0.042], [0, 0.043]], 14).rotateZ(-Math.PI / 2).translate(0.028, 0, 0), mats.brass, { y: 0.115, ry: a });
    add(g, new SphereGeometry(0.0082, 18, 14).translate(0.077, 0, 0), mats.brass, { y: 0.115, ry: a });
  }
  return g;
}

export const SPINS = { x: 0.41, z: 0.5, w: 0.42, h: 0.205, many: 10 };
export const spinCell = (i: number): { x: number; y: number; w: number; h: number } => ({ x: 40 + (i % 5) * 226, y: 116 + Math.floor(i / 5) * 214, w: 216, h: 204 });
export function lastSpins(mats: Materials): { object: Group; show(numbers: readonly number[]): void } {
  const g = new Group(), stand = new Group(), wood = mats.wood(PALETTE.mahogany, 0.9), face = new Group(), { w, h } = SPINS, W = 1200, H = 560;
  stand.rotation.x = -0.24; stand.position.y = 0.012; g.add(stand);
  add(stand, rbox(w, h, 0.014, 0.004), wood, { y: h / 2, z: -0.008 });
  for (const s of [-1, 1]) add(g, turned([[0, 0], [0.013, 0], [0.012, 0.006], [0.006, 0.012], [0, 0.013]], 16), mats.brass, { x: s * (w / 2 - 0.03), cast: false });
  add(g, rbox(w * 0.5, 0.012, 0.07, 0.004), wood, { y: 0.006, z: -0.03 });
  face.userData.dynamic = true; stand.add(face);
  const paint = (numbers: readonly number[]) => (c: CanvasRenderingContext2D): void => {
    c.fillStyle = '#20110a'; c.fillRect(0, 0, W, H);
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = GOLD; c.font = `700 74px ${SERIF}`; c.fillText('LAST SPINS', W / 2, 62);
    for (let i = 0; i < SPINS.many; i++) {
      const n = numbers[i], { x, y, w: wide, h: high } = spinCell(i);
      c.beginPath(); c.roundRect(x, y, wide, high, 20);
      if (n === undefined) { c.fillStyle = '#2f1c12'; c.fill(); continue; }
      c.fillStyle = n === 0 ? '#1f8a50' : isRed(n) ? '#b3202a' : '#050403'; c.fill();
      c.strokeStyle = i ? 'rgba(217,178,90,.45)' : '#ffd77a'; c.lineWidth = i ? 4 : 14; c.stroke();
      c.fillStyle = '#fff3d6'; c.font = `700 150px ${SERIF}`; c.fillText(String(n), x + wide / 2, y + high / 2 + 8);
    }
  };
  const map = redrawn(W, H, paint([]));
  add(face, new PlaneGeometry(w - 0.016, h - 0.014), new MeshStandardMaterial({ roughness: 0.6, map, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.5 }), { y: h / 2, z: 0.0002, cast: false });
  return { object: g, show(numbers) { paint(numbers)((map.image as HTMLCanvasElement).getContext('2d')!); map.needsUpdate = true; } };
}
