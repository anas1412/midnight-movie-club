import { BoxGeometry, CylinderGeometry, Group, MeshStandardMaterial, PlaneGeometry } from 'three';
import { seeded } from '../../core/math';
import { add, mould, rbox, turned, worldUV } from '../../render/geometry';
import type { Materials } from '../../render/materials/library';
import { PALETTE, type Prop } from '../prop';
import { drawn } from './signs';

export const CHESS = { x: -1.95, z: -6.05, yaw: -0.51, w: 1.12, d: 0.67, top: 0.8, square: 0.052, chair: 0.6, clock: 0.415, pad: -0.325, book: -0.475 };
export const atChess = (x: number, z: number): { x: number; z: number } => { const c = Math.cos(CHESS.yaw), s = Math.sin(CHESS.yaw); return { x: CHESS.x + x * c + z * s, z: CHESS.z - x * s + z * c }; };
export const chessChair = (i: number): { x: number; z: number; yaw: number } => ({ ...atChess(0, i ? CHESS.chair : -CHESS.chair), yaw: CHESS.yaw + (i ? Math.PI : 0) });
export const CHESS_RULES = atChess(CHESS.book, 0);

export function chessTable(mats: Materials): Prop {
  const g = new Group(), wood = mats.wood(PALETTE.walnut, 0.95), dark = mats.wood(PALETTE.mahogany, 0.95), { w, d, top, square } = CHESS, B = square * 8, rim = 0.034;
  add(g, rbox(w, 0.026, d, 0.01), wood, { y: top - 0.013 });
  add(g, mould(w - 0.03, d - 0.03, [[0, top - 0.026], [0.004, top - 0.032], [-0.004, top - 0.04], [-0.016, top - 0.044]]), dark, { cast: false });
  for (const s of [-1, 1]) { add(g, rbox(w - 0.1, 0.062, 0.02, 0.003), wood, { y: top - 0.062, z: s * (d / 2 - 0.05) }); add(g, rbox(0.02, 0.062, d - 0.1, 0.003), wood, { x: s * (w / 2 - 0.05), y: top - 0.062 }); }
  for (const s of [-1, 1]) {
    add(g, rbox(0.3, 0.042, 0.008, 0.003), dark, { x: s * 0.22, y: top - 0.062, z: s * (d / 2 - 0.038) });
    add(g, turned([[0, 0], [0.004, 0], [0.0045, 0.008], [0.009, 0.013], [0.009, 0.018], [0, 0.021]], 16).rotateX(s * Math.PI / 2), mats.brass, { x: s * 0.22, y: top - 0.062, z: s * (d / 2 - 0.034), cast: false });
  }
  const leg = turned([[0, 0], [0.013, 0], [0.017, 0.012], [0.013, 0.03], [0.011, 0.04], [0.017, 0.2], [0.022, 0.42], [0.024, 0.5], [0.015, 0.515], [0.027, 0.53], [0.027, 0.542], [0.017, 0.552], [0.024, 0.64], [0, 0.64]], 20);
  for (const x of [-1, 1]) for (const z of [-1, 1]) {
    const at = { x: x * (w / 2 - 0.055), z: z * (d / 2 - 0.055) };
    add(g, leg, wood, { ...at, y: 0.02 }); add(g, rbox(0.05, 0.14, 0.05, 0.004), wood, { ...at, y: top - 0.1 });
    add(g, turned([[0, 0], [0.012, 0], [0.015, 0.01], [0.014, 0.03], [0, 0.03]], 16), mats.brass, at);
  }
  const face = drawn(1536, 1536, (c, W) => {
    const r = seeded(64), one = W / 8;
    for (let f = 0; f < 8; f++) for (let k = 0; k < 8; k++) {
      const black = (f + k) % 2 === 0, x = f * one, y = (7 - k) * one, tone = r();
      c.save(); c.beginPath(); c.rect(x, y, one, one); c.clip();
      c.fillStyle = black ? `hsl(${18 + tone * 5} 46% ${15 + tone * 4}%)` : `hsl(${34 + tone * 4} 50% ${61 + tone * 6}%)`; c.fillRect(x, y, one, one);
      for (let i = 0; i < 46; i++) {
        const at = x + r() * one, bend = (r() - 0.5) * 16;
        c.strokeStyle = black ? (r() < 0.5 ? '#120904' : '#6b3a20') : (r() < 0.6 ? '#8d6334' : '#f1d9a4'); c.globalAlpha = 0.08 + r() * 0.2; c.lineWidth = 0.6 + r() * 2.6;
        c.beginPath(); c.moveTo(at, y); c.bezierCurveTo(at + bend, y + one * 0.3, at - bend, y + one * 0.7, at + bend * 0.4, y + one); c.stroke();
      }
      c.globalAlpha = 0.5; c.strokeStyle = '#1a0e07'; c.lineWidth = 1.6; c.strokeRect(x, y, one, one); c.restore();
    }
  });
  add(g, new PlaneGeometry(B, B).rotateX(-Math.PI / 2), new MeshStandardMaterial({ map: face, roughness: 0.32, envMapIntensity: 0.8 }), { y: top + 0.0008, cast: false });
  for (const s of [-1, 1]) {
    add(g, new BoxGeometry(B + 0.004, 0.0016, 0.002), mats.brass, { y: top + 0.0004, z: s * (B / 2 + 0.001), cast: false }); add(g, new BoxGeometry(0.002, 0.0016, B + 0.004), mats.brass, { x: s * (B / 2 + 0.001), y: top + 0.0004, cast: false });
    add(g, worldUV(new BoxGeometry(B + rim * 2, 0.001, rim - 0.002)), dark, { y: top + 0.0007, z: s * (B / 2 + rim / 2 + 0.001), cast: false }); add(g, worldUV(new BoxGeometry(rim - 0.002, 0.001, B)), dark, { x: s * (B / 2 + rim / 2 + 0.001), y: top + 0.0007, cast: false });
  }
  const x = CHESS.clock, tilt = 0.6;
  add(g, rbox(0.062, 0.012, 0.21, 0.004), dark, { x: x + 0.004, y: top + 0.006 });
  const body = new Group(); body.position.set(x, top + 0.012, 0); g.add(body);
  add(body, rbox(0.05, 0.082, 0.194, 0.008), dark, { x: 0.006, y: 0.042, rz: -tilt * 0.35 });
  for (const s of [-1, 1]) add(body, new CylinderGeometry(0.0025, 0.0025, 0.03, 8), mats.brass, { x: 0.024, y: 0.09, z: s * 0.05, cast: false });
  return { object: g, seats: [], boxes: [{ x: 0, z: 0, w, d, h: top }] };
}
