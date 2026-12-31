import { Vector3, type Box3 } from 'three';
import { through, type Opening } from '../render/view-through';
import { ARCH, GAMES, GROUND_FLOOR, HALL, MIRROR, PARTITION, UP, WELL } from './layout';

type Eye = { x: number; y: number; z: number };
const WIDER = 0.05;
const upright = (x: number, w: number, h: number, z: number): Opening => {
  const a = x - w / 2 - WIDER, b = x + w / 2 + WIDER, top = h + WIDER;
  return [new Vector3(a, -WIDER, z), new Vector3(b, -WIDER, z), new Vector3(b, top, z), new Vector3(a, top, z)];
};
const door = upright(GAMES.door.x, GAMES.door.w, GAMES.door.h, (GAMES.z1 + GROUND_FLOOR.z0) / 2);
const arch = upright(ARCH.x, ARCH.w, ARCH.h, HALL.z0 - PARTITION / 2);
const well: Opening = [[WELL.x0, WELL.z0], [WELL.x1, WELL.z0], [WELL.x1, WELL.z1], [WELL.x0, WELL.z1]].map(([x, z]) => new Vector3(x + Math.sign(x - 2.7) * WIDER, UP, z + Math.sign(z - 3.1) * WIDER)) as unknown as Opening;

export const [GAMES_ROOM, PARLOUR, HALLWAY, CINEMA] = [0, 1, 2, 3];
export const OPENINGS = [door, arch, well] as const;

const LIP = 0.1;
export const roomOf = ({ min, max }: Box3): number | null => {
  if (min.y >= UP - LIP) return CINEMA;
  if (max.y > UP - LIP) return null;
  if (max.z <= GAMES.z1 + LIP / 2) return GAMES_ROOM;
  if (min.z < GAMES.z1 + LIP / 2) return null;
  if (max.z <= HALL.z0 - LIP / 2 || max.x <= HALL.x0 - LIP / 2) return PARLOUR;
  return min.z >= HALL.z0 - LIP && min.x >= HALL.x0 - LIP ? HALLWAY : null;
};

export const standsIn = ({ x, y, z }: Eye): number | null => {
  if (y > UP) return CINEMA;
  if (y > HALL.height) return null;
  if (z < GAMES.z1) return GAMES_ROOM;
  if (z < GROUND_FLOOR.z0) return null;
  if (z < HALL.z0 - PARTITION || x < HALL.x0 - PARTITION) return PARLOUR;
  return z > HALL.z0 && x > HALL.x0 ? HALLWAY : null;
};

const REACH = 0.7;
const glass = { min: new Vector3(MIRROR.x - LIP, 0, MIRROR.z - REACH), max: new Vector3(MIRROR.x + 2 * LIP, 2.6, MIRROR.z + REACH) } as Box3;
export const mirrorInSight = (eye: Vector3): boolean => {
  const at = standsIn(eye);
  if (at === GAMES_ROOM || eye.x < MIRROR.x) return false;
  return at === PARLOUR ? through(eye, arch, glass) : true;
};
const GLASS = 0.121, behindGlass = new Vector3();
export const reflectedEye = (eye: Vector3): Vector3 => behindGlass.set(2 * (MIRROR.x + GLASS) - eye.x, eye.y, eye.z);

const barman = { min: new Vector3(ARCH.x - 1.1, 0, GROUND_FLOOR.z0 - LIP), max: new Vector3(ARCH.x + 1.1, 2.3, GROUND_FLOOR.z0 + 0.9) } as Box3;
export const seesBarman = (eye: Eye): boolean => standsIn(eye) !== GAMES_ROOM || through(eye, door, barman);
