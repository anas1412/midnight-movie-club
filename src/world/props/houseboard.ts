import { Group } from 'three';
import { add, frame, rbox, turned } from '../../render/geometry';
import type { Materials } from '../../render/materials/library';
import { mergeStatic } from '../../render/merge';
import { PALETTE } from '../prop';

export const HOUSEBOARD = { w: 0.98, h: 1.2 };

export function houseBoard(mats: Materials): Group {
  const g = new Group(), { w, h } = HOUSEBOARD, wood = mats.wood(PALETTE.mahogany, 0.9), { brass } = mats;
  add(g, frame(w, h, [[0.07, 0], [0.07, 0.014], [0.058, 0.026], [0.042, 0.029], [0.03, 0.044], [0.012, 0.044], [0, 0.034]]), wood, { cast: false });
  add(g, frame(w, h, [[0.005, 0.0445], [0, 0.048], [-0.008, 0.04]]), brass, { cast: false });
  add(g, rbox(w + 0.02, h + 0.02, 0.012, 0.003), mats.felt(PALETTE.oxblood), { z: 0.024, cast: false });
  add(g, rbox(w * 0.62, 0.05, 0.04, 0.012), wood, { y: h / 2 + 0.085, z: 0.022, cast: false });
  for (const s of [-1, 1]) {
    add(g, turned([[0, 0], [0.018, 0.002], [0.024, 0.014], [0.016, 0.028], [0.022, 0.044], [0.01, 0.062], [0, 0.066]], 16), brass, { x: s * (w / 2 + 0.03), y: h / 2 + 0.07, z: 0.024, cast: false });
    for (const e of [-1, 1]) add(g, rbox(0.05, 0.05, 0.006, 0.002), brass, { x: s * (w / 2 + 0.034), y: e * (h / 2 + 0.034), z: 0.036, cast: false });
  }
  mergeStatic(g);
  g.userData.dynamic = true;
  return g;
}
