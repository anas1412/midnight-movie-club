export interface Seat {
  id: number;
  x: number; y: number; z: number;
  yaw: number;
  tail: 1 | -1;
  width: number;
  front: number;
  arm: number;
  open?: number;
  occupant: string | null;
  stand?: { x: number; z: number };
}

export function nearestFreeSeat(seats: readonly Seat[], x: number, z: number, maxDist = 1.5): Seat | null {
  let best: Seat | null = null, bestDist = maxDist;
  for (const s of seats) {
    if (s.occupant) continue;
    const d = Math.hypot(s.x - x, s.z - z);
    if (d < bestDist) { bestDist = d; best = s; }
  }
  return best;
}

export function looksAt(from: { x: number; z: number }, yaw: number, a: { x: number; z: number }, b: { x: number; z: number }): boolean {
  const ahead = (p: { x: number; z: number }): number => {
    const dx = p.x - from.x, dz = p.z - from.z;
    return -(dx * Math.sin(yaw) + dz * Math.cos(yaw)) / (Math.hypot(dx, dz) || 1);
  };
  return ahead(a) > ahead(b);
}

export function standPoint(seat: Seat, clearance = 0.95): { x: number; z: number } {
  if (seat.stand) return { ...seat.stand };
  return { x: seat.x + Math.sin(seat.yaw) * clearance, z: seat.z + Math.cos(seat.yaw) * clearance };
}
