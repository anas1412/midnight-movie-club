import { Euler, Quaternion, Vector3 } from 'three';
import { angleDelta, clamp, damp, lerp, smoothstep } from '../core/math';
import { Emoter, type Doing } from './emotes';
import { JOINTS } from './grasp';
import type { Hold, Holder } from './holding';
import type { Face } from './face';
import type { Stance } from './gesture';
import { solveLeg } from './ik';
import { DOWN, leapAt, STILL, type Leap } from './jump';
import { HANG } from './pose';
import type { Rig } from './rig';
import type { CharacterSpec } from './spec';
import { soleOf } from './worn';
import { Spring } from './springs';
import { bendTail, giveWay, layTail, tailPath, type Bend, type SeatShape, type TailShape, type Touch } from './tail';

/** What the character is doing this frame. */
export interface Motion {
  /** Ground speed, metres a second. */
  speed: number;
  /** Turning rate, radians a second. */
  turn: number;
  seated: boolean;
  /** The seat they are on, or were last. Arms tuck in front of the body when it is narrower than the guest. */
  seat: SeatShape | null;
  /** Where to look, relative to the body: yaw and pitch in radians. */
  gazeYaw: number;
  gazePitch: number;
  /** 0..1, how much the character is speaking. */
  talking: number;
  /** How much the ground behind rises, in radians: the tail is lifted by as much, to stay off the steps. */
  tailLift?: number;
  /** What stands close enough for the tail to meet, if anything does: the tail gives way to it. */
  touch?: Touch | null;
  /** Seconds into a jump (jump.ts), or null. The guest is carried up by whoever places them; here are only their limbs. */
  jump?: number | null;
  /** The emote under way (emotes.ts), if any. */
  emote?: Doing | null;
  /** What is in their hands (holding.ts), if anything. */
  hold?: Hold | null;
  /** The room's beat (dances.ts), the same for everyone in it. */
  beat?: number;
}

const e = new Euler(), q1 = new Quaternion(), q2 = new Quaternion(), qHips = new Quaternion();
const qUpper = new Quaternion(), qLower = new Quaternion(), qFoot = new Quaternion();
const hip = new Vector3(), target = new Vector3(), pole = new Vector3(), v = new Vector3(), knee = new Vector3();
const rot = (x: number, y: number, z: number, out: Quaternion): Quaternion => out.setFromEuler(e.set(x, y, z, 'XYZ'));
const TAU = Math.PI * 2, UP = new Vector3(0, 1, 0);
/** How far the hips lean back on a seat, in radians. */
const RECLINE = -0.14;
/** How far the feet tip up onto their toes to push off into a jump, in radians. */
/** How much of the room between a skirt's front and the leg is left once its wearer has sat down. */
const SETTLED = 0.2;
/** How far it dips between the legs there. Metres. */
const DIP = 0.045;
const TIPTOE = 0.6;

/** Poses the skeleton every frame: idle, walk, sit, look, blink, tail and ears. */
export class Animator {
  private time = 0;
  private phase = 0;
  private walk = 0;
  /** 0 at a walk, 1 at a full run: a run has both feet off the floor between steps. */
  private run = 0;
  private sit = 0;
  private sway = 0;
  private blinkIn = 2;
  private blink = 0;
  private gazeYaw = 0;
  private halfWidth: number;
  private gazePitch = 0;
  private tailLag = new Spring(60, 9);
  private earLag = new Spring(120, 10);
  private bounce = new Spring(90, 8);
  /** What hangs loose trails behind a jump: down as the body goes up, up as it comes down. */
  private trail = new Spring(110, 13);
  private wingLag = new Spring(150, 15);
  private leap: Leap = { ...STILL };
  /** How far round a dance has turned. */
  private spun = 0;
  private emoter: Emoter;
  set onClap(fn: (() => void) | null) { this.emoter.onClap = fn; }
  set onLaugh(fn: ((on: boolean) => void) | null) { this.emoter.onLaugh = fn; }
  /** The foot in front when a jump leaves the floor, which stays in front and lands first: 1 the left, -1 the right. */
  private lead: 1 | -1 = 1;

  constructor(private rig: Rig, private spec: CharacterSpec, private face: Face, private tail: TailShape | null = null, private tailReach = 0, private holder: Holder | null = null) {
    this.halfWidth = rig.rest('armL').x * 1.42;
    this.foot = soleOf(spec);
    this.emoter = new Emoter(spec, rig);
    const shin = spec.body.find((p) => p.bone === 'shinL' && p.radii)?.radii;
    if (rig.has('skirtL') && shin) this.skirt = { behind: -spec.body.find((p) => p.name === 'hips')!.min[2], calf: shin, thigh: spec.body.find((p) => p.name === 'thighL')!.radii![0] };
  }

  /** What of a foot, or the shoe on it, can meet the floor, seen from the ankle. */
  private foot: { y: number; z: number; r: number }[];

  /** How far a foot tipped forward this much about the ankle would go into the floor: how high the heel has to come up with it. */
  private toeDrop(tip: number): number {
    let low = 0;
    for (const p of this.foot) low = Math.max(low, p.r - (p.y * Math.cos(tip) - p.z * Math.sin(tip)) - this.spec.legs.ankle);
    return low;
  }

  /** Where the ankle is with a dancing foot at `at`: the lowest of the sole on the floor, however it is tipped. */
  private placed(side: 1 | -1, at: Stance['feet'][0]): Vector3 {
    const { legs } = this.spec;
    return v.set(side * legs.hipWidth + at.x, legs.ankle + at.y + this.toeDrop(at.pitch), at.z);
  }

  /** Moves the hips to where a dance has them, but never so far that a foot on the floor would be pulled off it. */
  private stand(d: Stance, k: number, hips: Vector3): void {
    const { legs } = this.spec, long = legs.thigh + legs.shin - 0.004;
    hips.x += d.x * k; hips.y += d.y * k; hips.z += d.z * k;
    for (const side of [1, -1] as const) {
      const at = d.feet[side === 1 ? 0 : 1], ankle = this.placed(side, at);
      hip.copy(this.rig.rest(`thigh${side === 1 ? 'L' : 'R'}`)).sub(this.rig.rest('hips')).applyQuaternion(qHips);
      const far = Math.hypot(ankle.x - hip.x - hips.x, ankle.z - hip.z - hips.z), most = ankle.y + Math.sqrt(Math.max(0, long * long - far * far)) - hip.y;
      // One on its way up lets go little by little.
      hips.y = Math.min(hips.y, lerp(hips.y, most + at.y * 3, k));
    }
  }

  /** A skirt's back: how far behind the hip joint it hangs, how thick the calf that pushes it is at each end, and the thigh at the hip. */
  private skirt: { behind: number; calf: [number, number]; thigh: number } | null = null;

  /** How far the leg just posed pushes the back of a skirt out, in radians about the hip: enough to clear it from the knee down, and no more. */
  private push(s: { behind: number; calf: [number, number] }, thigh: number, shin: number): number {
    let most = 0;
    knee.set(0, -thigh, 0).applyQuaternion(qUpper);
    for (let i = 0; i <= 4; i++) {
      const k = i / 4, r = lerp(s.calf[0], s.calf[1], k) + 0.01;
      v.set(0, -shin * k, 0).applyQuaternion(qLower).add(knee).applyQuaternion(q1.copy(qHips).invert());
      most = Math.max(most, Math.atan2(r - v.z, -v.y) - Math.atan2(s.behind, -v.y));
    }
    return most;
  }

  /**
   * A skirt's front when a leg is kicked up, further than any step takes it: one cloth, not two. The leg that goes ahead draws the
   * cloth over the other one along with it, and below a shin that is kicked back it hangs from the knee.
   */
  private draw(k: number): void {
    const { rig } = this, { thigh } = this.spec.legs;
    const ahead = (q: Quaternion): number => { v.set(0, -1, 0).applyQuaternion(q); return Math.atan2(v.z, -v.y); };
    const l = ahead(rig.bone('thighL').quaternion), r = ahead(rig.bone('thighR').quaternion);
    const [first, last] = l > r ? ['L', 'R'] : ['R', 'L'], pull = 0.55 * smoothstep(0.35, 0.95, Math.abs(l - r)) * k;
    for (const s of ['L', 'R']) {
      const upper = rig.bone(`thigh${s}`).quaternion, lap = rig.bone(`lap${s}`), drape = rig.bone(`drape${s}`);
      if (s === last) lap.quaternion.copy(q1.copy(upper).invert()).multiply(q2.copy(upper).slerp(rig.bone(`thigh${first}`).quaternion, pull));
      // The shin as it lies from the hips, and how far the knee end of the cloth has been drawn off the knee.
      qLower.copy(upper).multiply(rig.bone(`shin${s}`).quaternion);
      knee.set(0, -thigh, 0).applyQuaternion(q2.copy(upper).multiply(lap.quaternion)).sub(v.set(0, -thigh, 0).applyQuaternion(upper));
      const back = -ahead(qLower), down = back > 0.25 ? (1 - 0.25 / back) * k : 0;
      q1.copy(qLower).invert();
      drape.position.add(knee.applyQuaternion(q1));
      drape.quaternion.copy(q1).multiply(qLower.slerp(q2.identity(), down));
    }
  }

  /** How far the tail is bent round, or folded, to give way to what is near: where it is going, and where it has got to. */
  private wayTo: Bend = { root: 0, joint: 0 };
  private way: Bend = { root: 0, joint: 0 };
  /** Seconds until that is worked out again: a few times a second is plenty, as the tail eases there. */
  private rethink = 0;

  /** The seat the tail was last laid along, and its bones' rotations there. */
  private laidFor: SeatShape | null = null;
  private laid: Quaternion[] = [];

  /** Works out how the tail lies on `seat`, for hips resting at `hipsY`. */
  private lay(seat: SeatShape, hipsY: number): void {
    const { rig } = this, t = this.tail!;
    this.laid = t.rest.map(() => new Quaternion());
    rot(RECLINE, 0, 0, q1);
    if (t.stiff) {
      // All one piece, as a bird's: folded up between the back and the seat's.
      this.laid[0].setFromUnitVectors(t.rest[0], v.set(0, 1, -0.06).normalize().applyQuaternion(q2.copy(q1).invert()));
      return;
    }
    const base = rig.rest('tail0').clone().sub(rig.rest('hips')).applyQuaternion(q1);
    base.y += hipsY;
    const joints = layTail(tailPath(base, seat, t), t.lengths, Array.from({ length: t.lengths.length + 1 }, () => new Vector3()));
    bendTail(joints, t.rest, q1, this.laid);
  }

  update(dt: number, m: Motion): void {
    const { rig, spec } = this;
    this.time += dt;
    const t = this.time;
    this.walk = lerp(this.walk, clamp(m.speed / 0.9, 0, 1), damp(9, dt));
    this.sit = lerp(this.sit, m.seated ? 1 : 0, damp(7, dt));
    const jump = m.jump ?? null, j = jump === null || m.seated ? Object.assign(this.leap, STILL) : leapAt(jump, this.leap);
    // In the air the round of steps gives way to the jump's own pose, and comes back for the landing.
    const moving = this.walk * (1 - this.sit), walk = moving * (1 - j.air), sit = this.sit * this.sit * (3 - 2 * this.sit);
    this.run = lerp(this.run, smoothstep(1.5, 3, m.speed), damp(9, dt));
    const run = this.run * walk;
    // Each foot is on the floor for `duty` of its round, and moves back there exactly as fast as the
    // guest moves on, so it never slides. At a run the steps are short for the speed, and so quick.
    const stride = lerp(0.12 + 0.07 * m.speed, 0.15 + 0.2 * (spec.legs.thigh + spec.legs.shin), run), duty = lerp(0.5, 0.38, run);
    const pace = (TAU * duty * m.speed) / (2 * stride);
    this.phase = (this.phase + dt * pace) % TAU;
    // The steps are timed, unseen, so that the front foot is just coming down when the floor does.
    if (jump !== null && jump < DOWN) {
      if (!j.air) this.lead = Math.cos(this.phase - Math.PI * (0.5 - duty)) >= 0 ? 1 : -1;
      else if (j.drift < 0) this.phase = (((Math.PI * (0.5 - duty) - (this.lead === 1 ? 0 : Math.PI) - (DOWN - jump) * pace) % TAU) + TAU) % TAU;
    }
    const ph = this.phase, breath = Math.sin(t * 1.7);

    const act = this.emoter.update(dt, m.emote ?? null, m.seated, m.beat), k = act?.k ?? 0, g = act?.g, dance = g?.body ?? null;
    const held = this.holder?.update(dt, m.hold ?? null, m.seated) ?? null, hk = held?.k ?? 0, h = held?.g;

    // Hips carry the whole body.
    const rest = rig.rest('hips');
    const legs = spec.legs, long = legs.thigh + legs.shin, sink = (j.bend * (0.22 - moving * 0.08) - j.wind * moving * 0.07) * long, tiptoe = j.toes ? this.toeDrop(j.toes * TIPTOE) : 0;
    const standY = rest.y - walk * 0.025 + (walk * 0.02 + run * 0.02) * Math.cos(2 * ph) + 0.003 * breath - sink + tiptoe;
    const sitY = (m.seat?.y ?? 0) + spec.seatRise + (rest.y - rig.rest('thighL').y);
    const hips = rig.bone('hips');
    hips.position.set(walk * 0.014 * Math.sin(ph), lerp(standY, sitY, sit), 0);
    // Folded forward over bent knees, and a little over the legs in the air.
    const fold = j.bend * 0.3 + j.air * (0.08 + moving * 0.1);
    rot(RECLINE * sit + walk * 0.07 + run * 0.13 + fold + (dance ? dance.pitch * k : 0), walk * 0.1 * Math.sin(ph) + (dance ? dance.yaw * k : 0), walk * 0.04 * Math.cos(ph) + (dance ? dance.roll * k : 0), qHips);
    if (dance) this.stand(dance, k, hips.position);
    hips.quaternion.copy(qHips);
    rot(0.02 * breath + sit * 0.06 + j.bend * 0.1 + (g ? g.spine.x * k : 0) + (h ? h.spine.x * hk : 0), (g ? g.spine.y * k : 0) + (h ? h.spine.y * hk : 0), g ? g.spine.z * k : 0, rig.bone('spine').quaternion);
    rot(0.015 * breath + sit * 0.06 + (g ? g.chest.x * k : 0), -walk * 0.16 * Math.sin(ph) + (g ? g.chest.y * k : 0), (g ? g.chest.z * k : 0) + (h ? h.chest.z * hk : 0), rig.bone('chest').quaternion);

    // Head follows the gaze and nothing else: it does not look about on its own.
    this.gazeYaw = lerp(this.gazeYaw, clamp(m.gazeYaw, -1.1, 1.1), damp(5, dt));
    this.gazePitch = lerp(this.gazePitch, clamp(m.gazePitch, -0.45, 0.5), damp(5, dt));
    const nod = m.talking * 0.07 * Math.sin(t * 11) * Math.sin(t * 3.1);
    // The eyes stay on what they were on: the neck gives back what the body leans.
    rot(this.gazePitch * 0.35 - fold * 0.5 + (g ? g.head.x * k * 0.4 : 0) + (h ? h.head.x * hk * 0.4 : 0), this.gazeYaw * 0.4, 0, rig.bone('neck').quaternion);
    rot(this.gazePitch * 0.5 + nod - walk * 0.04 - run * 0.1 - fold * 0.3 + (g ? g.head.x * k * 0.6 : 0) + (h ? h.head.x * hk * 0.6 : 0), this.gazeYaw * 0.45 + (g ? g.head.y * k : 0) + (h ? h.head.y * hk : 0), (g ? g.head.z * k : 0) + (h ? h.head.z * hk : 0), rig.bone('head').quaternion);
    this.face.setGaze(this.gazeYaw * 0.15, this.gazePitch * 0.15);

    // Ears sweep back with speed and flick now and then.
    const flick = Math.max(0, Math.sin(t * 0.83 + 2)) ** 24 * 0.35;
    const ear = this.earLag.update(-walk * 0.3 - this.bounce.update(walk * Math.cos(2 * ph), dt) * 0.08 - j.drift * (j.drift > 0 ? 0.45 : 0.25), dt);
    if (rig.has('earL')) {
      const up = g ? g.ears * k : 0;
      rot(ear + up, 0, -flick, rig.bone('earL').quaternion);
      rot(ear + up, 0, flick * 0.4, rig.bone('earR').quaternion);
    }

    // Arms: hang at the sides, swing opposite the legs, rest on the lap when seated.
    for (const side of [1, -1] as const) {
      const s = side === 1 ? 'L' : 'R';
      // In a seat too narrow for the shoulders, the elbows come forward of the chair's sides and
      // the hands meet on the lap, so no arm passes through an armrest or a wing.
      const tuck = sit * clamp((this.halfWidth - (m.seat?.width ?? 1) + 0.09) / 0.12, 0, 1);
      const swing = side * (0.55 * walk + 0.25 * run) * Math.cos(ph) + 0.02 * Math.sin(t * 1.7 + side) - sit * 0.2 - tuck * 0.28 + j.wind * 0.75 - j.arms * 0.35;
      rot(swing, 0, -side * (HANG.arm - sit * 0.1 + tuck * 0.12 - j.arms * 1.05), rig.bone(`arm${s}`).quaternion);
      const bend = HANG.fore + walk * (0.35 + 0.3 * Math.max(0, -side * Math.cos(ph))) + run * 0.6 + sit * 0.78 + tuck * 0.12 + j.arms * 0.3 + j.wind * 0.2;
      rot(0, -side * bend, 0, rig.bone(`fore${s}`).quaternion);
      rot(0, -side * HANG.hand, 0, rig.bone(`hand${s}`).quaternion);
      for (const n of JOINTS) rig.bone(`${n}${s}`).quaternion.identity();
    }
    if (h) this.emoter.arms(h, hk);
    // A hand with a glass in it keeps hold of it, whatever the other one does; from anything else both are taken away.
    if (g) this.emoter.arms(g, k, held ? [false, held.free] : undefined);

    const trail = this.trail.update(-j.drift * 0.6, dt);
    // Legs: place each foot, then solve the knee.
    for (const side of [1, -1] as const) {
      const s = side === 1 ? 'L' : 'R';
      hip.copy(rig.rest(`thigh${s}`)).sub(rest).applyQuaternion(qHips).add(hips.position);
      const down = TAU * duty, f = (ph + (side === 1 ? 0 : Math.PI) + TAU - Math.PI * (0.5 - duty)) % TAU;
      let z: number, lift = 0, pitch = 0;
      if (f < down) z = stride * (1 - (2 * f) / down);
      else {
        const u = (f - down) / (TAU - down);
        z = -stride * Math.cos(Math.PI * u);
        lift = Math.sin(Math.PI * u) * (0.05 + 0.03 * m.speed);
        pitch = (0.45 + 0.35 * run) * Math.sin(TAU * u);
      }
      target.set(side * legs.hipWidth, legs.ankle + lift * walk + tiptoe, z * walk);
      const front = side === this.lead;
      if (j.air) {
        // Off the floor: from a stand both knees tuck up, feet behind; on the move one leg reaches ahead and the other trails.
        v.set(side * legs.hipWidth, legs.ankle + long * lerp(front ? 0.27 : 0.21, front ? 0.24 : 0.26, moving), long * lerp(front ? -0.12 : -0.2, front ? 0.42 : -0.52, moving));
        target.lerp(v, j.air);
      }
      v.set(side * (legs.hipWidth + 0.015), hip.y - 0.045, hip.z + (legs.thigh + legs.shin) * 0.93);
      target.lerp(v, sit);
      pole.set(0, sit, 1);
      const at = dance?.feet[side === 1 ? 0 : 1];
      if (at) {
        target.lerp(this.placed(side, at), k);
        // The knee goes the way the toes do.
        pole.x = Math.sin(at.turn * k);
      }
      solveLeg(hip, target, pole, legs.thigh, legs.shin, qUpper, qLower);
      rig.bone(`thigh${s}`).quaternion.copy(q1.copy(qHips).invert()).multiply(qUpper);
      rig.bone(`shin${s}`).quaternion.copy(q1.copy(qUpper).invert()).multiply(qLower);
      if (this.skirt) {
        // On a seat it is tucked under the thigh and goes with the leg.
        rot(this.push(this.skirt, legs.thigh, legs.shin) + Math.max(0, trail) * 0.4 + j.bend * 0.35, 0, 0, rig.bone(`skirt${s}`).quaternion).slerp(rig.bone(`thigh${s}`).quaternion, sit);
        rig.bone(`hem${s}`).quaternion.identity().slerp(rig.bone(`shin${s}`).quaternion, sit);
        // The front of it goes with the leg, and on a seat settles: what hung off the leg by a hand's breadth lies down on it.
        for (const [name, r] of [['lap', this.skirt.thigh], ['drape', this.skirt.calf[0]]] as const) {
          const bone = rig.bone(`${name}${s}`), flat = (1 - SETTLED) * sit;
          bone.scale.z = 1 - flat; bone.position.set(0, 0, (r + 0.018) * flat); bone.quaternion.identity();
        }
      }
      // Toes point down behind the push, and come up to meet the floor.
      const point = j.toes * TIPTOE * (1 - j.air) + j.air * (0.35 + 0.4 * j.drift + (front ? -0.15 : 0.35) * moving);
      if (at) qFoot.setFromEuler(e.set(lerp(pitch * walk + point, at.pitch, k), at.turn * k, 0, 'YXZ'));
      else rot(lerp(pitch * walk + point, -1.15, sit), 0, 0, qFoot);
      rig.bone(`foot${s}`).quaternion.copy(q1.copy(qLower).invert()).multiply(qFoot);
    }

    if (this.skirt) {
      // The cloth between the legs goes half with each, and on a seat dips between them.
      const mid = rig.bone('between'), flat = (1 - SETTLED) * sit;
      if (dance) this.draw(k);
      mid.quaternion.copy(rig.bone('thighL').quaternion).multiply(rig.bone('lapL').quaternion).slerp(q1.copy(rig.bone('thighR').quaternion).multiply(rig.bone('lapR').quaternion), 0.5);
      mid.scale.z = 1 - flat;
      mid.position.copy(rig.rest('between')).sub(rig.rest('hips')).add(v.set(0, 0, (this.skirt.thigh + 0.018) * flat - DIP * sit).applyQuaternion(mid.quaternion));
    }

    // Tail: sways on its own, trails behind a turn, and curls round to the side on a seat.
    const wag = g ? g.wag * k : 0;
    this.sway += dt * (1.3 + walk * 5 + wag * 7);
    const lag = this.tailLag.update(clamp(-m.turn * 0.16, -0.5, 0.5), dt);
    // On a seat it lies along the cushion or over the lap instead (tail.ts), with only its end stirring.
    if (m.seated && m.seat && this.tail && this.laidFor !== m.seat) { this.laidFor = m.seat; this.lay(m.seat, sitY); }
    const shape = this.tail;
    // Over a jump it goes up and down about its root, never lower than the body's own height leaves room for.
    const whip = Math.max(trail, (sink - j.rise) / Math.max(this.tailReach, 0.3));
    if (!shape || !m.touch || m.seated) this.wayTo.root = this.wayTo.joint = 0;
    else if ((this.rethink -= dt) <= 0) { this.rethink = 1 / 15; giveWay(shape, rig.rest('tail0'), this.tailReach, lag * 0.6, m.touch, this.wayTo); }
    this.way.root = lerp(this.way.root, this.wayTo.root, damp(12, dt));
    this.way.joint = lerp(this.way.joint, this.wayTo.joint, damp(12, dt));
    for (let i = 0; i < spec.tailBones; i++) {
      const wave = (0.06 + walk * 0.07 + wag * 0.06) * Math.sin(this.sway - i * 0.75);
      const lift = i === 0 ? (m.tailLift ?? 0) + whip : (whip * 0.5) / spec.tailBones;
      if (shape?.stiff) rot(lift - this.way.root, wave + lag * 0.6, 0, q2);
      else rot(lift, wave + lag * 0.6 + (i ? this.way.joint : this.way.root), 0, q2);
      if (this.tail && this.laidFor && sit > 0) {
        rot(i === spec.tailBones - 1 ? 0.07 * Math.max(0, Math.sin(this.sway * 0.8)) : 0, 0, 0, q1);
        q2.slerp(q1.premultiply(this.laid[i]), sit);
      }
      rig.bone(`tail${i}`).quaternion.copy(q2);
    }

    // Wings: held out a little standing, and shut flat against the back on a seat.
    if (rig.has('wingL')) {
      const shut = Math.max(sit, 0), stir = 0.05 * breath * (1 - shut);
      // In a jump they open: raised for the push, beaten down with it, and held up and wide against the fall.
      const beat = this.wingLag.update(j.wind * 0.5 - j.drift * 0.5, dt), wide = j.air * 0.45;
      for (const side of [1, -1] as const) {
        const wing = rig.bone(side === 1 ? 'wingL' : 'wingR');
        rot(0, side * ((1 - shut) * (1.0 - wide) + stir), side * (0.12 + beat + (g ? g.wings * k : 0)) * (1 - shut), wing.quaternion);
        wing.scale.set(1 - 0.62 * shut, 1, 1);
      }
    }

    // A dance turns all of it on the spot, feet and hips alike. Broken off, it comes back the short way, and never swaps sides on it.
    if (dance) {
      this.spun = k < 1 ? this.spun + angleDelta(this.spun, dance.turn) : angleDelta(0, dance.turn);
      hips.position.applyAxisAngle(UP, this.spun * k);
      hips.quaternion.premultiply(q1.setFromAxisAngle(UP, this.spun * k));
    } else this.spun = 0;

    // Blink: a quick close and a slower open, at uneven intervals.
    this.blinkIn -= dt;
    if (this.blinkIn < -0.2) this.blinkIn = 2 + 3.5 * Math.abs(Math.sin(t * 12.9898));
    const since = -this.blinkIn;
    this.blink = since < 0 ? 0 : since < 0.07 ? since / 0.07 : Math.max(0, 1 - (since - 0.07) / 0.13);
    this.face.setBlink(Math.max(this.blink, g ? g.shut * k : 0));
  }
}
