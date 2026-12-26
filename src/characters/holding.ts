import { CylinderGeometry, Mesh, Quaternion, Vector3, type Group, type Object3D } from 'three';
import { smoothstep } from '../core/math';
import type { Materials } from '../render/materials/library';
import { openBook } from '../play/book';
import { DRINKS, Glass, GRIP, HELD, MOUTH, RIM, vesselOf, type Vessel } from '../play/drinks';
import { graspOf, heldAt, type Grasp } from './grasp';
import { arm, nothing, put, reachOf, type Arm, type Gesture, type Reach } from './gesture';
import type { Rig } from './rig';
import type { CharacterSpec } from './spec';

/**
 * What a guest has in their hands, for as long as they have it: a drink, a book, the bar's shaker, or the piano's keys.
 * As with an emote (emotes.ts), everything about it follows from a few small numbers, so every browser shows the same.
 */
export type Hold =
  /** `left` is how much of it is left, 0 to 1; `sip` how many seconds ago a sip began, and `toast` the raising of it. */
  | { what: 'glass'; which: number; left: number; sip: number | null; toast: number | null }
  | { what: 'book'; which: number }
  /** A drink being mixed, and for how many seconds: shaken, if it is, and then poured. */
  | { what: 'mix'; which: number; t: number }
  /** Where along the keys each hand is, in metres to the player's left, and how hard it has just come down, 0 to 1. */
  | { what: 'piano'; at: [number, number]; down: [number, number] };

/** How long a sip takes, and when in it the drink goes down. */
export const SIP = 1.9, SWALLOW = 1.05;
/** How long a glass is raised for, and when in it two would meet. */
export const TOAST = 2, MEET = 0.55;
/** How long a drink is shaken; and from then on, when it starts to be poured, when the glass is full, and when it is all done. */
export const SHAKE = 1.55, POUR = 0.55, FULL = 1.5, MIXED = 2;
/** Seconds since the shaking was over, or since it began where there is none. */
const pouring = (h: { which: number; t: number }): number => h.t - (DRINKS[h.which]?.shaken ? SHAKE : 0);
/** Where a pianist finds the keys: ahead of the stool's middle, and how high (world/props/piano.ts). */
export const KEYS = { ahead: 0.5, y: 0.735 };
const EASE = 0.3;
const { sin, max, min, PI } = Math, TAU = PI * 2;
const at = new Vector3(), pole = new Vector3(), to = new Vector3(), q = new Quaternion(), upright = new Quaternion(), tip = new Quaternion(), pour = new Quaternion(), X = new Vector3(1, 0, 0), Z = new Vector3(0, 0, 1), Y = new Vector3(0, 1, 0);
const PARTS = ['upper', 'fore', 'fingers', 'palm'] as const;
/** Whether what is in the hands stays in them from one to the other. */
const same = (a: Hold, b: Hold): boolean => a.what === b.what || (a.what === 'mix' && b.what === 'glass');

/** The guest's mouth, seen from the chest: just under the end of the muzzle or beak. */
export function mouthOf(spec: CharacterSpec, rig: Rig): Vector3 {
  const chest = rig.rest('chest'), head = spec.body.filter((p) => p.bone === 'head' && !p.paint && !p.carve), on = rig.rest('head');
  let best = 0, y = on.y + 0.08;
  for (let h = on.y; h < on.y + 0.32; h += 0.01) {
    let z = 0.5;
    while (z > 0 && !head.some((p) => p.dist(0, h, z) <= 0)) z -= 0.004;
    if (z > best + 0.002) { best = z; y = h; }
  }
  return new Vector3(0, y - 0.03 - chest.y, best - chest.z);
}

export class Holder {
  /** What is in the hands just now, and how far the arms have come to it. */
  private now: Hold | null = null;
  private weight = 0;
  private g = nothing();
  private t = 0;
  private reach: Reach;
  private mouth: Vector3;
  private item: Object3D | null = null;
  private glass: Glass | null = null;
  /** What a drink is poured from, how it is held and stands, and what runs out of it. */
  private vessel: Vessel | null = null;
  private round: Grasp | null = null;
  private stands = new Quaternion();
  private stream: Mesh | null = null;
  private made = '';
  private poured = '';
  /** A big hand gets a big glass. */
  private size: number;
  private stem: Record<'tumbler' | 'coupe', Grasp>;
  private low: Arm = arm();
  /** Called when something new is in the hands: it is drawn as the rest of the guest is. */
  onItem: (() => void) | null = null;

  constructor(private spec: CharacterSpec, private rig: Rig, private root: Group, private mats: Materials) {
    this.reach = reachOf(spec, rig);
    this.mouth = mouthOf(spec, rig);
    const hand = spec.paws.grip, k = this.size = min(1.5, max(1, hand.half / 0.042));
    this.stem = { tumbler: graspOf(hand, HELD.tumbler * k), coupe: graspOf(hand, HELD.coupe * k) };
  }

  /** How much of it shows and the pose, or null with empty hands. One thing is let go of before the next is taken. */
  update(dt: number, want: Hold | null, seated: boolean): { k: number; g: Gesture; free: boolean } | null {
    this.t += dt;
    if (want && (!this.now || same(this.now, want) || this.weight === 0)) { this.now = want; this.weight = Math.min(1, this.weight + dt / EASE); }
    else { this.weight = max(0, this.weight - dt / EASE); if (this.weight === 0) this.now = null; }
    this.carry();
    if (!this.now) return null;
    // One hand is left to wave with only by a glass.
    return { k: smoothstep(0, 1, this.weight), g: this.pose(this.now, seated), free: this.now.what === 'glass' };
  }

  /** Puts the thing itself into the hands, or takes it away. */
  private carry(): void {
    const h = this.now, drink = h?.what === 'glass' || h?.what === 'mix' ? DRINKS[h.which] : undefined, key = !h || h.what === 'piano' ? '' : drink ? `glass${h.which}` : `${h.what}${h.which}`;
    if (key !== this.made) {
      this.made = key;
      if (this.glass) this.glass.dispose(); else this.item?.removeFromParent();
      this.item = this.glass = null;
      if (drink) { this.glass = new Glass(this.mats, drink); this.item = this.glass.group; }
      else if (h?.what === 'book') this.item = openBook(this.mats, h.which);
      if (this.item) { this.root.add(this.item); this.onItem?.(); }
    }
    if (h?.what === 'glass') this.glass?.fill(h.left);
    const from = h?.what === 'mix' && drink ? `${h.which}` : '';
    if (from !== this.poured) {
      this.poured = from;
      this.vessel?.group.removeFromParent(); this.stream?.removeFromParent(); this.stream?.geometry.dispose();
      this.vessel = this.stream = this.round = null;
      if (from && drink) {
        this.vessel = vesselOf(this.mats, drink);
        this.round = graspOf(this.spec.paws.grip, this.vessel.r * this.size);
        this.stream = new Mesh(new CylinderGeometry(0.0028, 0.0018, 1, 8).translate(0, -0.5, 0), this.glass!.look);
        this.root.add(this.vessel.group, this.stream); this.onItem?.();
      }
    }
    if (h?.what === 'mix') this.glass?.fill(smoothstep(POUR + 0.1, FULL, pouring(h)));
  }

  private pose(h: Hold, seated: boolean): Gesture {
    const { g, reach: r, t } = this;
    g.uses[0] = g.uses[1] = true;
    g.arms[0].grasp = g.arms[1].grasp = null;
    g.spine.set(0, 0, 0); g.chest.set(0, 0, 0); g.head.set(0, 0, 0);
    if (h.what === 'glass') {
      // In the left hand, before the chest and a little out; a sip brings its rim to the mouth, the head going back to meet it.
      const a = g.arms[0], sip = h.sip === null ? 0 : smoothstep(0, 0.62, h.sip) * (1 - smoothstep(SIP - 0.6, SIP, h.sip)), drink = DRINKS[h.which]?.glass ?? 'tumbler', turn = this.tipped(h);
      g.uses[1] = false;
      this.rest(at);
      to.set(0, (RIM[drink] - GRIP[drink]) * this.size, -MOUTH[drink] * this.size * 0.8).applyAxisAngle(X, -turn).negate();
      // The mouth goes up with the head.
      const neck = pole.copy(this.rig.rest('head')).sub(this.rig.rest('chest'));
      to.add(neck).add(this.lips.copy(this.mouth).sub(neck).applyAxisAngle(X, -0.16));
      at.lerp(to, sip);
      // Up in a curve before the muzzle, not through it.
      at.z += 0.07 * sin(PI * sip);
      const up = h.toast === null ? 0 : smoothstep(0, MEET, h.toast) * (1 - smoothstep(TOAST - 0.6, TOAST, h.toast));
      at.lerp(to.set(r.shoulder.x * 0.55, this.mouth.y - 0.03, r.front(r.shoulder.y) + r.upper + r.fore * 0.45), up);
      this.take(a, 1, at, this.stem[drink], q.setFromAxisAngle(X, -turn), pole.set(0.75 + 0.3 * sip, -1, -0.25));
      g.head.set(-0.16 * sip - 0.08 * up, 0, -0.06 * up);
    } else if (h.what === 'mix') this.mix(h, g);
    else if (h.what === 'book') {
      // Open in both hands, low enough to see the screen over it.
      const y = r.belly + (r.shoulder.y - r.belly) * (seated ? 0.3 : 0.42), z = r.front(y) + 0.17;
      for (const [i, side] of [[0, 1], [1, -1]] as const) {
        const a = g.arms[i];
        a.palm.set(-side * 0.35, 0.72, -0.6).normalize();
        a.fingers.set(-side * 0.35, 0.6, 0.72).normalize();
        at.set(side * 0.098, y - 0.03, z - 0.005);
        put(a, r, side, at, pole.set(side * 0.8, -1, -0.3));
      }
      this.book.set(0, y, z);
      g.head.set(0.3 + 0.012 * sin(t * 0.9), 0.07 * sin(t * 0.7), 0);
    } else {
      // Bent to the keys, palms down; a hand comes down on what it plays.
      const chest = this.rig.rest('chest'), hips = this.rig.rest('hips'), lean = 0.13, up = 0.48 + this.spec.seatRise + (hips.y - this.rig.rest('thighL').y) + (chest.y - hips.y);
      g.spine.set(lean, 0, 0);
      for (const [i, side] of [[0, 1], [1, -1]] as const) {
        const a = g.arms[i];
        a.palm.set(0, -1, 0.12).normalize(); a.fingers.set(-side * 0.08, -0.12, 1).normalize();
        const far = KEYS.ahead - lean * (chest.y - hips.y), y = KEYS.y + 0.03 + r.thick + 0.035 * (1 - h.down[i]) - up;
        // From the room to the leaning chest's own space.
        at.set(h.at[i], y * Math.cos(lean) + far * sin(lean), far * Math.cos(lean) - y * sin(lean));
        put(a, r, side, at, pole.set(side * 0.9, -0.6, -0.4));
      }
      const mid = (h.at[0] + h.at[1]) / 2;
      g.chest.set(0, 0, -mid * 0.12); g.head.set(0.16 + 0.03 * sin(t * 1.9), mid * 0.5, 0.05 * sin(t * 0.95));
    }
    return g;
  }
  private book = new Vector3();

  /** Where a glass is held while nothing is done with it, seen from the chest. */
  private rest(to: Vector3): Vector3 {
    const r = this.reach, y = r.belly + (r.shoulder.y - r.belly) * 0.34;
    return to.set(r.shoulder.x * 0.8, y, r.front(y) + 0.13);
  }
  /** How far back a glass is tipped to drink from it. */
  private tipped(h: Hold & { what: 'glass' }): number {
    return h.sip === null ? 0 : (0.35 + 0.75 * (1 - h.left)) * smoothstep(0.4, 0.85, h.sip) * (1 - smoothstep(SIP - 0.8, SIP - 0.4, h.sip));
  }
  /** Sends a hand to go round something whose middle is at `middle` and which stands turned by `turn`, both seen from the chest. */
  private take(a: Arm, side: number, middle: Vector3, how: Grasp, turn: Quaternion, elbow: Vector3): void {
    const r = this.reach;
    a.grasp = how;
    a.fingers.set(-side * 0.2, 0, 1).normalize(); a.palm.set(-side * a.fingers.z, 0, -0.2 * a.fingers.z);
    a.fingers.applyQuaternion(turn); a.palm.applyQuaternion(turn);
    put(a, r, side, middle.addScaledVector(a.palm, -how.y).addScaledVector(a.fingers, r.palm - how.x), elbow);
  }

  /** Both hands round the shaker, up by the right shoulder; then the left one takes a glass and the right one pours into it. */
  private mix(h: Hold & { what: 'mix' }, g: Gesture): void {
    const { reach: r, size: k, vessel: v, round, t } = this, [left, right] = g.arms, p = pouring(h);
    if (!v || !round) return;
    const over = smoothstep(0, POUR - 0.05, p), away = smoothstep(FULL + 0.05, MIXED, p), shake = sin(t * TAU * 4.6) * (1 - smoothstep(-0.15, 0.1, p));
    // The glass, before the middle while it is filled and then where it is carried.
    const drink = DRINKS[h.which].glass, low = r.belly + (r.shoulder.y - r.belly) * 0.3, glass = this.rest(this.cup).lerp(at.set(0.075, low, r.front(low) + 0.16), 1 - away), rim = to.copy(glass).setY(glass.y + (RIM[drink] - GRIP[drink]) * k);
    // The vessel: tipped until what is in it runs, its mouth over the glass.
    const lean = 0.35 + 1.35 * smoothstep(POUR - 0.25, POUR + 0.12, p) * (1 - smoothstep(FULL - 0.1, FULL + 0.2, p)), from = v.tall - v.grip;
    this.stands.setFromAxisAngle(Z, -lean * over).multiply(tip.setFromAxisAngle(X, 0.25 * (1 - over)));
    const middle = this.book.set(rim.x - 0.012, rim.y + 0.035, rim.z).addScaledVector(pole.copy(Y).applyQuaternion(this.stands), -from * k);
    const y = r.shoulder.y + 0.05 + 0.035 * shake;
    middle.lerp(at.set(-r.shoulder.x * 0.42, y, max(r.front(r.shoulder.y - 0.06), 0.1) + 0.15 + 0.03 * shake), 1 - over);
    middle.lerp(at.set(-r.shoulder.x * 1.25, low, r.front(low) + 0.12), away);
    if (this.vessel?.cap) this.vessel.cap.visible = p < POUR * 0.5;
    this.take(right, -1, at.copy(middle), round, this.stands, pole.set(-1, -0.75 + 0.5 * over, -0.2));
    right.share = 1 - smoothstep(MIXED - 0.3, MIXED, p);
    this.take(left, 1, at.copy(glass), this.stem[drink], q.identity(), pole.set(0.8, -1, -0.25));
    if (over < 1 && DRINKS[h.which].shaken) {
      const { low: a } = this;
      this.take(a, 1, at.copy(middle).addScaledVector(to.copy(Y).applyQuaternion(this.stands), -(v.grip - 0.04) * k), round, this.stands, pole.set(1, -0.7, -0.2));
      for (const part of PARTS) left[part].lerp(a[part], 1 - over).normalize();
      if (over < 0.4) left.grasp = round;
    }
    g.spine.set(0, -0.08 * (1 - over), 0); g.head.set(0.22 * over * (1 - away), -0.1 * (1 - over), 0.04);
  }
  private cup = new Vector3();
  private lips = new Vector3();
  /** How much of each hand's thing is there: the glass is taken up as the shaker is let go of, and what poured is put away. */
  private shown(h: Hold): [number, number] {
    const all = max(0.001, smoothstep(0.25, 0.8, this.weight));
    if (h.what !== 'mix') return [all, 0.001];
    const p = pouring(h);
    return [max(0.001, DRINKS[h.which].shaken ? smoothstep(0.12, 0.42, p) : all), max(0.001, all * (1 - smoothstep(MIXED - 0.35, MIXED - 0.1, p)))];
  }
  /** Puts something where a hand is closed round it, `up` its own middle from its foot. */
  private inHand(o: Object3D, side: number, how: Grasp, up: number, turn: Quaternion, scale: number): void {
    const hand = this.rig.bone(side > 0 ? 'handL' : 'handR');
    heldAt(how, side, at, q);
    this.root.worldToLocal(hand.localToWorld(at));
    o.scale.setScalar(this.size * scale); o.quaternion.copy(turn);
    o.position.copy(at).sub(to.set(0, up * this.size * scale, 0).applyQuaternion(turn));
  }

  /** Once the arms are where they go: the thing follows them. */
  settle(): void {
    const { item, now: h } = this;
    if (!item || !h) return;
    this.root.updateWorldMatrix(true, true);
    const [here, there] = this.shown(h), chest = this.rig.bone('chest');
    if (h.what === 'glass' || h.what === 'mix') {
      // It stands upright whatever the hand does, but for being tipped to drink.
      const kind = DRINKS[h.which].glass;
      this.inHand(item, 1, this.stem[kind], GRIP[kind], tip.setFromAxisAngle(X, h.what === 'glass' ? -this.tipped(h) : 0), here);
      const { vessel: v, stream, round } = this;
      if (h.what !== 'mix' || !v || !stream || !round) return;
      chest.getWorldQuaternion(pour).premultiply(this.root.getWorldQuaternion(upright).invert()).multiply(this.stands);
      this.inHand(v.group, -1, round, v.grip, pour, there);
      // From the lip down into the glass.
      const p = pouring(h), low = GRIP[kind] + (RIM[kind] - GRIP[kind]) * 0.6;
      stream.visible = p > POUR && p < FULL;
      stream.position.set(0.012, v.tall, 0).multiplyScalar(this.size).applyQuaternion(pour).add(v.group.position);
      to.set(0, low * this.size, 0).add(item.position).sub(stream.position);
      stream.quaternion.setFromUnitVectors(at.set(0, -1, 0), pole.copy(to).normalize());
      stream.scale.set(this.size, to.length(), this.size);
    } else {
      item.scale.setScalar(here);
      chest.getWorldQuaternion(q).premultiply(this.root.getWorldQuaternion(upright).invert());
      chest.getWorldPosition(at);
      this.root.worldToLocal(at);
      item.position.copy(at.add(to.copy(this.book).applyQuaternion(q)));
      item.quaternion.copy(q).multiply(tip.setFromAxisAngle(X, -0.62));
    }
  }
}
