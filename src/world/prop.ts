import type { Group } from 'three';

export interface LocalBox { x: number; z: number; w: number; d: number; h: number }
export interface LocalSeat {
  x: number; y: number; z: number;
  tail: 1 | -1;
  width: number;
  front: number;
  arm: number;
  open?: number;
  from?: [x: number, z: number];
}

export interface Prop {
  object: Group;
  boxes: LocalBox[];
  seats: LocalSeat[];
}

export const PALETTE = {
  soot: 0x1b1410, walnut: 0x4a2f1e, oak: 0x7a5236, mahogany: 0x5a2416,
  oxblood: 0x6e1423, green: 0x1f4d35, mustard: 0xb98a2e, cream: 0xe6d8b8, navy: 0x1c2236, midnight: 0x1b2f52,
} as const;
