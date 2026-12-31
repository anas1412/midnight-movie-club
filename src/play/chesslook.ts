import { lerp } from '../core/math';
import { CHESS } from '../world/props/chess-table';

export const PLATES = [0.1, 0.112, 0.094, 0.106, 0.108] as const, ROW = 0.266, GAP = 0.004, DEEP = 0.036;
export const CARD = { w: 0.166, h: 0.112, yaw: 0.3, lean: 0.75 };
const VIEWS = [{ y: 0.54, at: 0.06, card: { x: 0.335, z: 0.13 } }, { y: 0.32, at: 0.05, card: { x: 0.33, z: -0.03 } }] as const;
const EYE = 0.424, BEHIND = 0.03, CLOSEST = 1.04, EDGE = 0.97, HALF = Math.tan((52 * Math.PI) / 360);

export const wideRow = PLATES.reduce((a, b) => a + b + GAP, -GAP);
export interface Look { y: number; z: number; at: number; card: { x: number; z: number } }
export function lookFrom(low: number, brow = 0): Look {
  const [a, b] = VIEWS;
  return { y: lerp(a.y, b.y, low), z: Math.min(EYE, CHESS.chair - BEHIND - brow), at: lerp(a.at, b.at, low), card: { x: lerp(a.card.x, b.card.x, low), z: lerp(a.card.z, b.card.z, low) } };
}
export function mustShow({ card }: Look): [number, number, number][] {
  const { sin, cos } = Math, side = (CARD.w / 2) * cos(CARD.yaw), turn = (CARD.w / 2) * sin(CARD.yaw), up = 0.006 + CARD.h * cos(CARD.lean), back = CARD.h * sin(CARD.lean);
  return [...[-1, 1].map((s): [number, number, number] => [(s * wideRow) / 2, 0, ROW + DEEP / 2]), [card.x + side, 0, card.z + turn], [card.x + side + back * sin(CARD.yaw), up, card.z + turn], [card.x + side, 0, card.z - turn], [0, 0.096, -3.5 * CHESS.square]];
}
export function onScreen({ y, z, at }: Look, [px, py, pz]: readonly [number, number, number], wide: number, zoom: number): { x: number; y: number } {
  const long = Math.hypot(y, z - at), down = y / long, ahead = (z - at) / long, dy = py - y, dz = z - pz, deep = dz * ahead - dy * down;
  return { x: (px / deep / HALF / wide) * zoom, y: ((dy * ahead + dz * down) / deep / HALF) * zoom };
}
export function zoomFor(look: Look, wide: number): number {
  return Math.min(CLOSEST, ...mustShow(look).map((p) => { const { x, y } = onScreen(look, p, wide, 1); return EDGE / Math.max(Math.abs(x), Math.abs(y)); }));
}
