/** A place to sit. `y` is the height of the cushion top. */
export interface Seat {
  id: number;
  x: number; y: number; z: number;
  /** Direction the sitter faces. */
  yaw: number;
  /** Which side a sitter's tail goes: 1 to their left, -1 to their right. */
  tail: 1 | -1;
  /** Half the clear width a sitter has here. */
  width: number;
  /** From the sitter forward to the cushion's front edge. */
  front: number;
  /** How far the armrest on the tail's side stands above the cushion. */
  arm: number;
  /** A stool or a small chair: how far out its cushion ends. A sitter's tail hangs down past it. */
  open?: number;
  /** A big leather cushion, which creaks. */
  leather?: true;
  occupant: string | null;
  /** Where a sitter comes to it from, and gets up to, if not from in front of it. */
  stand?: { x: number; z: number };
}

/** The closest empty seat within `maxDist` of a point on the floor, if any. */
export function nearestFreeSeat(seats: readonly Seat[], x: number, z: number, maxDist = 1.5): Seat | null {
  let best: Seat | null = null, bestDist = maxDist;
  for (const s of seats) {
    if (s.occupant) continue;
    const d = Math.hypot(s.x - x, s.z - z);
    if (d < bestDist) { bestDist = d; best = s; }
  }
  return best;
}

/** Of two things in reach of `from`, whether `a` is nearer the middle of the view than `b`. The view looks along -(sin, cos) of `yaw` (camera.ts). */
export function looksAt(from: { x: number; z: number }, yaw: number, a: { x: number; z: number }, b: { x: number; z: number }): boolean {
  const ahead = (p: { x: number; z: number }): number => {
    const dx = p.x - from.x, dz = p.z - from.z;
    return -(dx * Math.sin(yaw) + dz * Math.cos(yaw)) / (Math.hypot(dx, dz) || 1);
  };
  return ahead(a) > ahead(b);
}

/** Where to stand after getting up: just in front of the seat, or where it says. */
export function standPoint(seat: Seat, clearance = 0.95): { x: number; z: number } {
  if (seat.stand) return { ...seat.stand };
  return { x: seat.x + Math.sin(seat.yaw) * clearance, z: seat.z + Math.cos(seat.yaw) * clearance };
}
