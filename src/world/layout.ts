/** Where every piece of furniture stands. Metres; yaw 0 faces +Z, the screen wall is at -Z. */
export interface Placement { prop: string; x: number; z: number; yaw: number }

const toward = (x: number, z: number, tx: number, tz: number): number => Math.atan2(tx - x, tz - z);

// Four sofas along one curve round a footstool, open to the screen, a metre between each and the next. Nobody sits behind anybody's back. The stairs come up behind the seats, so the way in is between
// the two at the back, with the picture straight ahead; and every sofa has room before it to stand up and walk past.
export const LAYOUT: Placement[] = [
  { prop: 'futon', x: -1.69, z: 1.18, yaw: 2.75 },
  { prop: 'futon', x: 1.69, z: 1.18, yaw: -2.75 },
  { prop: 'futon', x: -3.22, z: -1.7, yaw: 1.7 },
  { prop: 'futon', x: 3.22, z: -1.7, yaw: -1.7 },
  { prop: 'ottoman', x: 0, z: -0.83, yaw: 0 },
  // Something to eat and something to drink in the bend, in reach of the sofas either side.
  { prop: 'popcorn', x: -3.14, z: 0.52, yaw: 0.4 },
  { prop: 'champagne', x: 3.14, z: 0.52, yaw: -0.4 },
  { prop: 'bookshelf', x: 4.3, z: -1.95, yaw: -Math.PI / 2 },
  { prop: 'tv', x: 3.45, z: -3.3, yaw: toward(3.45, -3.3, 0.5, 0.5) },
  { prop: 'lampA', x: -4.12, z: -3.62, yaw: 0 },
  { prop: 'lampB', x: 4.12, z: 1.95, yaw: 0 },
  { prop: 'gramophone', x: -3.85, z: 3.2, yaw: toward(-3.85, 3.2, 0, 0) },
  { prop: 'palm', x: -4.08, z: 2.05, yaw: 0 },
];

/** How high the cinema's floor is, on the first floor of the house. Metres above the hall's floor. */
export const UP = 3.4;

/**
 * The stairwell in the cinema's floor, in the back corner on the right as you face the screen: the
 * top of the stairs from the hall comes up through it. Railed round, open where the stairs arrive.
 */
export const WELL = { x0: 0.9, x1: 4.5, z0: 2.2, z1: 4.0 };

/**
 * The cinema's own counter, along the back wall behind the seats, where whoever comes up the stairs passes it: the coffee bar by the
 * stairs, under the projector's sconce, and the popcorn cart beside it. The middle of each on the wall, which is behind them.
 */
export const COFFEE_BAR = { x: -0.85, z: 4 }, POPCORN = { x: -2.1, z: 4 };

/** Things fixed to the walls that stick into the room: solid to walkers and to the camera. w runs along X, d along Z. */
export const FIXTURES = [
  // The window on the left wall, with its sill and curtains.
  { x: -4.36, z: -1.3, w: 0.28, d: 2.1, h: 2.9 },
  // The rail round the stairwell: solid to walkers; the stairs themselves arrive through its open end.
  { x: (WELL.x0 + WELL.x1) / 2, z: (WELL.z0 + WELL.z1) / 2, w: WELL.x1 - WELL.x0, d: WELL.z1 - WELL.z0, h: 1.0 },
  // The counter at the back: the coffee bar's sideboard, and the cart (props/refreshments.ts).
  { x: COFFEE_BAR.x, z: COFFEE_BAR.z - 0.23, w: 1.36, d: 0.48, h: 1.3 },
  { x: POPCORN.x, z: POPCORN.z - 0.3, w: 0.84, d: 0.52, h: 1.6 },
];

/**
 * Where each guest of the cast stops after coming up the stairs, facing the screen: behind the
 * seats, on the side away from the stairwell, and clear of the counter.
 */
export const STANDING = [
  { x: 0, z: 2.7 }, { x: -0.78, z: 2.86 }, { x: -1.54, z: 2.86 }, { x: -2.3, z: 2.86 }, { x: 0.1, z: 1.9 },
  { x: -3.05, z: 2.86 }, { x: -1.92, z: 2.1 }, { x: -2.68, z: 2.1 }, { x: -3.44, z: 2.1 },
].map((p) => ({ ...p, yaw: Math.PI }));

/** Where the player walks in. */
export const SPAWN = { x: 0, z: 2.7, yaw: Math.PI };

/**
 * The entrance hall, on the ground floor behind the front door: its floor plan, from the front
 * wall (with the door, on x = 0) back into the house. The cinema is over it.
 */
export const HALL = { x0: -2.6, x1: 4.5, z0: -1, z1: 4.0, height: 3.1 };

/** The ground floor inside its outer walls: the hall, and the bar in an L behind it and down its left side (parlour.ts). */
export const GROUND_FLOOR = { x0: -4.5, x1: 4.5, z0: -4, z1: 4 };
/** How thick the walls between the hall and the bar are, with the paper on both sides. */
export const PARTITION = 0.16;
/** The arch from the hall to the bar, in the hall's back wall: its middle, and its size. */
export const ARCH = { x: 2.55, w: 1.3, h: 2.42 };
/** The tall clock, on the hall's back wall between the guest book and the arch: clear of the foot of the stairs. */
export const CLOCK = { x: 1.4, z: HALL.z0 };

/**
 * The stairs up from the hall: a flight along the right wall toward the front, a landing in the
 * corner, and a flight back along the front wall that comes up through the stairwell. Each point
 * is on the stairs' middle line, with its height.
 */
export const STAIRS = {
  /** Where the bottom step is, and where a guest stands to go up. */
  foot: { x: 4.0, z: -0.25 },
  /** The first flight: from its bottom step at z0 up to the landing at z1. */
  first: { x0: 3.5, x1: 4.5, z0: 0.2, z1: 3.0 },
  /** The landing, halfway up. */
  landing: { x0: 3.5, x1: 4.5, z0: 3.0, z1: 4.0, y: UP / 2 },
  /** The second flight: from the landing at x0 = 3.5 down x to its top step at x1. */
  second: { x0: 3.5, x1: 0.9, z0: 3.0, z1: 4.0 },
  /** Ten steps in each flight. */
  steps: 10,
};

/** The way up the stairs, from the hall floor at the foot to the cinema floor at the top: points with heights. */
export const STAIR_PATH = [
  { x: STAIRS.foot.x, z: STAIRS.foot.z, y: 0 },
  { x: 4.0, z: STAIRS.first.z0, y: 0 },
  { x: 4.0, z: STAIRS.first.z1, y: UP / 2 },
  { x: 4.0, z: 3.5, y: UP / 2 },
  { x: STAIRS.second.x0, z: 3.5, y: UP / 2 },
  { x: STAIRS.second.x1, z: 3.5, y: UP },
  { x: 0.45, z: 3.2, y: UP },
];

/** The dressing mirror in the hall, on its left wall, and where a guest stands to use it, facing it. */
export const MIRROR = { x: HALL.x0, z: 1.6, yaw: Math.PI / 2, stand: { x: HALL.x0 + 1.05, z: 1.6 }, reach: 1.1 };

/** How thick the room's walls are, and the brick front of the house laid against the outside of the door wall. Metres. */
export const WALL = 0.14, FACADE = 0.16;

/** The front door's leaf. */
export const DOOR = { w: 0.98, h: 2.1 };

/** The cinema's window, in its left wall (-x), looking over the side street: its middle, in the house, and the size of its glass. */
export const CINEMA_WINDOW = { y: UP + 1.75, z: -1.3, w: 1.3, h: 1.7 };

/**
 * The doorway through the door wall, on x = 0: the leaf's size and a lining board all round,
 * through the wall and the brick front both.
 */
export const DOORWAY = { w: DOOR.w + 0.05, h: DOOR.h + 0.025, depth: WALL + FACADE };

/** Where a guest waits on the step outside, beside the door and clear of it. */
export const PORCH = { x: 1.12, z: 4.85 };
