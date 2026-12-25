import { Vector3 } from 'three';
import { arm, put, type Arm, type Gesture, type Reach, type Stance, type Step } from './gesture';

/**
 * The dances every guest knows, each a real one of about 1920 to 1935.
 * Where a guest is in one follows from the room's clock alone, so that all who dance keep one beat.
 *
 * Feet are put down on the floor and stay there until they are lifted, or are slid on purpose; the hips go
 * over them, and the legs follow (animator.ts). Lengths are in the guest's own legs and arms.
 */

/** Seconds a beat lasts: 120 a minute. */
export const BEAT = 0.5;
/** Beats after which every dance is back where it began: each one's own round goes into it whole. */
export const LOOP = 48;
/** The room's beat at `ms` on its clock. */
export const beatAt = (ms: number): number => (((ms / 1000 / BEAT) % LOOP) + LOOP) % LOOP;

/** Fills in the pose `beat` beats into the dance. */
export type Dance = (beat: number, r: Reach, g: Gesture) => Gesture;

const { sin, cos, PI, abs, max, min } = Math, TAU = PI * 2;
const at = new Vector3(), pole = new Vector3();
const ease = (t: number): number => { const u = max(0, min(1, t)); return u * u * (3 - 2 * u); };

/** A value that is at each of these at its beat, and eases from one to the next, round and round every `round` beats. */
type Keys = readonly (readonly [beat: number, value: number])[];
function along(b: number, round: number, keys: Keys): number {
  let i = keys.length - 1;
  while (i > 0 && keys[i][0] > b) i--;
  const from = b < keys[0][0] ? keys[keys.length - 1] : keys[i], to = b < keys[0][0] ? keys[0] : keys[(i + 1) % keys.length];
  const long = (to[0] - from[0] + round) % round, gone = (b - from[0] + round) % round;
  return long ? from[1] + (to[1] - from[1]) * ease(gone / long) : from[1];
}

/** One step: when it begins and how long it takes, where the foot comes down, how high it goes on the way, and how far its toes are down or up at the top of it. */
type Move = readonly [beat: number, takes: number, x: number, z: number, lift?: number, pitch?: number];
/** Puts a foot where these steps have it at `b`. It stands still between them. */
function walk(f: Step, b: number, round: number, unit: number, moves: readonly Move[], turn = 0): void {
  let i = moves.length - 1;
  while (i > 0 && moves[i][0] > b) i--;
  if (b < moves[0][0]) i = moves.length - 1;
  const m = moves[i], was = moves[(i + moves.length - 1) % moves.length], u = min(1, ((b - m[0] + round) % round) / m[1]), k = ease(u), up = sin(PI * u);
  f.x = (was[2] + (m[2] - was[2]) * k) * unit; f.z = (was[3] + (m[3] - was[3]) * k) * unit;
  f.y = up * (m[4] ?? 0.05) * unit; f.pitch = up * (m[5] ?? 0.2); f.turn = turn;
}

const foot = (): Step => ({ x: 0, y: 0, z: 0, pitch: 0, turn: 0 });
const set = (f: Step, x: number, y: number, z: number, pitch = 0, turn = 0): void => { f.x = x; f.y = y; f.z = z; f.pitch = pitch; f.turn = turn; };

/** Clears what the last frame left, and hands over the hips and feet. */
function fresh(g: Gesture, body: Stance): Stance {
  g.spine.set(0, 0, 0); g.chest.set(0, 0, 0); g.head.set(0, 0, 0);
  g.uses[0] = g.uses[1] = true;
  g.shut = g.ears = g.wag = g.wings = 0;
  body.x = body.y = body.z = body.pitch = body.yaw = body.roll = 0;
  body.turn = 0;
  for (const f of body.feet) set(f, 0, 0, 0);
  return (g.body = body);
}
/** The hips over the middle of both feet. */
const over = (s: Stance): void => { s.x = (s.feet[0].x + s.feet[1].x) / 2; s.z = (s.feet[0].z + s.feet[1].z) / 2; };

/** Arm `i` (0 the left one) with its palm at this place in the chest's space; `x` is outwards. */
function hand(g: Gesture, r: Reach, i: 0 | 1, x: number, y: number, z: number, elbow: readonly [number, number, number]): void {
  const side = i ? -1 : 1;
  put(g.arms[i], r, side, at.set(x * side, y, z), pole.set(elbow[0] * side, elbow[1], elbow[2]));
}
/** Which way that arm's fingers point and its palm faces, `x` outwards again. Before `hand`, which needs them. */
function palm(g: Gesture, i: 0 | 1, fingers: readonly [number, number, number], faces: readonly [number, number, number]): void {
  const side = i ? -1 : 1, a = g.arms[i];
  a.fingers.set(fingers[0] * side, fingers[1], fingers[2]).normalize(); a.palm.set(faces[0] * side, faces[1], faces[2]).normalize();
}
/** Arm `i` by the ways its two halves point, the hand going on from the forearm. */
function limb(g: Gesture, i: 0 | 1, upper: readonly [number, number, number], fore: readonly [number, number, number], faces: readonly [number, number, number]): void {
  const side = i ? -1 : 1, a = g.arms[i];
  a.upper.set(upper[0] * side, upper[1], upper[2]).normalize(); a.fore.set(fore[0] * side, fore[1], fore[2]).normalize();
  palm(g, i, fore, faces);
}
const kept = arm();
/** Arm `i` part of the way from one pose to another, `k` of it, swinging round by `way` (outwards, up, forward) and not straight through the body. */
function mixed(g: Gesture, i: 0 | 1, k: number, way: readonly [number, number, number], from: () => void, to: () => void): void {
  const a: Arm = g.arms[i], round = 4 * k * (1 - k);
  if (k < 1) from();
  if (k <= 0) return;
  for (const p of PARTS) kept[p].copy(a[p]);
  to();
  if (k >= 1) return;
  for (const p of PARTS) a[p].lerp(kept[p], 1 - k);
  for (const p of ['upper', 'fore'] as const) a[p].add(at.set(way[0] * (i ? -1 : 1), way[1], way[2]).multiplyScalar(round));
  for (const p of PARTS) a[p].normalize();
}
const PARTS = ['upper', 'fore', 'fingers', 'palm'] as const;
/** The Charleston. A step, a kick forward, a step back and a kick behind, the feet twisting all the while and the arms swinging against them. */
const KICK = {
  left: { z: [[0, -0.36], [0.55, 0.1], [2.55, 0.1], [3.2, -0.42]], y: [[0, 0.2], [0.55, 0], [2.55, 0], [3.2, 0.26]], pitch: [[0, 0.6], [0.55, 0], [2.55, 0], [3.2, 0.9]] },
  right: { z: [[0.55, -0.12], [1.2, 0.58], [1.45, 0.58], [2.05, -0.12]], y: [[0.55, 0], [1.2, 0.27], [1.45, 0.25], [2.05, 0]], pitch: [[0.55, 0], [1.2, -0.25], [1.45, -0.25], [2.05, 0]] },
} as const satisfies Record<string, Record<string, Keys>>;
const swings: Keys = [[1.3, 1], [3.3, -1]];
function kicking(b: number, r: Reach, g: Gesture, s: Stance): void {
  const twist = 0.34 * cos(b * TAU);
  for (const [i, side, k] of [[0, 1, KICK.left], [1, -1, KICK.right]] as const) {
    const y = along(b, 4, k.y);
    set(s.feet[i], side * r.leg * 0.02, y * r.leg, along(b, 4, k.z) * r.leg, along(b, 4, k.pitch), side * twist * (1 - min(1, y * 5)));
  }
  const swing = along(b, 4, swings);
  s.z = r.leg * 0.02; s.y = -r.leg * (0.07 + 0.03 * cos(b * TAU)); s.yaw = 0.14 * swing;
  g.spine.set(0.08 - 0.1 * swing, 0, 0); g.chest.set(0, -0.3 * swing, 0);
  g.head.set(-0.05, 0.14 * swing, 0.08 * sin((b * TAU) / 2));
  // The left arm comes forward with the right leg.
  for (const [i, side] of [[0, 1], [1, -1]] as const) {
    const a = swing * side;
    limb(g, i, [0.62, -0.75, a * 0.75], [0.35 - 0.3 * max(0, a), 0.12 + 0.25 * a, 0.55 + 0.45 * a], [-0.2, -1, 0.2]);
  }
}
const charleston = (body: Stance): Dance => (beat, r, g) => {
  const b = beat % 4, s = fresh(g, body);
  kicking(b, r, g, s);
  g.ears = 0.16 * cos(b * TAU); g.wag = 0.8;
  return g;
};

/** The shimmy. Everything is still but the shoulders, on knees that slowly sink and rise. */
const shimmy = (body: Stance): Dance => (beat, r, g) => {
  const b = beat % 16, s = fresh(g, body), low = 0.5 - 0.5 * cos((b * TAU) / 8), sway = sin((b * TAU) / 4), shake = sin(b * TAU * 2);
  for (const [i, side] of [[0, 1], [1, -1]] as const) set(s.feet[i], side * r.leg * 0.05, 0, side * r.leg * 0.05, 0, side * 0.2);
  s.x = r.leg * 0.06 * sway; s.y = -r.leg * (0.04 + 0.1 * low); s.roll = -0.06 * sway;
  g.chest.set(-0.04, 0.2 * shake, 0); g.spine.set(-0.02, 0, 0.05 * sway);
  // The head stays where it is.
  g.head.set(-0.04, -0.2 * shake + 0.18 * sin((b * TAU) / 16), -0.08 * sway);
  g.shut = 0.35 * low; g.wag = 0.5; g.ears = 0.04;
  const up = 0.12 * sin((b * TAU) / 8);
  for (const i of [0, 1] as const) limb(g, i, [0.72, -0.72, 0.12], [0.86, 0.02 + up, 0.5], [0, -1, 0.1]);
  return g;
};

/** Truckin'. A shuffling strut there and back, the feet swivelling and the shoulders going up by turns, one hand on the hip and the other up, wagging a finger. Then the head goes round, as an owl's does. */
const TRUCK = [
  [[0, 0.8, 0.05, 0.16, 0.13], [2, 0.8, 0.05, 0.38, 0.13], [4, 0.8, 0.05, 0.5, 0.13], [6, 0.8, 0.12, 0.5, 0.13], [8, 0.8, 0.05, 0.34, 0.13], [10, 0.8, 0.05, 0.12, 0.13], [12, 0.8, 0.05, 0, 0.13], [14, 0.6, 0.1, 0, 0.05]],
  [[1, 0.8, -0.05, 0.27, 0.13], [3, 0.8, -0.05, 0.5, 0.13], [5, 0.8, -0.12, 0.5, 0.13], [9, 0.8, -0.05, 0.23, 0.13], [11, 0.8, -0.05, 0, 0.13], [13, 0.8, -0.1, 0, 0.13]],
] as const satisfies readonly (readonly Move[])[];
const round: Keys = [[13.8, 0], [14.5, 1.75], [14.9, 1.75], [15.6, 0]];
const trucking = (body: Stance): Dance => (beat, r, g) => {
  const b = beat % 16, s = fresh(g, body), stop = ease((b - 13.7) / 0.4) * (1 - ease((b - 15.6) / 0.4)), go = 1 - stop, twist = sin(b * TAU), sway = sin(b * PI);
  // The right hand is up on the way there and the left one on the way back.
  const right = ease((b - 14.7) / 1.3) + 1 - ease((b - 6.8) / 1.3);
  walk(s.feet[0], b, 16, r.leg, TRUCK[0], 0.16 + 0.3 * twist * go); walk(s.feet[1], b, 16, r.leg, TRUCK[1], -0.16 + 0.3 * twist * go);
  over(s);
  s.x += 0.06 * r.leg * sway * go; s.y = -r.leg * (0.12 + 0.06 * cos(b * TAU) * go); s.roll = -0.1 * sway * go; s.yaw = -0.2 * twist * go;
  const back = right * 2 - 1;
  g.spine.set(0.07 * go, 0.1 * twist * go, 0.05 * sway * go); g.chest.set(-0.03, (-0.16 * back + 0.1 * twist) * go, 0.17 * sway * go);
  g.head.set(-0.04 + 0.06 * cos(b * TAU) * go, along(b, 16, round) + 0.14 * back * go, -0.14 * sway * go);
  g.ears = 0.1 * abs(sway); g.wag = 0.7; g.shut = 0.35 * go;
  const y = r.hips + 0.09, lean = g.spine.z + g.chest.z;
  for (const [i, up] of [[0, 1 - right], [1, right]] as const) {
    // The hand on the hip stays there while the chest sways over it.
    const wag = 0.34 * sin(b * TAU), side = i ? -1 : 1, beside = side * (r.side(y) + r.thick + 0.02), hipX = side * (beside * cos(lean) + y * sin(lean)), hipY = y * cos(lean) - beside * sin(lean);
    mixed(g, i, up, [1, 0.1, 0.3],
      () => { palm(g, i, [-0.3, -0.35, 0.8], [-0.95, -0.1, 0]); hand(g, r, i, hipX, hipY, 0.02, [1, 0.1, -0.5]); },
      () => { limb(g, i, [0.86, -0.1, 0.5], [0.16 + wag, 1, 0.3], [0, 0, 1]); });
  }
  return g;
};

/** The Snakehips. One wave runs up from the feet to the head and out along both arms, slow and then quick; then a spin, and out of that low, with arms and any wings spread. */
const snake = (body: Stance): Dance => (beat, r, g) => {
  const b = beat % 16, s = fresh(g, body), quick = ease((b - 7.6) / 0.8);
  const w = b < 8 ? (b * TAU) / 4 : ((b - 8) * TAU) / 2, much = ease(b / 0.9) * (1 - ease((b - 11.5) / 0.7)), spin = ease((b - 12.1) / 1.7), tight = ease((b - 11.4) / 1.1) * (1 - ease((b - 13.1) / 1.1)), pose = ease((b - 13.4) / 0.8) * (1 - ease((b - 15.3) / 0.7));
  /** The wave, `late` of the way behind the hips. */
  const wave = (late: number): number => sin(w - late) * much;
  s.turn = spin * TAU;
  for (const [i, side] of [[0, 1], [1, -1]] as const) {
    // The foot the weight has left glides in, on its toes, and out again.
    const free = max(0, -side * wave(0));
    set(s.feet[i], side * r.leg * (0.2 * (1 - tight) - 0.17 * free + 0.03) + (i ? -0.12 : 0.42) * r.leg * pose, 0, r.leg * (0.09 * free + (i ? 0 : 0.12) * pose), 0.5 * free * (1 - pose) + 0.5 * tight, side * (0.24 + 0.2 * pose) * (1 - tight));
  }
  s.x = r.leg * (0.2 * wave(0) - 0.04 * pose); s.z = r.leg * 0.05 * sin(2 * w) * much;
  s.y = -r.leg * (0.09 + 0.09 * quick * much + 0.03 * cos(b * TAU) * much - 0.09 * tight + 0.2 * pose);
  s.roll = -0.15 * wave(0.5); s.yaw = 0.2 * wave(0.9);
  g.spine.set(0.02, -0.12 * wave(1.2), 0.24 * wave(0.9) + 0.1 * pose); g.chest.set(-0.03 - 0.08 * pose, 0.16 * wave(1.8), 0.2 * wave(1.9) + 0.06 * pose);
  g.head.set(-0.06 - 0.06 * pose, 0.3 * wave(2.6) + 0.65 * pose, -0.26 * wave(2.5));
  g.shut = 0.35 * (1 - pose); g.wag = 1; g.wings = 0.12 * wave(1.6) + 0.4 * tight + 0.55 * pose;
  for (const [i, side] of [[0, 1], [1, -1]] as const) {
    // On out along the arms: each part a little after the one before it.
    const a = 0.62 * side * wave(2.4), f = 0.8 * side * wave(3.3), h = 0.9 * side * wave(4.1), y = r.shoulder.y - 0.1;
    mixed(g, i, tight, [0.3, 0, 1],
      () => {
        limb(g, i, [1, a - 0.08 + (i ? -0.35 : 0.65) * pose, 0.12], [1, f + (i ? -0.4 : 0.8) * pose, 0.28], [0, -1, 0.2]);
        palm(g, i, [1, h + (i ? 0.1 : 0.7) * pose, 0.25], [0.1, -1, 0.2]);
      },
      () => { palm(g, i, [-0.9, 0.35, 0.3], [0, 0, -1]); hand(g, r, i, r.half * 0.9, y + r.half * (i ? 0.9 : -0.9), r.front(y) + r.thick + 0.03, [1, -0.2, 0]); });
  }
  return g;
};

const STEPS = { charleston, shimmy, truckin: trucking, snakehips: snake } as const satisfies Record<string, (body: Stance) => Dance>;
export type DanceName = keyof typeof STEPS;
/** All of them. Other browsers are told of one by its place here. */
export const DANCES = Object.keys(STEPS) as DanceName[];
/** The one each guest does unless asked for another. */
const USUAL: Record<string, DanceName> = {
  Fox: 'truckin', Bear: 'shimmy', Rabbit: 'charleston', Raccoon: 'snakehips', Cat: 'shimmy', Rat: 'charleston', Crow: 'snakehips', Owl: 'truckin', Dragon: 'snakehips',
};
/** The dance the guest of this name does of their own accord. */
export function usualOf(name: string): DanceName {
  const dance = USUAL[name];
  if (!dance) throw new Error(`No dance for ${name}`);
  return dance;
}
/** A dance for one guest to do. */
export const danceOf = (dance: DanceName): Dance => STEPS[dance]({ x: 0, y: 0, z: 0, pitch: 0, yaw: 0, roll: 0, feet: [foot(), foot()], turn: 0 });

/** Brings `to` back to `k` of the way there from `from`: two dances, one giving way to the other. `turn` is how far round that has the guest. */
export function between(from: Gesture, to: Gesture, k: number, turn: number): Gesture {
  const back = 1 - k, a = from.body!, b = to.body!;
  for (const p of ['spine', 'chest', 'head'] as const) to[p].lerp(from[p], back);
  for (const p of ['shut', 'ears', 'wag', 'wings'] as const) to[p] += (from[p] - to[p]) * back;
  for (const i of [0, 1] as const) {
    for (const p of PARTS) to.arms[i][p].lerp(from.arms[i][p], back);
    // Round in front, where two arms would meet in the body on the straight way.
    for (const p of ['upper', 'fore'] as const) to.arms[i][p].add(at.set(i ? -0.5 : 0.5, 0, 0.7).multiplyScalar(4 * k * back));
    for (const p of PARTS) to.arms[i][p].normalize();
    for (const p of ['x', 'y', 'z', 'pitch', 'turn'] as const) b.feet[i][p] += (a.feet[i][p] - b.feet[i][p]) * back;
  }
  for (const p of ['x', 'y', 'z', 'pitch', 'yaw', 'roll'] as const) b[p] += (a[p] - b[p]) * back;
  b.turn = turn;
  return to;
}
