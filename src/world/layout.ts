export interface Placement { prop: string; x: number; z: number; yaw: number }

const toward = (x: number, z: number, tx: number, tz: number): number => Math.atan2(tx - x, tz - z);

const MINI = { x: -4.5, z: 1.5, yaw: Math.PI / 2 };

export const COCKTAIL = { x: 0, z: -0.83, w: 1.24, d: 0.74, h: 0.42 };

export const LAYOUT: Placement[] = [
  { prop: 'futon', x: -2.3, z: 0.5, yaw: 2.15 },
  { prop: 'futon', x: 2.3, z: 0.5, yaw: -2.15 },
  { prop: 'futon', x: -3.22, z: -1.7, yaw: 1.7 },
  { prop: 'futon', x: 3.22, z: -1.7, yaw: -1.7 },
  { prop: 'cocktail', x: COCKTAIL.x, z: COCKTAIL.z, yaw: 0 },
  { prop: 'popcorn', x: -3.5, z: -0.02, yaw: 0.4 },
  { prop: 'champagne', x: 3.5, z: -0.02, yaw: -0.4 },
  { prop: 'bookshelf', x: 4.3, z: -1.95, yaw: -Math.PI / 2 },
  { prop: 'cornerPalm', x: 3.78, z: -3.32, yaw: 0 },
  { prop: 'lampA', x: -4.14, z: 0.1, yaw: 0 },
  { prop: 'lampB', x: 4.12, z: 1.95, yaw: 0 },
  { prop: 'gramophone', x: -3.85, z: 3.2, yaw: toward(-3.85, 3.2, 0, 0) },
  { prop: 'palm', x: -4.08, z: -2.82, yaw: 0 },
  { prop: 'minibar', ...MINI },
];

export const UP = 3.4;

export const WELL = { x0: 0.9, x1: 4.5, z0: 2.2, z1: 4.0 };

export const COFFEE_BAR = { x: -0.85, z: 4 }, POPCORN = { x: -2.1, z: 4 };

export const FIXTURES = [
  { x: -4.36, z: -1.3, w: 0.28, d: 2.1, h: 2.9 },
  { x: (WELL.x0 + WELL.x1) / 2, z: (WELL.z0 + WELL.z1) / 2, w: WELL.x1 - WELL.x0, d: WELL.z1 - WELL.z0, h: 1.0 },
  { x: COFFEE_BAR.x, z: COFFEE_BAR.z - 0.23, w: 1.36, d: 0.48, h: 1.3 },
  { x: POPCORN.x, z: POPCORN.z - 0.3, w: 0.84, d: 0.52, h: 1.6 },
];

export const STANDING = [
  { x: 0, z: 2.7 }, { x: -0.78, z: 2.86 }, { x: -1.54, z: 2.86 }, { x: -2.3, z: 2.86 }, { x: 0.1, z: 1.9 },
  { x: -3.05, z: 2.86 }, { x: -1.92, z: 2.1 }, { x: -2.68, z: 2.1 }, { x: -3.44, z: 2.1 },
].map((p) => ({ ...p, yaw: Math.PI }));

export const SPAWN = { x: 0, z: 2.7, yaw: Math.PI };

export const HALL = { x0: -2.6, x1: 4.5, z0: -1, z1: 4.0, height: 3.1 };

export const GROUND_FLOOR = { x0: -4.5, x1: 4.5, z0: -4, z1: 4 };
export const PARTITION = 0.16;
export const GAMES = { x0: -4.5, x1: 4.5, z0: -11, z1: -4.5, door: { x: 0.74, w: 0.96, h: 2.12 } };
export const ARCH = { x: 2.55, w: 1.3, h: 2.42 };

export interface Counter { x: number; z: number; yaw: number; half: number; reach: number }
export const COUNTERS: { below: Counter; above: Counter } = {
  below: { x: ARCH.x, z: GROUND_FLOOR.z0 + 0.52, yaw: 0, half: 1.05, reach: 1.15 },
  above: { ...MINI, half: 0.3, reach: 1 },
};

export const STAIRS = {
  foot: { x: 4.0, z: -0.25 },
  first: { x0: 3.5, x1: 4.5, z0: 0.2, z1: 3.0 },
  landing: { x0: 3.5, x1: 4.5, z0: 3.0, z1: 4.0, y: UP / 2 },
  second: { x0: 3.5, x1: 0.9, z0: 3.0, z1: 4.0 },
  steps: 10,
};

export const HALL_PALM = { x: STAIRS.first.x0 - 0.3, z: STAIRS.second.z0 - 0.3 };
export const CLOCK = { x: 1.22, z: STAIRS.second.z0 - 0.045, yaw: Math.PI };

export const STAIR_PATH = [
  { x: STAIRS.foot.x, z: STAIRS.foot.z, y: 0 },
  { x: 4.0, z: STAIRS.first.z0, y: 0 },
  { x: 4.0, z: STAIRS.first.z1, y: UP / 2 },
  { x: 4.0, z: 3.5, y: UP / 2 },
  { x: STAIRS.second.x0, z: 3.5, y: UP / 2 },
  { x: STAIRS.second.x1, z: 3.5, y: UP },
  { x: 0.45, z: 3.2, y: UP },
];

export const MIRROR = { x: HALL.x0, z: 1.6, yaw: Math.PI / 2, stand: { x: HALL.x0 + 1.05, z: 1.6 }, reach: 1.1 };

export const WALL = 0.14, FACADE = 0.16;

export const DOOR = { w: 0.98, h: 2.1 };

export const CINEMA_WINDOW = { y: UP + 1.75, z: -1.3, w: 1.3, h: 1.7 };

export const DOORWAY = { w: DOOR.w + 0.05, h: DOOR.h + 0.025, depth: WALL + FACADE };

export const PORCH = { x: 1.12, z: 4.85 };
