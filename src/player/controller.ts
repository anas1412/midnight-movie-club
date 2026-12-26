import { Vector3 } from 'three';
import type { Character } from '../characters/character';
import type { Motion } from '../characters/animator';
import type { DanceName } from '../characters/dances';
import { LASTS, type Doing, type Emote } from '../characters/emotes';
import type { Hold } from '../characters/holding';
import { DOWN, JUMP, riseAt } from '../characters/jump';
import type { Touch } from '../characters/tail';
import type { Input } from '../core/input';
import { angleDelta, clamp, damp, lerp } from '../core/math';
import { backed, PANELLING, pushApart, pushOut, type Bounds, type Box } from '../world/colliders';
import type { FollowCamera } from './camera';
import { wayRound, type Spot } from './route';
import { nearestFreeSeat, standPoint, type Seat } from './seats';

/** Metres a second, walking and with the run key held. */
export const WALK = 1.15, RUN = 3.4;
/** How thick a snout or beak is, as far as walls and furniture are concerned. */
const TIP = 0.06;
/** How much of a jump the camera behind the guest goes up with. Seen through their own eyes, it is all of it. */
const FOLLOW = 0.35;
/** Someone else's jump is played this many seconds behind what their browser last said: the time between two of its messages, so it is seen from its start. */
const BEHIND = 0.07;

/** One floor of the house as a walker knows it. */
export interface Level {
  boxes: readonly Box[]; bounds: Bounds; seats: Seat[];
  /** How high the ground stands at a spot, where it is not one flat floor: on the stairs. */
  height?: (x: number, z: number) => number;
  /** What a tail gives way to, where that is not what the body does: tails lie over low steps. */
  tailBoxes?: readonly Box[];
  /** What the camera keeps inside and out of, where that is not what the walker does. */
  view?: { boxes: readonly Box[]; bounds: Bounds };
}
const eye = new Vector3();
const one: Box[] = [];
const REST = { x: 0, z: 0 };
/** Seconds it takes to get clear of a seat, and the pace of the steps meanwhile. */
const RISING = 0.45, SHUFFLE = 0.5;

/**
 * One guest in the room: where they stand or sit. The guest the player is
 * controlling reads the keyboard; the others stay put and watch.
 */
export class Player {
  x: number; z: number; yaw: number;
  seat: Seat | null = null;
  /** Whether somebody is playing this guest. A guest nobody plays is not in the room at all. */
  present = false;
  private spawn: { x: number; z: number; yaw: number };
  /** Everyone else in the room. */
  others: Player[] = [];
  /** Set while someone in another browser plays this guest: where they last said they were. */
  remote: { x: number; z: number; yaw: number; gazeYaw: number; gazePitch: number; y: number; jump?: number; emote?: Doing } | null = null;
  /** How loudly this guest is speaking, 0..1. */
  talking = 0;
  /** Set while the player is watching the film full-window: the guest stays exactly where they are. */
  still = false;
  /** Which way to turn while held still: to the mirror, whoever is being tried on. Null leaves them as they are. */
  facing: number | null = null;
  /** Whether this is the guest the player is controlling. */
  active = false;
  private speed = 0;
  /** The seat they are on their way to, the spots still to pass on the way, and seconds until they give up. */
  private going: { seat: Seat | null; yaw: number; way: Spot[]; left: number } | null = null;
  /** Seconds left of walking clear of a seat, when furniture is ignored. */
  private rising = 0;
  private riseTo = { x: 0, z: 0 };
  /** Seconds since the jump began, or null with both feet on the floor. */
  private leap: number | null = null;
  /** The pace the jump was begun at, which carries on through the air, and the way last walked. */
  private launch = 0;
  private heading = { x: 0, z: 0 };
  /** How far into a jump the other browser last said its guest was. */
  private heard: number | undefined;
  /** The emote under way, and how far into it it ends unless its key is still down. */
  private doing: Doing | null = null;
  private until = 0;
  /** The emote the other browser last spoke of, and seconds since it said anything new about it. */
  private seen: Doing | undefined;
  private stale = 0;
  /** Called when this guest begins an emote, here or in another browser. */
  began: ((what: Emote) => void) | null = null;
  /** The beat of the room, for dancing to. */
  rhythm: (() => number) | null = null;
  private motion: Motion = { speed: 0, turn: 0, seated: false, seat: null, gazeYaw: 0, gazePitch: 0, talking: 0 };

  constructor(
    public character: Character, private input: Input, private view: FollowCamera,
    private boxes: readonly Box[], private bounds: Bounds, private seats: Seat[],
    spawn: { x: number; z: number; yaw: number },
  ) {
    this.spawn = spawn;
    this.tailBoxes = boxes;
    this.x = spawn.x; this.z = spawn.z; this.yaw = spawn.yaw;
  }

  /** Brings the guest into the room, or takes them out of it: off their seat and back to the door. */
  setPresent(present: boolean): void {
    if (this.present === present) return;
    this.present = present;
    this.character.group.visible = present;
    if (present) return;
    this.setSeat(null);
    this.hold = null;
    this.remote = null; this.leap = null; this.heard = undefined; this.doing = null; this.seen = undefined;
    this.speed = 0; this.rising = 0;
    this.x = this.spawn.x; this.z = this.spawn.z; this.yaw = this.spawn.yaw;
  }

  /** The same guest in other clothes, from where they are. */
  change(into: Character): void {
    into.stepped = this.character.stepped;
    into.group.visible = this.character.group.visible;
    into.group.position.copy(this.character.group.position); into.group.quaternion.copy(this.character.group.quaternion);
    this.character = into;
  }

  /** Puts the guest on this spot at once, standing. */
  standAt(x: number, z: number, yaw: number): void {
    this.setSeat(null);
    this.remote = null; this.going = null; this.leap = null; this.doing = null; this.seen = undefined;
    this.speed = 0; this.rising = 0;
    this.x = x; this.z = z; this.yaw = yaw;
  }

  /** How high the floor this guest is on stands: the hall's, or the cinema's upstairs. */
  floor = 0;

  /** Moves the guest to another floor: its walls, furniture and seats, and its height. */
  setLevel(level: Level): void {
    this.going = null;
    this.boxes = level.boxes; this.bounds = level.bounds; this.seats = level.seats;
    this.height = level.height ?? null;
    this.tailBoxes = level.tailBoxes ?? level.boxes;
    this.floor = this.height ? this.height(this.x, this.z) : level.bounds.floor ?? 0;
  }
  private height: ((x: number, z: number) => number) | null = null;
  private tailBoxes: readonly Box[] = [];
  /**
   * Called with each step the player's guest is about to take, before walls and furniture have
   * their say: where a step crosses onto the stairs or off them, the floor underfoot changes here.
   */
  crossing: ((from: { x: number; z: number }, to: { x: number; z: number }) => void) | null = null;
  /** How far to lift the tail over the ground behind, standing here: the house knows where its stairs are. */
  tailOver: ((x: number, z: number, yaw: number, floor: number) => number) | null = null;
  private tailLift = 0;

  /** Hands the keyboard and camera to this guest. */
  takeControl(): void {
    this.active = true;
    this.view.yaw = this.yaw + Math.PI;
    this.view.snap();
  }

  /** Takes a seat, or leaves the one held, without any walking. */
  setSeat(seat: Seat | null): void {
    if (this.seat === seat) return;
    if (this.seat) this.seat.occupant = null;
    if (seat) seat.occupant = this.character.name;
    else if (this.remote) this.rising = RISING;
    this.seat = seat;
  }

  /** Where the head is turned, for telling other browsers. */
  get gaze(): { yaw: number; pitch: number } {
    return { yaw: this.motion.gazeYaw, pitch: this.motion.gazePitch };
  }

  /** Seconds into a jump, for telling other browsers; null when there is none. */
  get jumping(): number | null {
    return this.leap;
  }

  /** Whether a jump is under way and the feet are not back on the floor yet. */
  get aloft(): boolean {
    return this.leap !== null && this.leap < DOWN;
  }

  /**
   * Jumps, from a stand, a walk or a run. One press is one jump, and the next has to wait for the end of it.
   * Not from a seat or on the way to or from one, not while something else has the player's hands, and
   * not on the stairs: the hall's ceiling is too low over the first flight. A jump that carries on from a
   * floor onto the steps comes down on them, as its height is counted from the ground underfoot.
   */
  jump(): void {
    if (!this.active || this.still || this.seat || this.going || this.rising > 0 || this.height || this.leap !== null) return;
    this.leap = 0;
    this.launch = this.speed;
    this.doing = null;
  }

  /** What this guest has in their hands (characters/holding.ts). For one played elsewhere, what that browser says. */
  hold: Hold | null = null;

  /** The emote under way, for telling other browsers. */
  get emoting(): Doing | null {
    return this.doing;
  }

  /** Whether the player's own guest is on the way somewhere. */
  private get moving(): boolean {
    const a = this.still || this.seat ? REST : this.input.axis();
    return a.x !== 0 || a.z !== 0 || this.going !== null || this.rising > 0 || this.leap !== null;
  }

  /** Begins an emote, standing or seated, but for a dance, which takes both feet. Not on the way anywhere: walking ends one. Asked for again, applause goes on longer, and one dance turns into another. */
  emote(what: Emote, dance?: DanceName): void {
    if (!this.active || !this.present || this.moving || (what === 'dance' && this.seat)) return;
    if (this.doing?.what === what) {
      if (what === 'dance') this.doing.dance = dance;
      if (what === 'applaud') this.until = this.doing.t + LASTS[what];
      return;
    }
    this.doing = { what, t: 0, dance };
    this.until = LASTS[what];
    this.began?.(what);
  }

  /** Carries the emote on by `dt`, or ends it. */
  private emoteOn(dt: number): void {
    const far = this.remote;
    if (this.doing) this.doing.t += dt;
    if (!far) {
      if (this.doing && (this.moving || (this.doing.t >= this.until && !(this.doing.what === 'applaud' && this.active && this.input.isHeld('applaud'))))) this.doing = null;
      return;
    }
    const e = far.emote, was = this.seen;
    // As with a jump: another has begun over there when it is a different one, or they are less far into it than they were.
    if (e && (!was || was.what !== e.what || e.t < was.t)) { this.doing = { what: e.what, t: Math.max(0, e.t - BEHIND), dance: e.dance }; this.began?.(e.what); }
    // A dance that had stopped with its browser put away goes on when that comes back.
    else if (e?.what === 'dance' && was && e.t > was.t && !this.doing) this.doing = { what: e.what, t: e.t, dance: e.dance };
    else if (e && this.doing?.what === e.what) this.doing.dance = e.dance;
    this.stale = e && was && e.t === was.t ? this.stale + dt : 0;
    this.seen = e;
    // A browser put away in the background stops in the middle of one: nobody applauds or dances for ever.
    if (this.doing && (!e || (e.what === 'applaud' || e.what === 'dance' ? this.stale > 1 : this.doing.t >= LASTS[e.what]))) this.doing = null;
  }

  /** Ends a jump at once, feet on the floor. */
  land(): void {
    this.leap = null;
  }

  /** Puts the guest straight onto a seat. */
  sitOn(seat: Seat): void {
    this.setSeat(seat);
    this.x = seat.x; this.z = seat.z; this.yaw = seat.yaw;
  }

  /** The seat the player could take right now. */
  seatInReach(): Seat | null {
    return this.seat || this.going ? null : nearestFreeSeat(this.seats, this.x, this.z);
  }

  /** The floor this guest takes up, as circles for others to keep clear of: their body standing, feet stuck out seated. A tail is soft and stops nobody. */
  private footprint(): { x: number; z: number; r: number }[] {
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw), at = (d: number, r: number): { x: number; z: number; r: number } => ({ x: this.x + fx * d, z: this.z + fz * d, r });
    if (this.seat) return [at(this.seat.front + 0.1, 0.16)];
    return [at(0, this.character.radius)];
  }

  /** What is close enough to meet this guest's tail: furniture, and other people. */
  private nearBoxes: Box[] = [];
  private nearPeople: { x: number; z: number; r: number }[] = [];
  private touching: Touch = (x, y, z, r) => {
    const up = y + this.off, s = Math.sin(this.yaw), c = Math.cos(this.yaw), px = this.x + x * c + z * s, pz = this.z - x * s + z * c, p = { x: px, z: pz };
    for (const b of this.nearBoxes) if (b.height > up - r) { one[0] = b; pushOut(p, r, one, this.bounds); }
    if (!this.nearBoxes.length) pushOut(p, r, [], this.bounds);
    pushApart(p, r, this.nearPeople);
    return Math.hypot(p.x - px, p.z - pz);
  };
  /** How high a jump has the guest off the floor. */
  private off = 0;
  /** Finds what the tail has to give way to here. Null when there is nothing, which is most of the time. */
  private tailRoom(): Touch | null {
    const { x, z, bounds: b } = this, far = this.character.tailReach + 0.1;
    // Someone else's guest on the stairs: this browser has no plan of what is round them there.
    if (this.seat || (!this.height && this.remote && Math.abs(this.floor - (b.floor ?? 0)) > 0.05)) return null;
    this.nearBoxes = this.tailBoxes.filter((o) => o.maxX > x - far && o.minX < x + far && o.maxZ > z - far && o.minZ < z + far).map((o) => backed(o, x, z));
    this.nearPeople = this.around().filter((o) => Math.hypot(o.x - x, o.z - z) < far + o.r);
    const wall = Math.abs(x - (b.x ?? 0)) > b.halfWidth - far - PANELLING || Math.abs(z - (b.z ?? 0)) > b.halfDepth - far - PANELLING;
    return wall || this.nearBoxes.length || this.nearPeople.length ? this.touching : null;
  }

  /** One step of the walk round to a seat; turned to face away from it once there, the guest sits. */
  private walkToSeat(dt: number): void {
    const g = this.going!, next = g.way[0];
    g.left -= dt;
    if (g.left < 0 || g.seat?.occupant) { this.going = null; return; }
    if (!next) {
      const turn = angleDelta(this.yaw, g.yaw);
      this.yaw += turn * damp(11, dt);
      this.speed = lerp(this.speed, 0, damp(12, dt));
      if (Math.abs(turn) < (g.seat ? 0.35 : 0.06)) { if (g.seat) this.setSeat(g.seat); this.going = null; }
      return;
    }
    const dx = next.x - this.x, dz = next.z - this.z, d = Math.hypot(dx, dz);
    if (d < 0.07) { g.way.shift(); return; }
    this.yaw += angleDelta(this.yaw, Math.atan2(dx, dz)) * damp(11, dt);
    this.speed = lerp(this.speed, WALK * 1.25, damp(8, dt));
    const step = Math.min(d, this.speed * dt), p = { x: this.x + (dx / d) * step, z: this.z + (dz / d) * step };
    pushApart(p, this.character.radius, this.around());
    pushOut(p, this.character.radius, this.boxes, this.bounds);
    this.x = p.x; this.z = p.z;
  }

  /** What everyone else on this floor takes up. */
  private around(): { x: number; z: number; r: number }[] {
    return this.others.filter((o) => o.present && Math.abs(o.floor - this.floor) < 1).flatMap((o) => o.footprint());
  }

  /** Sit down on the nearest seat, or stand up. A seat is only ever sat on from its front: from behind or beside it the guest walks round first. */
  interact(): void {
    if (this.going) { this.going = null; return; }
    if (this.seat) {
      this.riseTo = standPoint(this.seat);
      this.rising = RISING;
      this.seat.occupant = null;
      this.seat = null;
      return;
    }
    const seat = this.seatInReach();
    if (!seat) return;
    const way = this.wayTo(standPoint(seat, 0.95));
    this.rising = 0;
    if (way) this.going = { seat, yaw: seat.yaw, way, left: 9 };
  }
  private wayTo(to: Spot): Spot[] | null {
    const r = this.character.radius, b = this.bounds, w = b.halfWidth - r - PANELLING, d = b.halfDepth - r - PANELLING;
    return wayRound(this, to, r, this.boxes, (p) => Math.abs(p.x - (b.x ?? 0)) <= w && Math.abs(p.z - (b.z ?? 0)) <= d, 9);
  }

  /** Steps up to a spot and turns to face `yaw`; from where they are, if there is no way there. */
  stepTo(to: { x: number; z: number; yaw: number }): void {
    if (this.seat) return;
    this.rising = 0;
    this.going = { seat: null, yaw: to.yaw, way: this.wayTo(to) ?? [], left: 4 };
  }
  /** Whether they are on their way somewhere by themselves. */
  get underWay(): boolean { return this.going !== null; }

  /**
   * Keeps a guest at `p` out of walls and furniture. A snout or beak out past the body stops at walls, and at
   * furniture as tall as it is. A sharp turn sweeps it round fast; the guest is moved off no faster than a walk,
   * so that is a shuffle over a few frames, never a jump. The tail stops nothing: it bends (tail.ts).
   */
  private keepClear(p: Spot, dt: number): void {
    const r = this.character.radius, nose = this.character.noseReach;
    pushOut(p, r, this.boxes, this.bounds);
    if (nose <= r + TIP) return;
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw), tall = this.boxes.filter((b) => b.height > this.character.height * 0.75).map((b) => backed(b, p.x, p.z));
    const tx = p.x + fx * (nose - TIP), tz = p.z + fz * (nose - TIP), t = { x: tx, z: tz };
    pushOut(t, TIP, tall, this.bounds);
    const dx = t.x - tx, dz = t.z - tz, shove = Math.hypot(dx, dz), k = Math.min(1, (WALK * dt) / Math.max(shove, 1e-6));
    p.x += dx * k; p.z += dz * k;
    pushOut(p, r, this.boxes, this.bounds);
  }

  /** `watch` is what a guest who is not being controlled looks at. */
  update(dt: number, watch?: Vector3): void {
    if (!this.present) return;
    const before = this.yaw;
    const far = this.remote;
    if (this.leap !== null && ((this.leap += dt) >= JUMP || this.seat)) this.leap = null;
    if (far) {
      // Another jump has begun over there when they are in one and were not, or are less far into it than they were.
      if (far.jump !== undefined && (this.heard === undefined || far.jump < this.heard) && !this.seat) this.leap = Math.max(0, far.jump - BEHIND);
      this.heard = far.jump;
    }
    this.emoteOn(dt);
    this.off = this.leap === null ? 0 : riseAt(this.leap);
    // Played elsewhere: at the height the other browser gives, stepping with them up the stairs
    // and straight there when they appear on another floor.
    if (far) this.floor = Math.abs(far.y - this.floor) > 1 ? far.y : lerp(this.floor, far.y, damp(12, dt));
    if (far && !this.seat) {
      // Glide to where the other browser last put them.
      const k = damp(12, dt), dx = (far.x - this.x) * k, dz = (far.z - this.z) * k;
      this.x += dx;
      this.z += dz;
      this.yaw += angleDelta(this.yaw, far.yaw) * k;
      // Their steps are for the ground they cover here, whatever their line does: they never glide along on still legs, nor walk on the spot.
      if (this.rising > 0) { this.rising -= dt; this.speed = SHUFFLE; }
      else if (dt > 0) this.speed = lerp(this.speed, Math.min(Math.hypot(dx, dz) / dt, RUN * 1.5), damp(10, dt));
    } else if (this.seat) {
      const k = damp(9, dt);
      this.x = lerp(this.x, this.seat.x, k);
      this.z = lerp(this.z, this.seat.z, k);
      this.yaw += angleDelta(this.yaw, this.seat.yaw) * k;
      this.speed = 0;
    } else if (this.rising > 0) {
      this.rising -= dt;
      const k = damp(8, dt);
      this.x = lerp(this.x, this.riseTo.x, k);
      this.z = lerp(this.z, this.riseTo.z, k);
      this.speed = SHUFFLE;
    } else if (this.going && !(this.active && !this.still && Object.values(this.input.axis()).some(Boolean))) this.walkToSeat(dt);
    else {
      this.going = null;
      const a = this.active && !this.still ? this.input.axis() : REST, len = Math.hypot(a.x, a.z);
      let goal = 0;
      // Nobody stops in mid air: a jump goes on the way it was going, keys or no keys.
      if (len > 0 || (this.aloft && this.launch > 0.05)) {
        if (len > 0) {
          const sy = Math.sin(this.view.yaw), cy = Math.cos(this.view.yaw);
          this.heading.x = (-sy * a.z + cy * a.x) / len; this.heading.z = (-cy * a.z - sy * a.x) / len;
          this.yaw += angleDelta(this.yaw, Math.atan2(this.heading.x, this.heading.z)) * damp(11, dt);
        }
        const { x: wx, z: wz } = this.heading;
        // Nor do they speed up or slow down there, but for a step's worth of steering in a jump from a stand.
        goal = this.aloft ? Math.max(this.launch, len > 0 ? WALK : 0) : this.input.isHeld('run') ? RUN : WALK;
        this.speed = lerp(this.speed, goal, damp(8, dt));
        const p = { x: this.x + wx * this.speed * dt, z: this.z + wz * this.speed * dt };
        // Other guests on their feet are solid too; furniture has the last word.
        pushApart(p, this.character.radius, this.around());
        this.crossing?.({ x: this.x, z: this.z }, p);
        this.keepClear(p, dt);
        // Speed is what was actually covered, so walking into a wall does not moonwalk.
        // In a frame that took no time nobody covers anything, and that says nothing about their speed.
        if (dt > 0) this.speed = Math.min(this.speed, Math.hypot(p.x - this.x, p.z - this.z) / dt + 0.15);
        this.x = p.x; this.z = p.z;
      } else {
        this.speed = lerp(this.speed, 0, damp(10, dt));
        if (this.active && this.facing !== null) {
          this.yaw += angleDelta(this.yaw, this.facing) * damp(8, dt);
          // A bigger guest, or one with a longer snout, may need to step back from what the last one stood at.
          const p = { x: this.x, z: this.z };
          this.keepClear(p, dt);
          this.x = p.x; this.z = p.z;
        }
      }
    }

    const m = this.motion;
    m.speed = this.speed;
    m.turn = clamp(angleDelta(before, this.yaw) / Math.max(dt, 1e-4), -6, 6);
    m.seated = this.seat !== null;
    m.talking = this.talking;
    m.jump = this.leap;
    m.emote = this.doing;
    m.beat = this.rhythm?.() ?? 0;
    m.hold = this.hold;
    // The tail stays off the steps: lifted by the rise of the ground under it, behind the guest.
    const lift = this.tailOver && !this.seat ? this.tailOver(this.x, this.z, this.yaw, this.floor) : 0;
    this.tailLift = lerp(this.tailLift, lift, damp(10, dt));
    m.tailLift = this.tailLift;
    m.touch = this.tailRoom();
    // Kept while they get up again, for the pose they rise from.
    if (this.seat) m.seat = this.seat;
    if (far) {
      m.gazeYaw = far.gazeYaw;
      m.gazePitch = far.gazePitch;
    } else if (this.active) {
      // Look where the camera looks, as far as the neck allows.
      // Past the shoulder the head cannot follow. It eases back to face front there, where
      // it used to whip from one shoulder to the other as the camera crossed in front.
      const turn = angleDelta(this.yaw, this.view.yaw + Math.PI);
      const reach = 1 - clamp((Math.abs(turn) - 1.3) / 0.9, 0, 1);
      m.gazeYaw = turn * reach;
      m.gazePitch = this.view.pitch * 0.6 * reach;
    } else if (watch) {
      const dx = watch.x - this.x, dz = watch.z - this.z;
      m.gazeYaw = angleDelta(this.yaw, Math.atan2(dx, dz));
      m.gazePitch = 0;
    }
    if (this.height && !far) this.floor = this.height(this.x, this.z);
    this.character.place(this.x, this.z, this.yaw, this.floor + this.off);
    this.character.update(dt, m);
    this.character.group.visible = true;
    if (!this.active) return;
    this.character.anchor(eye);
    if (!this.view.firstPerson) eye.y -= this.off * (1 - FOLLOW);
    this.view.update(dt, eye);
  }

  /** World position of this guest's eyes. */
  eyes(out: Vector3): Vector3 {
    return this.character.eyes(out);
  }
}
