import { clamp, smoothstep } from '../core/math';
import type { Level } from '../player/controller';
import type { Seat } from '../player/seats';
import { boxAt, PANELLING, type Box } from './colliders';
import { GROUND_BOUNDS, HALL_BOUNDS } from './hall';
import { HALL, STAIRS, UP, WELL } from './layout';
import { ROOM } from './room';

const { first: FLIGHT1, second: FLIGHT2, steps: STEPS } = STAIRS;
const STAIR_AREA = { x0: -0.2, x1: HALL.x1, z0: -1, z1: HALL.z1 };
const KNEE = 0.45, OPEN = 0.5, NOSING = 0.026, NEAR = 0.6;
export const RISER = UP / 2 / STEPS;

export const stairHeight = (x: number, z: number): number => {
  if (x >= FLIGHT1.x0) return z < FLIGHT1.z1 ? (UP / 2) * clamp((z - FLIGHT1.z0) / (FLIGHT1.z1 - FLIGHT1.z0), 0, 1) : UP / 2;
  return UP / 2 + (UP / 2) * clamp((FLIGHT2.x0 - x) / (FLIGHT2.x0 - FLIGHT2.x1), 0, 1);
};

const onFlight = (x: number, z: number): boolean => x >= FLIGHT1.x0 && x <= FLIGHT1.x1 && z >= STAIR_AREA.z0 && z <= FLIGHT2.z1;
const onTop = (x: number, z: number): boolean => z >= FLIGHT2.z0 && z <= FLIGHT2.z1 && x >= STAIR_AREA.x0 && x <= FLIGHT1.x0;
const groundAt = (x: number, z: number, floor: number): number => (onFlight(x, z) || onTop(x, z) ? stairHeight(x, z) : floor);

const stepsUp = (along: number, whole: number): number => RISER * clamp(Math.floor(((along + NOSING) / whole) * STEPS) + 1, 0, STEPS);
export const treadAt = (x: number, z: number, floor: number): number => {
  const y = onFlight(x, z) ? stepsUp(z - FLIGHT1.z0, FLIGHT1.z1 - FLIGHT1.z0) : onTop(x, z) ? UP / 2 + stepsUp(FLIGHT2.x0 - x, FLIGHT2.x0 - FLIGHT2.x1) : floor;
  return Math.abs(y - floor) < NEAR ? y : floor;
};

const BROW = 0.15, CLEAR = 0.75, BRUSH = 0.03;
export const headroomAt = (x: number, z: number, floor: number): number => {
  if (floor > UP / 2 || !onFlight(x, z)) return Infinity;
  const out = smoothstep(WELL.z0 + BROW, WELL.z0 + CLEAR, z);
  return out === 1 ? Infinity : HALL.height - BRUSH - RISER - floor + out;
};

export const tailLiftAt = (x: number, z: number, yaw: number, floor: number, reach: number): number => {
  let lift = 0;
  for (const f of [0.35, 0.65, 0.95]) {
    const d = reach * f, rise = groundAt(x - Math.sin(yaw) * d, z - Math.cos(yaw) * d, floor) - floor;
    if (rise > 0.02) lift = Math.max(lift, Math.atan2(rise + 0.1, d));
  }
  return Math.min(1.2, lift);
};

const overlapsArea = (b: Box, x0: number, x1: number, z0: number, z1: number): boolean => b.maxX > x0 && b.minX < x1 && b.maxZ > z0 && b.minZ < z1;
const isFlight1 = (b: Box): boolean => overlapsArea(b, FLIGHT1.x0, FLIGHT1.x1, FLIGHT1.z0, FLIGHT1.z0 + 0.01);
const isWellRail = (b: Box): boolean => overlapsArea(b, FLIGHT2.x1, FLIGHT2.x0, FLIGHT2.z0, FLIGHT2.z1);

interface Furnished { boxes: Box[]; seats: Seat[] }
export interface Storeys { hall: Level; room: Level; stairs: Level }
export const storeys = (hall: Furnished, room: Furnished): Storeys => ({
  hall: {
    bounds: GROUND_BOUNDS, seats: hall.seats,
    tailBoxes: hall.boxes.map((b) => (isFlight1(b) ? { ...b, minZ: FLIGHT1.z0 + (KNEE / (UP / 2)) * (FLIGHT1.z1 - FLIGHT1.z0) } : b)),
    boxes: hall.boxes.flatMap((b) => (isFlight1(b) ? [
      { ...b, minZ: FLIGHT1.z0 + OPEN },
      { minX: FLIGHT1.x0, maxX: FLIGHT1.x0 + PANELLING, minZ: FLIGHT1.z0, maxZ: FLIGHT1.z0 + OPEN, height: 1 },
    ] : [b])),
  },
  room: {
    bounds: ROOM, seats: room.seats,
    tailBoxes: room.boxes.flatMap((b) => (isWellRail(b) ? [{ ...b, maxZ: FLIGHT2.z0 }] : [b])),
    boxes: room.boxes.flatMap((b) => (isWellRail(b) ? [
      { ...b, maxZ: FLIGHT2.z0 + PANELLING },
      { ...b, minX: FLIGHT2.x1 + OPEN, minZ: FLIGHT2.z0 + PANELLING },
    ] : [b])),
  },
  stairs: {
    boxes: [boxAt((STAIR_AREA.x0 + FLIGHT1.x0 + PANELLING) / 2, (STAIR_AREA.z0 + FLIGHT2.z0 + PANELLING) / 2, FLIGHT1.x0 + PANELLING - STAIR_AREA.x0, FLIGHT2.z0 + PANELLING - STAIR_AREA.z0, UP + ROOM.height)],
    bounds: { x: (STAIR_AREA.x0 + STAIR_AREA.x1) / 2, halfWidth: (STAIR_AREA.x1 - STAIR_AREA.x0) / 2, z: (STAIR_AREA.z0 + STAIR_AREA.z1) / 2, halfDepth: (STAIR_AREA.z1 - STAIR_AREA.z0) / 2, height: UP + ROOM.height },
    seats: [],
    height: stairHeight,
    view: { boxes: [], bounds: { ...HALL_BOUNDS, height: UP + ROOM.height } },
  },
});

export const closeStairs = ({ hall }: Storeys): (() => void) => {
  const gate: Box = { minX: FLIGHT1.x0, maxX: FLIGHT1.x1, minZ: FLIGHT1.z0, maxZ: FLIGHT1.z0 + OPEN, height: UP };
  const boxes = hall.boxes as Box[];
  boxes.push(gate);
  return () => { const at = boxes.indexOf(gate); if (at >= 0) boxes.splice(at, 1); };
};
export const atStairs = (x: number, z: number): boolean => x > FLIGHT1.x0 && x < FLIGHT1.x1 && z > FLIGHT1.z0 - NEAR && z < FLIGHT1.z0;

export const crossing = (at: Level, all: Storeys, to: { x: number; z: number }): Level => {
  if (at === all.hall) return to.z > FLIGHT1.z0 && to.x > FLIGHT1.x0 && to.x < FLIGHT1.x1 ? all.stairs : at;
  if (at === all.room) return to.x > FLIGHT2.x1 && to.z > FLIGHT2.z0 && to.z < FLIGHT2.z1 ? all.stairs : at;
  return to.z < FLIGHT1.z0 ? all.hall : to.x < FLIGHT2.x1 ? all.room : at;
};
