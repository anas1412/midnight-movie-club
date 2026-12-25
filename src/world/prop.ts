import type { Group } from 'three';

/** A collision footprint in the prop's own space. */
export interface LocalBox { x: number; z: number; w: number; d: number; h: number }
/** A seat in the prop's own space. The sitter faces the prop's +Z. */
export interface LocalSeat {
  x: number; y: number; z: number;
  /** Which side a sitter's tail goes: 1 to their left (+x), -1 to their right. */
  tail: 1 | -1;
  /** Half the clear width a sitter has between armrests, wings or a neighbour. */
  width: number;
  /** From the sitter forward to the front edge of the cushion. */
  front: number;
  /** How far the armrest on the tail's side stands above the cushion. */
  arm: number;
  /** A stool or a small chair, with no room for a tail beside the sitter: how far out its cushion ends, for the tail to hang down past. */
  open?: number;
  /** A big leather cushion, which gives and creaks under a sitter. */
  leather?: true;
  /** Where a sitter comes to it from and gets up to, off its middle (x, z), if not from in front: a table or a piano is there. */
  from?: [x: number, z: number];
}

/** A piece of furniture: what to draw, what to bump into, where to sit. */
export interface Prop {
  object: Group;
  boxes: LocalBox[];
  seats: LocalSeat[];
}

export const PALETTE = {
  soot: 0x1b1410, walnut: 0x4a2f1e, oak: 0x7a5236, mahogany: 0x5a2416,
  oxblood: 0x6e1423, green: 0x1f4d35, mustard: 0xb98a2e, cream: 0xe6d8b8, navy: 0x1c2236,
} as const;
