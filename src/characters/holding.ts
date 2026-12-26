import { Group, Quaternion, Vector3, type Object3D } from 'three';
import { smoothstep } from '../core/math';
import type { Materials } from '../render/materials/library';
import { openBook } from '../play/book';
import { DRINKS, Glass, GRIP, HELD, RIM, shaker } from '../play/drinks';
import { nothing, put, reachOf, type Gesture, type Reach } from './gesture';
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
  | { what: 'shaker' }
  /** Where along the keys each hand is, in metres to the player's left, and how hard it has just come down, 0 to 1. */
  | { what: 'piano'; at: [number, number]; down: [number, number] };

/** How long a sip takes, and when in it the drink goes down. */
export const SIP = 1.9, SWALLOW = 1.05;
/** How long a glass is raised for, and when in it two would meet. */
export const TOAST = 2, MEET = 0.55;
/** Where a pianist finds the keys: ahead of the stool's middle, and how high (world/props/piano.ts). */
export const KEYS = { ahead: 0.5, y: 0.735 };
const EASE = 0.3;
const { sin, max, PI } = Math, TAU = PI * 2;
const at = new Vector3(), pole = new Vector3(), to = new Vector3(), q = new Quaternion(), upright = new Quaternion(), tip = new Quaternion(), X = new Vector3(1, 0, 0);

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
  private made = '';
  /** Called when something new is in the hands: it is drawn as the rest of the guest is. */
  onItem: (() => void) | null = null;

  constructor(private spec: CharacterSpec, private rig: Rig, private root: Group, private mats: Materials) {
    this.reach = reachOf(spec, rig);
    this.mouth = mouthOf(spec, rig);
  }

  /** How much of it shows and the pose, or null with empty hands. One thing is let go of before the next is taken. */
  update(dt: number, want: Hold | null, seated: boolean): { k: number; g: Gesture; free: boolean } | null {
    this.t += dt;
    if (want && (this.now?.what === want.what || this.weight === 0)) { this.now = want; this.weight = Math.min(1, this.weight + dt / EASE); }
    else { this.weight = max(0, this.weight - dt / EASE); if (this.weight === 0) this.now = null; }
    this.carry();
    if (!this.now) return null;
    // One hand is left to wave with only by a glass.
    return { k: smoothstep(0, 1, this.weight), g: this.pose(this.now, seated), free: this.now.what === 'glass' };
  }

  /** Puts the thing itself into the hands, or takes it away. */
  private carry(): void {
    const h = this.now, key = !h || h.what === 'piano' ? '' : h.what === 'shaker' ? 'shaker' : `${h.what}${h.which}`;
    if (key !== this.made) {
      this.made = key;
      if (this.glass) this.glass.dispose(); else this.item?.removeFromParent();
      this.item = this.glass = null;
      if (h?.what === 'glass' && DRINKS[h.which]) { this.glass = new Glass(this.mats, DRINKS[h.which]); this.item = this.glass.group; }
      else if (h?.what === 'book') this.item = openBook(this.mats, h.which);
      else if (h?.what === 'shaker') this.item = shaker(this.mats);
      if (this.item) { this.root.add(this.item); this.onItem?.(); }
    }
    if (h?.what === 'glass') this.glass?.fill(h.left);
  }

  private pose(h: Hold, seated: boolean): Gesture {
    const { g, reach: r, t } = this;
    g.uses[0] = g.uses[1] = true;
    g.spine.set(0, 0, 0); g.chest.set(0, 0, 0); g.head.set(0, 0, 0);
    if (h.what === 'glass') {
      // In the left hand, before the chest and a little out; a sip brings it to the mouth, the head going back to meet it.
      const a = g.arms[0], sip = h.sip === null ? 0 : smoothstep(0, 0.62, h.sip) * (1 - smoothstep(SIP - 0.6, SIP, h.sip)), drink = DRINKS[h.which]?.glass ?? 'tumbler', wide = r.thick + HELD[drink];
      g.uses[1] = false;
      const y = r.belly + (r.shoulder.y - r.belly) * 0.34;
      at.set(r.shoulder.x * 0.92, y, r.front(y) + 0.15);
      to.set(wide + 0.004, this.mouth.y - (RIM[drink] - GRIP[drink]) * 0.86, this.mouth.z + 0.02);
      at.lerp(to, sip);
      // Up in a curve before the muzzle, not through it.
      at.z += 0.07 * sin(PI * sip);
      const up = h.toast === null ? 0 : smoothstep(0, MEET, h.toast) * (1 - smoothstep(TOAST - 0.6, TOAST, h.toast));
      at.lerp(to.set(r.shoulder.x * 0.55, this.mouth.y - 0.03, r.front(r.shoulder.y) + r.upper + r.fore * 0.45), up);
      a.palm.set(-1, 0, 0);
      a.fingers.set(-0.12 - 0.25 * sip, 0.16 + 0.35 * sip, 1).normalize();
      put(a, r, 1, at, pole.set(0.75 + 0.3 * sip, -1, -0.25));
      g.head.set(-0.16 * sip - 0.08 * up, 0, -0.06 * up);
    } else if (h.what === 'book') {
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
    } else if (h.what === 'shaker') {
      // Up by the right shoulder, both hands round it.
      const shake = sin(t * TAU * 4.6), y = r.shoulder.y + 0.02 + 0.035 * shake, x = -r.shoulder.x * 0.45, z = max(r.front(r.shoulder.y - 0.06), 0.1) + 0.13 + 0.03 * shake;
      for (const [i, side] of [[0, 1], [1, -1]] as const) {
        const a = g.arms[i];
        a.palm.set(-side, 0, 0); a.fingers.set(-side * 0.15, 0.35, 1).normalize();
        at.set(x + side * (r.thick + 0.043), y + (i ? 0.03 : -0.03), z);
        put(a, r, side, at, pole.set(side, -0.7, -0.2));
      }
      this.book.set(x, y, z);
      g.spine.set(0, -0.08, 0); g.head.set(0, -0.12 + 0.03 * shake, 0.05);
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

  /** Once the arms are where they go: the thing follows them. */
  settle(): void {
    const { item, now: h, reach: r } = this;
    if (!item || !h) return;
    this.root.updateWorldMatrix(true, true);
    item.scale.setScalar(max(0.001, smoothstep(0.25, 0.8, this.weight)));
    if (h.what === 'glass') {
      // It stands upright whatever the hand does, but for being tipped to drink.
      const hand = this.rig.bone('handL'), a = this.g.arms[0], sip = h.sip === null ? 0 : smoothstep(0.45, 0.85, h.sip) * (1 - smoothstep(SIP - 0.75, SIP - 0.4, h.sip)), drink = DRINKS[h.which].glass;
      hand.getWorldPosition(at);
      this.root.worldToLocal(at);
      this.rig.bone('chest').getWorldQuaternion(q).premultiply(this.root.getWorldQuaternion(upright).invert());
      at.add(to.copy(a.fingers).multiplyScalar(r.palm).addScaledVector(a.palm, r.thick + HELD[drink]).applyQuaternion(q));
      tip.setFromAxisAngle(X, -(0.35 + 0.75 * (1 - h.left)) * sip);
      item.quaternion.copy(tip);
      item.position.copy(at).sub(to.set(0, GRIP[drink], 0).applyQuaternion(tip));
    } else {
      this.rig.bone('chest').getWorldQuaternion(q).premultiply(this.root.getWorldQuaternion(upright).invert());
      this.rig.bone('chest').getWorldPosition(at);
      this.root.worldToLocal(at);
      item.position.copy(at.add(to.copy(this.book).applyQuaternion(q)));
      if (h.what === 'shaker') item.position.y -= 0.1;
      item.quaternion.copy(q).multiply(tip.setFromAxisAngle(X, h.what === 'book' ? -0.62 : 0.25));
    }
  }
}
