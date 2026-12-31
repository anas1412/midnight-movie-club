import { lerp } from '../core/math';
import { CHESS } from '../world/props/chess-table';

export const PLATES = [0.1, 0.112, 0.094, 0.106, 0.108] as const, ROW = 0.266, GAP = 0.004, DEEP = 0.036;
export const CARD = { w: 0.216, h: 0.146, lean: 0.6, x: 0.362, z: -0.1 };
const VIEWS = [{ y: 0.54, at: 0.06 }, { y: 0.32, at: 0.05 }] as const;
const EYE = 0.424, BEHIND = 0.03, CLOSEST = 1.04, EDGE = 0.97, HALF = Math.tan((52 * Math.PI) / 360);

export const wideRow = PLATES.reduce((a, b) => a + b + GAP, -GAP);
export interface Look { y: number; z: number; at: number }
export function lookFrom(low: number, brow = 0): Look {
  const [a, b] = VIEWS;
  return { y: lerp(a.y, b.y, low), z: Math.min(EYE, CHESS.chair - BEHIND - brow), at: lerp(a.at, b.at, low) };
}
export function mustShow(): [number, number, number][] {
  const side = CARD.x + CARD.w / 2 + 0.004;
  return [...[-1, 1].map((s): [number, number, number] => [(s * wideRow) / 2, 0, ROW + DEEP / 2]), [side, 0, CARD.z], [side, 0.006 + CARD.h * Math.cos(CARD.lean), CARD.z - CARD.h * Math.sin(CARD.lean)], [0, 0.096, -3.5 * CHESS.square]];
}
export function onScreen({ y, z, at }: Look, [px, py, pz]: readonly [number, number, number], wide: number, zoom: number): { x: number; y: number } {
  const long = Math.hypot(y, z - at), down = y / long, ahead = (z - at) / long, dy = py - y, dz = z - pz, deep = dz * ahead - dy * down;
  return { x: (px / deep / HALF / wide) * zoom, y: ((dy * ahead + dz * down) / deep / HALF) * zoom };
}
export function zoomFor(look: Look, wide: number): number {
  return Math.min(CLOSEST, ...mustShow().map((p) => { const { x, y } = onScreen(look, p, wide, 1); return EDGE / Math.max(Math.abs(x), Math.abs(y)); }));
}
