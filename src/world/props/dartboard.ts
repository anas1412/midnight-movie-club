import { CircleGeometry, CylinderGeometry, Group, MeshStandardMaterial, PlaneGeometry, TorusGeometry, type CanvasTexture } from 'three';
import { add, rbox } from '../../render/geometry';
import type { Materials } from '../../render/materials/library';
import { PALETTE } from '../prop';
import { drawn, SERIF } from './signs';

export const DARTS = { x: 3.5, y: 1.73, throw: 2.37, face: 0.0855 };
export const RINGS = { bull: 0.00635, outer: 0.016, treble: [0.099, 0.107], double: [0.162, 0.17], edge: 0.2255 } as const;
export const SECTORS = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5] as const;

export function dartboard(mats: Materials): Group {
  const g = new Group(), wood = mats.wood(PALETTE.walnut, 0.9), R = RINGS.edge;
  const face = drawn(1024, 1024, (c) => {
    const S = 512 / R, step = Math.PI / 10;
    c.translate(512, 512); c.fillStyle = '#120f0d'; c.beginPath(); c.arc(0, 0, 512, 0, 7); c.fill();
    const band = (from: number, to: number, i: number, paint: string): void => {
      const a = i * step - Math.PI / 2;
      c.fillStyle = paint; c.beginPath(); c.arc(0, 0, to * S, a - step / 2, a + step / 2); c.arc(0, 0, from * S, a + step / 2, a - step / 2, true); c.fill();
      c.strokeStyle = '#b9b2a0'; c.lineWidth = 2; c.stroke();
    };
    SECTORS.forEach((n, i) => {
      const plain = i % 2 ? '#e0cfa2' : '#17130f', bright = i % 2 ? '#1f7a4a' : '#a01c20', a = i * step - Math.PI / 2;
      band(RINGS.outer, RINGS.treble[0], i, plain); band(RINGS.treble[0], RINGS.treble[1], i, bright);
      band(RINGS.treble[1], RINGS.double[0], i, plain); band(RINGS.double[0], RINGS.double[1], i, bright);
      c.fillStyle = '#e8dfc8'; c.font = `700 62px ${SERIF}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(String(n), Math.cos(a) * 0.198 * S, Math.sin(a) * 0.198 * S);
    });
    c.fillStyle = '#1f7a4a'; c.beginPath(); c.arc(0, 0, RINGS.outer * S, 0, 7); c.fill();
    c.fillStyle = '#a01c20'; c.beginPath(); c.arc(0, 0, RINGS.bull * S, 0, 7); c.fill();
  });
  add(g, rbox(0.62, 0.7, 0.05, 0.01), mats.felt(PALETTE.green), { z: 0.025 });
  for (const s of [-1, 1]) {
    const door = new Group();
    door.position.set(s * 0.31, 0, 0.05); door.rotation.y = s * 0.55; g.add(door);
    add(door, rbox(0.31, 0.7, 0.03, 0.006), wood, { x: s * 0.155 });
    add(door, rbox(0.24, 0.6, 0.012, 0.006), mats.felt(PALETTE.green), { x: s * 0.155, z: 0.014, cast: false });
  }
  for (const y of [-0.36, 0.36]) add(g, rbox(0.66, 0.03, 0.09, 0.006), wood, { y, z: 0.04 });
  add(g, new CylinderGeometry(R, R, 0.036, 48).rotateX(Math.PI / 2), mats.bakelite, { z: 0.066 });
  add(g, new CircleGeometry(R, 64), new MeshStandardMaterial({ map: face, roughness: 0.85 }), { z: DARTS.face, cast: false });
  add(g, new TorusGeometry(R, 0.006, 8, 64), mats.iron, { z: DARTS.face, cast: false });
  return g;
}

export interface Slate { object: Group; write(paint: (g: CanvasRenderingContext2D, w: number, h: number) => void): void }
export function slate(mats: Materials): Slate {
  const g = new Group(), wood = mats.wood(PALETTE.walnut, 0.9), W = 0.74, H = 1, face = new Group();
  for (const s of [-1, 1]) {
    add(g, rbox(0.05, H + 0.1, 0.04, 0.008), wood, { x: s * (W / 2 + 0.02), z: 0.02 });
    add(g, rbox(W, 0.05, 0.04, 0.008), wood, { y: s * (H / 2 + 0.02), z: 0.02 });
  }
  add(g, rbox(W, 0.012, 0.06, 0.004), wood, { y: -H / 2 - 0.01, z: 0.05 });
  add(g, rbox(0.07, 0.012, 0.012, 0.004), mats.paper, { x: -0.2, y: -H / 2 + 0.002, z: 0.06, cast: false });
  face.userData.dynamic = true; g.add(face);
  const clean = (c: CanvasRenderingContext2D): void => {
    c.globalAlpha = 1; c.fillStyle = '#1b2422'; c.fillRect(0, 0, 1110, 1500);
    c.globalAlpha = 0.05; c.fillStyle = '#ffffff';
    for (let i = 0; i < 60; i++) c.fillRect((i * 193) % 1110, (i * 331) % 1500, 260, 14);
    c.globalAlpha = 1;
  };
  const map: CanvasTexture = drawn(1110, 1500, clean);
  add(face, new PlaneGeometry(W, H), new MeshStandardMaterial({ map, roughness: 0.95, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.35 }), { z: 0.016, cast: false });
  return { object: g, write(paint) { const c = (map.image as HTMLCanvasElement).getContext('2d')!; c.setTransform(1, 0, 0, 1, 0, 0); clean(c); paint(c, 1110, 1500); map.needsUpdate = true; } };
}
export function chalk(c: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, ink = '#e9e4d4', room = 1000): void {
  c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.fillStyle = ink;
  c.font = `italic 600 ${size}px ${SERIF}`;
  const wide = c.measureText(text).width;
  if (wide > room) c.font = `italic 600 ${Math.floor((size * room) / wide)}px ${SERIF}`;
  c.fillText(text, x, y);
}
