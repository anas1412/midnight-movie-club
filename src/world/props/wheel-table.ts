import { CircleGeometry, CylinderGeometry, Group, Mesh, MeshStandardMaterial, PlaneGeometry } from 'three';
import { add, rbox, turned } from '../../render/geometry';
import type { Materials } from '../../render/materials/library';
import { PALETTE, type Prop } from '../prop';
import { drawn, FELT, GOLD, SERIF } from './signs';

export const WHEEL = { x: 2, z: -9, w: 2.5, d: 1.15, top: 0.9, bowl: { x: 0.73, r: 0.41 }, ring: 0.3 };
export const CLOTH = { x: -0.425, w: 1.45, d: 0.93, zero: 0.18, zeroWide: 0.09, column: 0.092, row: 0.135, rows: -0.2, outside: 0.1 };
export const ORDER = [0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26] as const;
const REDS = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);
export const isRed = (n: number): boolean => REDS.has(n);
export const paintOf = (n: number): string => (n === 0 ? '#1f7a4a' : isRed(n) ? '#8f1a1e' : '#17120f');

export function cellOf(n: number): { x: number; z: number; w: number; d: number } {
  const { zero, zeroWide, column, row, rows } = CLOTH;
  if (n === 0) return { x: zero + zeroWide / 2, z: rows + row * 1.5, w: zeroWide, d: row * 3 };
  return { x: zero - column * (Math.floor((n - 1) / 3) + 0.5), z: rows + row * (((n - 1) % 3) + 0.5), w: column, d: row };
}

function cloth(): ReturnType<typeof drawn> {
  const { w, d, x, zero, column, row, rows, outside } = CLOTH, S = 1400;
  return drawn(w * S, d * S, (c, W, H) => {
    c.fillStyle = FELT; c.fillRect(0, 0, W, H);
    c.strokeStyle = GOLD; c.lineWidth = 5; c.textAlign = 'center'; c.textBaseline = 'middle';
    const cell = (at: { x: number; z: number; w: number; d: number }, text: string, fill: string | null, size: number, turn = Math.PI): void => {
      const u = (at.x - x + w / 2) * S, v = (at.z + d / 2) * S, cw = at.w * S, ch = at.d * S;
      if (fill) { c.fillStyle = fill; c.fillRect(u - cw / 2, v - ch / 2, cw, ch); }
      c.strokeRect(u - cw / 2, v - ch / 2, cw, ch);
      c.save(); c.translate(u, v); c.rotate(turn); c.fillStyle = '#efe0b8'; c.font = `700 ${size}px ${SERIF}`; c.fillText(text, 0, 0); c.restore();
    };
    for (let n = 0; n <= 36; n++) cell(cellOf(n), String(n), paintOf(n), n ? 62 : 80, n ? Math.PI : -Math.PI / 2);
    for (let r = 0; r < 3; r++) cell({ x: zero - column * 12.5, z: rows + row * (r + 0.5), w: column, d: row }, '2 to 1', null, 36, -Math.PI / 2);
    ['1st 12', '2nd 12', '3rd 12'].forEach((t, i) => cell({ x: zero - column * (i * 4 + 2), z: rows - outside / 2, w: column * 4, d: outside }, t, null, 56));
    ['1 to 18', 'EVEN', 'RED', 'BLACK', 'ODD', '19 to 36'].forEach((t, i) => cell({ x: zero - column * (i * 2 + 1), z: rows - outside * 1.5, w: column * 2, d: outside }, t, t === 'RED' ? paintOf(1) : t === 'BLACK' ? paintOf(2) : null, 46));
  });
}

export function wheelTable(mats: Materials): Prop {
  const g = new Group(), wood = mats.wood(PALETTE.mahogany, 0.9), dark = mats.wood(PALETTE.walnut, 0.9), { w: W, d: D, top: TOP, bowl } = WHEEL, R = bowl.r;
  add(g, rbox(W, 0.09, D, 0.03), wood, { y: TOP - 0.05 });
  add(g, rbox(W - 0.2, 0.16, 0.7, 0.01), dark, { y: TOP - 0.16, z: 0.125 });
  for (const x of [-W / 2 + 0.25, W / 2 - 0.45]) for (const z of [-0.16, 0.4]) add(g, turned([[0, 0], [0.05, 0], [0.055, 0.03], [0.035, 0.07], [0.05, 0.3], [0.065, 0.55], [0.05, 0.68], [0.075, 0.74], [0.075, TOP - 0.09], [0, TOP - 0.09]], 18), wood, { x, z });
  add(g, new PlaneGeometry(CLOTH.w, CLOTH.d).rotateX(-Math.PI / 2), new MeshStandardMaterial({ map: cloth(), color: 0xa8a8a8, roughness: 0.95 }), { x: CLOTH.x, y: TOP - 0.002, cast: false });
  add(g, turned([[0, 0], [R + 0.05, 0], [R + 0.055, 0.03], [R + 0.04, 0.085], [R, 0.09], [R - 0.03, 0.07], [0.305, 0.03], [0.3, 0.012], [0, 0.012]], 64), wood, { x: bowl.x, y: TOP - 0.01 });
  for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4; add(g, rbox(i % 2 ? 0.05 : 0.016, 0.006, i % 2 ? 0.012 : 0.04, 0.003), mats.brass, { x: bowl.x + Math.sin(a) * 0.352, y: TOP + 0.0445, z: Math.cos(a) * 0.352, ry: a, rx: 0, cast: false }); }
  return { object: g, boxes: [{ x: 0, z: 0, w: W, d: D, h: TOP }], seats: [] };
}

export function rotor(mats: Materials): Group {
  const g = new Group();
  g.userData.dynamic = true;
  const map = drawn(1024, 1024, (c) => {
    const step = (Math.PI * 2) / 37;
    c.translate(512, 512); c.fillStyle = '#4a2413'; c.beginPath(); c.arc(0, 0, 512, 0, 7); c.fill();
    ORDER.forEach((n, i) => {
      const a = i * step - Math.PI / 2;
      c.fillStyle = paintOf(n); c.beginPath(); c.arc(0, 0, 508, a - step / 2, a + step / 2); c.arc(0, 0, 300, a + step / 2, a - step / 2, true); c.fill();
      c.fillStyle = 'rgba(0,0,0,.32)'; c.beginPath(); c.arc(0, 0, 405, a - step / 2, a + step / 2); c.arc(0, 0, 300, a + step / 2, a - step / 2, true); c.fill();
      c.save(); c.rotate(a + Math.PI / 2); c.translate(0, -457); c.fillStyle = '#efe0b8'; c.font = `700 50px ${SERIF}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(String(n), 0, 0); c.restore();
    });
    c.strokeStyle = GOLD; c.lineWidth = 6;
    for (const r of [506, 405, 300]) { c.beginPath(); c.arc(0, 0, r, 0, 7); c.stroke(); }
  });
  add(g, new CircleGeometry(WHEEL.ring, 74).rotateX(-Math.PI / 2), new MeshStandardMaterial({ map, roughness: 0.35 }), { y: 0.004, cast: false });
  const rib = rbox(0.0025, 0.008, 0.062, 0.001);
  for (let i = 0; i < 37; i++) { const a = ((i + 0.5) / 37) * Math.PI * 2, m = new Mesh(rib, mats.brass); m.position.set(Math.sin(a) * 0.206, 0.007, -Math.cos(a) * 0.206); m.rotation.y = -a; g.add(m); }
  add(g, turned([[0, 0], [0.172, 0], [0.12, 0.022], [0.03, 0.036], [0.02, 0.07], [0.03, 0.085], [0.015, 0.1], [0.02, 0.115], [0, 0.125]], 32), mats.brass, { y: 0.004 });
  for (let i = 0; i < 4; i++) add(g, new CylinderGeometry(0.006, 0.006, 0.09, 8).rotateZ(Math.PI / 2).translate(0.05, 0, 0), mats.brass, { y: 0.09, ry: (i * Math.PI) / 2 + 0.4, cast: false });
  return g;
}

export function lastSpins(mats: Materials): { object: Group; show(numbers: readonly number[]): void } {
  const g = new Group(), wood = mats.wood(PALETTE.mahogany, 0.9), face = new Group();
  add(g, rbox(0.3, 0.98, 0.04, 0.01), wood, { z: 0.02 });
  face.userData.dynamic = true; g.add(face);
  const paint = (numbers: readonly number[]) => (c: CanvasRenderingContext2D): void => {
    c.fillStyle = '#20110a'; c.fillRect(0, 0, 500, 1840);
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = GOLD; c.font = `600 60px ${SERIF}`; c.fillText('LAST SPINS', 250, 70);
    c.strokeStyle = GOLD;
    for (let i = 0; i < 10; i++) {
      const n = numbers[i], x = n === undefined || n === 0 ? 155 : isRed(n) ? 270 : 40, y = 135 + i * 168;
      if (n === undefined) { c.globalAlpha = 0.25; c.lineWidth = 3; c.beginPath(); c.roundRect(x, y, 190, 146, 18); c.stroke(); c.globalAlpha = 1; continue; }
      c.fillStyle = paintOf(n); c.lineWidth = 5; c.beginPath(); c.roundRect(x, y, 190, 146, 18); c.fill(); c.stroke();
      c.fillStyle = '#efe0b8'; c.font = `700 96px ${SERIF}`; c.fillText(String(n), x + 95, y + 78);
    }
  };
  const map = drawn(500, 1840, paint([]));
  add(face, new PlaneGeometry(0.25, 0.92), new MeshStandardMaterial({ roughness: 0.6, map, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.12 }), { z: 0.042, cast: false });
  return { object: g, show(numbers) { paint(numbers)((map.image as HTMLCanvasElement).getContext('2d')!); map.needsUpdate = true; } };
}
