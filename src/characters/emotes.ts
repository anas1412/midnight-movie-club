import { Matrix4, Quaternion, Vector3 } from 'three';
import { smoothstep } from '../core/math';
import { ARM_DROP } from './cast/build';
import { BEAT, danceOf, LOOP, type Dance } from './dances';
import { nothing, put, reachOf, type Gesture, type Reach } from './gesture';
import { aim } from './ik';
import type { Rig } from './rig';
import type { CharacterSpec } from './spec';

/**
 * What a guest can do to be seen: whole gestures, played over whatever they are doing, standing or seated.
 * Like a jump (jump.ts) each is a clock: everything about it follows from which it is and how long ago it
 * began, so every browser in the room shows the same one from two small numbers.
 *
 * Hands are sent to places on the guest's own body, measured from what they are made of, and the arms
 * follow: the same applause meets in the middle on a lean guest and on a stout one.
 */
export const EMOTES = ['wave', 'applaud', 'laugh', 'dance'] as const;
export type Emote = (typeof EMOTES)[number];
/** One under way: which, and seconds since it began. */
export interface Doing { what: Emote; t: number }
/** How long each lasts, in seconds. Applause goes on for as long as its key is held, and a dance until the guest moves. */
export const LASTS: Record<Emote, number> = { wave: 2.1, applaud: 3, laugh: 2.9, dance: Infinity };
/** What those who cannot see it are told: who is doing it, the player themself as 'You'. */
export function saysOf(what: Emote, names: readonly string[]): string {
  const n = names.length, who = n < 3 ? names.join(' and ') : n === 3 ? `${names[0]}, ${names[1]} and ${names[2]}` : `${names[0]}, ${names[1]} and ${n - 2} others`;
  return `${who} ${what}${n === 1 && names[0] !== 'You' ? 's' : ''}`;
}

/** Seconds an emote takes to come over the pose there was, and to give way to it again. */
const EASE = 0.24;

const { sin, cos, PI, abs, max, min } = Math, TAU = PI * 2;
const way = new Vector3(), out = new Vector3(), at = new Vector3(), pole = new Vector3();

/** How many times a guest of this `own` claps a second, and how many times the hands have met `t` seconds in. */
const rate = (own: number): number => 3.3 + own * 0.7;
export const claps = (t: number, own: number): number => Math.floor(t * rate(own) + own);

/** The pose of `what`, `t` seconds in. `own` is a number between 0 and 1 of the guest's own: no two clap or laugh in step. */
function gestureAt(what: Exclude<Emote, 'dance'>, t: number, own: number, seated: boolean, r: Reach, g: Gesture): Gesture {
  g.spine.set(0, 0, 0); g.head.set(0, 0, 0); g.chest.set(0, 0, 0);
  g.body = null;
  g.uses[0] = g.uses[1] = true;
  g.shut = g.ears = g.wag = g.wings = 0;
  if (what === 'wave') {
    // The right arm goes up beside the head, elbow out, and the hand swings from it, the wrist a little behind.
    const swing = 0.36 * sin(t * TAU * 1.75), late = 0.36 * sin(t * TAU * 1.75 - 0.7), a = g.arms[1];
    g.uses[0] = false;
    a.upper.set(-0.68, -0.4, 0.5).normalize();
    a.fore.set(-(0.26 + swing), 1, 0.22).normalize();
    a.fingers.set(-(0.12 + swing * 0.7 + late * 0.8), 1, 0.12).normalize();
    a.palm.set(0.1, 0, 1);
    g.spine.set(0, 0, 0.05);
    g.head.set(-0.05, 0, 0.12);
    g.ears = 0.14; g.wag = 0.7;
  } else if (what === 'applaud') {
    // The left hand is held out, and the right one comes down across it. They meet hard and part softly.
    const beat = rate(own), open = abs(sin(PI * (t * beat + own))) ** 0.8, y = r.shoulder.y - 0.075;
    const z = max(r.front(y), r.front(y - 0.06)) + 0.115;
    for (const [i, side] of [[0, 1], [1, -1]] as const) {
      const a = g.arms[i], gap = r.thick + 0.008 + open * (i ? 0.075 : 0.03);
      // The way the palms face each other: across, the right one from a little above.
      const n = way.set(-side * 0.86, side * 0.5, 0).normalize();
      a.palm.copy(n);
      // The fingers curl, so the hands lean back a little from each other: the palms meet and the tips stay clear.
      a.fingers.copy(i ? out.set(0.42, 0.68, 0.6) : out.set(-0.28, 0.08, 1)).normalize().addScaledVector(n, -0.2).normalize();
      at.set(0, y, z).addScaledVector(n, -gap);
      put(a, r, side, at, pole.set(side * (seated ? 0.45 : 0.75), -1, -0.15));
    }
    g.spine.set(0.03 + 0.012 * open, 0, 0);
    g.head.set(-0.04 + 0.03 * open, 0, 0.05 * sin(t * 2.3 + own * 6));
    g.ears = 0.1; g.wag = 0.4; g.wings = 0.1 * open;
  } else {
    // Thrown back at first, then folding over it, shaking all along, both hands to the belly.
    const over = smoothstep(0.9, 1.5, t) * (1 - smoothstep(2.1, 2.7, t)), shake = sin(t * TAU * (4.6 + own * 0.8)) * (1 - 0.45 * smoothstep(1.6, 2.9, t));
    const y = r.belly;
    for (const [i, side] of [[0, 1], [1, -1]] as const) {
      const a = g.arms[i];
      a.palm.set(0, 0, -1);
      a.fingers.set(-side, i ? 0.12 : -0.1, 0.18).normalize();
      // One above the other, so that the fingers have room.
      at.set(side * r.half * 1.4, y + r.half * (i ? 0.72 : -0.68), r.front(y) + r.thick + 0.012);
      put(a, r, side, at, pole.set(side, -0.35, -0.2));
    }
    g.spine.set(-0.1 + 0.26 * over + 0.035 * shake, 0, 0.02 * sin(t * 5));
    g.head.set(-0.16 + 0.3 * over + 0.06 * shake, 0.06 * sin(t * 3.1), 0.05 * sin(t * 4.3));
    g.shut = 0.9; g.ears = -0.22 + 0.1 * shake; g.wag = 0.6; g.wings = 0.16 * shake;
  }
  return g;
}

const q = new Quaternion(), basis = new Matrix4(), x = new Vector3(), y = new Vector3(), z = new Vector3(), elbow = new Vector3();
/** As built, an arm is straight, held out and a little down; its elbow would point back. */
const BUILT = [1, -1].map((side) => {
  const u = new Vector3(side * cos(ARM_DROP), -sin(ARM_DROP), 0), back = new Vector3(0, 0, -1);
  return { arm: aim(u, back, new Quaternion()).invert(), hand: turned(u, new Vector3(-side * sin(ARM_DROP), -cos(ARM_DROP), 0), new Quaternion()).invert() };
});
/** The turn of a hand whose fingers and palm point these ways. */
function turned(fingers: Vector3, palm: Vector3, to: Quaternion): Quaternion {
  x.copy(fingers).normalize();
  y.copy(palm).negate().addScaledVector(x, x.dot(palm)).normalize();
  return to.setFromRotationMatrix(basis.makeBasis(x, y, z.crossVectors(x, y)));
}

/** Plays emotes on a guest's skeleton, over the pose already there. */
export class Emoter {
  private doing: Doing | null = null;
  private weight = 0;
  private reach: Reach;
  private own: number;
  private met = 0;
  /** Called as the hands meet. */
  onClap: (() => void) | null = null;
  private laughing = false;
  /** Called as a laugh begins, and again as it is over or broken off. One already well under way when first seen is not begun. */
  onLaugh: ((on: boolean) => void) | null = null;
  private qUpper = new Quaternion(); private qFore = new Quaternion(); private qHand = new Quaternion();
  private g = nothing();
  /** How this guest dances, and where in it they are, in beats. */
  private dance: Dance;
  private beat = 0;

  constructor(spec: CharacterSpec, private rig: Rig) {
    this.reach = reachOf(spec, rig);
    this.dance = danceOf(spec.name);
    this.own = [...spec.name].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 997, 7) / 997;
  }

  /** How much of it shows, 0..1, and what it is just now: null when nothing is going on. `beat` is the room's own, for all to dance to. */
  update(dt: number, now: Doing | null, seated: boolean, beat = 0): { k: number; g: Gesture } | null {
    // One gives way before another begins, and before the same one begins again.
    const same = !!now && this.doing?.what === now.what && now.t >= this.doing.t - 0.1;
    if (now?.what === 'dance' && this.doing?.what !== 'dance') this.beat = beat;
    if (now && (same || this.weight === 0)) { this.doing = { ...now }; this.weight = min(1, this.weight + dt / EASE); }
    else {
      this.weight = max(0, this.weight - dt / EASE);
      if (this.weight === 0) this.doing = null; else this.doing!.t += dt;
    }
    const laughs = now?.what === 'laugh' && this.doing?.what === 'laugh';
    if (laughs !== this.laughing && (!laughs || now.t < 0.6)) { this.laughing = laughs; this.onLaugh?.(laughs); }
    if (!this.doing) return null;
    const met = this.doing.what === 'applaud' ? claps(this.doing.t, this.own) : 0;
    if (met > this.met && this.weight > 0.7) this.onClap?.();
    this.met = met;
    if (this.doing.what === 'dance') {
      // On with the room's beat; where that jumps, as when the room gets another host, caught up with little by little.
      const off = (((beat - this.beat) % LOOP) + LOOP * 1.5) % LOOP - LOOP / 2;
      this.beat = (this.beat + (dt / BEAT) * (1 + max(-0.25, min(0.25, off)))) % LOOP;
      return { k: smoothstep(0, 1, this.weight), g: this.dance(this.beat, this.reach, this.g) };
    }
    return { k: smoothstep(0, 1, this.weight), g: gestureAt(this.doing.what, this.doing.t, this.own, seated, this.reach, this.g) };
  }

  /** Brings the arms over to the gesture's, `k` of the way. */
  arms(g: Gesture, k: number): void {
    for (const [i, s] of ['L', 'R'].entries()) {
      if (!g.uses[i]) continue;
      const a = g.arms[i], built = BUILT[i];
      elbow.copy(a.upper).sub(a.fore);
      aim(a.upper, elbow, this.qUpper).multiply(built.arm);
      aim(a.fore, elbow, this.qFore).multiply(built.arm);
      turned(a.fingers, a.palm, this.qHand).multiply(built.hand);
      this.rig.bone(`hand${s}`).quaternion.slerp(q.copy(this.qFore).invert().multiply(this.qHand), k);
      this.rig.bone(`fore${s}`).quaternion.slerp(q.copy(this.qUpper).invert().multiply(this.qFore), k);
      this.rig.bone(`arm${s}`).quaternion.slerp(this.qUpper, k);
    }
  }
}
