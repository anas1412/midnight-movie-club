import { slowly } from '../core/slowly';
import { CylinderGeometry, Group, Mesh, Vector3, type Object3D } from 'three';
import type { BuiltCharacter } from '../characters/body';
import { Character } from '../characters/character';
import { LETS_GO, LONG, TableHands } from '../characters/hands';
import type { Hold } from '../characters/holding';
import { stockSpec, type StockName } from '../characters/stock';
import { angleDelta, clamp, damp, lerp, smoothstep } from '../core/math';
import { BEFORE_DESK } from '../play/desk';
import { DRINKS, Glass } from '../play/drinks';
import { atTap, courseOf, glassAt, glassX, GLIDE, onCounter, pours, servedNow, type Order } from '../play/service';
import type { Player } from '../player/controller';
import type { Materials } from '../render/materials/library';
import type { Quality } from '../render/quality';
import { CASHIER } from './games';
import { COUNTERS, GAMES, GROUND_FLOOR, UP } from './layout';
import { seesBarman } from './openings';
import { BAR, BEHIND } from './props/bar';
import { CAGE, DESK } from './props/cashier';
import { TAPS } from './props/tap';

const CELL = 0.012, ROOM_TO_WALK = 0.85, IDLE_FOR = 15, POLISHES = 0, AFTER = 1.4, COINS = 9, COUNTS = 2.6;
const { below } = COUNTERS;
export const BARMAN = { idle: below.z - 0.31, serves: below.z - 0.17, draws: below.z - 0.24, hand: 0.1 };
export const TELLER = { x: CASHIER.x + CAGE.stand.z, y: CAGE.floor, z: CASHIER.z, yaw: Math.PI / 2 };
const onDesk = (x: number, z: number, y = 0): Vector3 => new Vector3(CASHIER.x + z, DESK.top + y, CASHIER.z - x);
export const BOOK_IN = DESK.grille - 0.11, BOOK_OUT = DESK.grille + 0.137;
const HEAPS = [onDesk(-0.235, 0.485), onDesk(-0.2, 0.565)] as const;

type Eye = { x: number; y: number; z: number };
export const barInSight = ({ y, z }: Eye): boolean => y < UP && z > GAMES.z1 - 1 && z < GROUND_FLOOR.z1;
export const deskInSight = ({ y, z }: Eye): boolean => y < UP && z < GROUND_FLOOR.z0 + 2.5;
export const atWindow = (p: { x: number; z: number; floor: number; present: boolean }): boolean => p.present && p.floor < 1 && Math.hypot(p.x - BEFORE_DESK.x, p.z - BEFORE_DESK.z) < 0.6;

const looking = { yaw: 0, pitch: 0 }, eyes = new Vector3(), spot = new Vector3();
function lookFrom(c: Character, at: Player | null, wander: number): typeof looking {
  const { x, y, z } = c.group.position, yaw = c.group.rotation.y;
  if (!at) { looking.yaw = 0.45 * Math.sin(wander * 0.37) - yaw * 0.4; looking.pitch = 0.06; return looking; }
  at.eyes(eyes);
  looking.yaw = clamp(angleDelta(yaw, Math.atan2(eyes.x - x, eyes.z - z)), -1, 1);
  looking.pitch = clamp(Math.atan2(y + c.rig.rest('head').y + 0.12 - eyes.y, Math.hypot(eyes.x - x, eyes.z - z)), -0.3, 0.35);
  return looking;
}

export class Barman {
  x = below.x;
  z = BARMAN.idle;
  yaw = 0;
  hold: Hold | null = { what: 'polish', which: POLISHES };
  private speed = 0;
  private since = 9;
  private greets = 0;

  plan(dt: number, time: number, players: readonly Player[]): Player | null {
    const orders = players.flatMap((p, i) => (p.present && p.floor < 1 && p.hold?.what === 'order' && p.hold.t > 0 ? [{ i, t: p.hold.t }] : [])), now = servedNow(orders);
    const guest = now === null ? null : players[now], o = guest?.hold as Order | undefined;
    this.since = o ? 0 : this.since + dt;
    if (o && o.t < 0.2) this.greets = 0.9;
    this.greets = Math.max(0, this.greets - dt);
    const draws = !!o && atTap(o), goal = draws ? TAPS.below.x : guest && o ? glassX(guest.x) - BARMAN.hand : below.x + 0.5 * Math.sin(Math.floor(time / IDLE_FOR) * 2.4), { set, laid } = courseOf(o?.which ?? POLISHES), near = draws ? BARMAN.draws : o && o.t > set - 0.35 && o.t < laid + 0.12 ? BARMAN.serves : BARMAN.idle;
    const dx = clamp(goal, below.x - ROOM_TO_WALK, below.x + ROOM_TO_WALK) - this.x, far = Math.abs(dx), pace = o ? clamp(far * 5, 0.5, 2.2) : clamp(far * 3, 0.15, 0.6), by = Math.min(far, pace * dt);
    if (far > 0.004 && (o || this.since > AFTER)) this.x += Math.sign(dx) * by;
    const walked = far > 0.03 && (o || this.since > AFTER) ? pace : 0;
    this.speed = lerp(this.speed, walked, damp(12, dt));
    this.yaw += angleDelta(this.yaw, walked && far > 0.14 ? Math.sign(dx) * 1.35 : 0) * damp(o ? 11 : 6, dt);
    this.z = lerp(this.z, near, damp(6, dt));
    this.hold = o && guest ? pours(o, guest.x, this.hold) : this.since > AFTER ? { what: 'polish', which: POLISHES } : null;
    return guest;
  }
  get motion(): { speed: number; talking: number } { return { speed: this.speed, talking: this.greets > 0 ? 0.5 : 0 }; }
}

export class Teller {
  readonly hands = new TableHands([onDesk(0.15, 0.5), onDesk(-0.13, 0.5)]);
  out = 0;
  counted = 0;
  carried = -1;
  private handing = -1;
  private giving = false;
  private counting = -1;
  private rest = 1;

  update(dt: number, wanted: boolean): void {
    const near = (z: number): Vector3 => onDesk(-0.09, z - 0.085, 0.012);
    if (this.handing < 0 && wanted !== this.giving && this.counting < 0) {
      this.giving = wanted; this.handing = 0;
      this.hands.do('rake', near(wanted ? BOOK_OUT : BOOK_IN), near(wanted ? BOOK_IN : BOOK_OUT));
    }
    if (this.handing >= 0) {
      this.handing += dt / LONG.rake;
      const k = smoothstep(0.28, LETS_GO, Math.min(1, this.handing));
      this.out = this.giving ? k : 1 - k;
      if (this.handing >= 1) { this.handing = -1; this.rest = 0.6; }
    } else if (this.counting >= 0) {
      this.counting += dt / LONG.place;
      if (this.counting >= 1) { this.counting = -1; this.counted = (this.counted + 1) % (COINS * 2); this.rest = this.counted % COINS ? 0.15 : COUNTS; }
    } else if (!wanted && (this.rest -= dt) <= 0) {
      const [a, b] = this.heaps;
      this.counting = 0;
      this.hands.do('place', a, b);
    }
    this.carried = this.counting;
    this.hands.update(dt);
  }
  get heaps(): readonly [Vector3, Vector3] { return this.counted < COINS ? HEAPS : [HEAPS[1], HEAPS[0]]; }
  coin(i: number, to: Vector3): Vector3 {
    const done = this.counted % COINS, [a, b] = this.heaps, left = COINS - 1 - i, THICK = 0.0023;
    if (i < done) return to.copy(b).setY(b.y + i * THICK);
    if (i > done || this.carried < 0) return to.copy(a).setY(a.y + left * THICK);
    const over = smoothstep(0.28, LETS_GO, this.carried);
    return to.copy(a).lerp(b, over).setY(a.y + lerp(left, done, over) * THICK + 0.07 * Math.sin(Math.PI * over));
  }
}

const AT_REST: Hold = { what: 'polish', which: POLISHES };

export class Staff {
  readonly group = new Group();
  private barman: Character | null = null;
  private teller: Character | null = null;
  readonly behindBar = new Barman();
  readonly atDesk = new Teller();
  private glasses = new Map<number, { which: number; glass: Glass }>();
  private coins: Mesh[];
  private fresh = new Set<Character>();
  private culled: Object3D[] = [];

  constructor(private mats: Materials, private quality: Quality, private slides: (out: number) => void) {
    this.group.userData.dynamic = true;
    const coin = new CylinderGeometry(0.0145, 0.0145, 0.0021, 18).translate(0, 0.0011, 0);
    this.coins = Array.from({ length: COINS }, () => new Mesh(coin, mats.brass));
  }

  get tends(): boolean { return this.barman !== null; }

  async fill(make: (what: StockName, cell: number) => Promise<BuiltCharacter>, prepare: (newcomer: Object3D) => Promise<void> = async () => {}, rest: () => Promise<void> = async () => {}): Promise<void> {
    const hire = async (what: 'barman' | 'teller'): Promise<Character> => {
      const built = await make(what, CELL), c = new Character(stockSpec(what), this.mats, { ...this.quality, bodyCell: CELL }, built, true);
      await slowly(c.dressing, rest);
      c.group.visible = false;
      this.group.add(c.group);
      c.update(0, { speed: 0, turn: 0, talking: 0, seated: false, seat: null, gazeYaw: 0, gazePitch: 0, hold: what === 'barman' ? AT_REST : null });
      await prepare(c.group);
      this.fresh.add(c);
      return c;
    };
    this.barman = await hire('barman');
    this.barman.standBehind(BAR.h - BEHIND.floor);
    this.teller = await hire('teller');
    this.teller.place(TELLER.x, TELLER.z, TELLER.yaw, TELLER.y);
    this.group.add(...this.coins);
  }

  update(dt: number, time: number, eye: Eye, players: readonly Player[], calm = true): void {
    if (this.culled.length) { for (const o of this.culled) o.frustumCulled = true; this.culled = []; this.group.scale.setScalar(1); }
    const shows = (c: Character, inSight: boolean): boolean => (this.fresh.has(c) ? calm : inSight);
    const step = Math.min(dt, 0.1), nearest = (x: number, z: number, most: number): Player | null => players.reduce<Player | null>((a, p) => { const d = Math.hypot(p.x - x, p.z - z); return p.present && p.floor < 1 && d < most && (!a || d < Math.hypot(a.x - x, a.z - z)) ? p : a; }, null);
    const { barman, teller, behindBar: b, atDesk: d } = this;
    if (barman) {
      const seen = barman.group.visible = shows(barman, barInSight(eye) && seesBarman(eye)), guest = b.plan(step, time, players);
      if (seen) {
        barman.place(b.x, b.z, b.yaw, BEHIND.floor);
        const { yaw, pitch } = lookFrom(barman, guest ?? nearest(b.x, b.z + 0.6, 3.6), time);
        barman.update(step, { ...b.motion, turn: 0, seated: false, seat: null, gazeYaw: yaw, gazePitch: pitch, hold: this.fresh.has(barman) ? AT_REST : b.hold });
        barman.setDistance(Math.hypot(eye.x - b.x, eye.z - b.z));
      }
      this.lay(players, barman.handSize, seen);
    }
    if (teller) {
      const seen = teller.group.visible = shows(teller, deskInSight(eye)), guest = players.find(atWindow) ?? null;
      d.update(step, guest !== null);
      this.slides(d.out);
      if (seen) {
        const { yaw, pitch } = lookFrom(teller, guest ?? nearest(BEFORE_DESK.x, BEFORE_DESK.z, 2.2), time * 0.4), down = d.carried >= 0;
        teller.update(step, { speed: 0, turn: 0, talking: 0, seated: false, seat: null, gazeYaw: down ? -0.3 : yaw, gazePitch: down ? 0.42 : pitch, hands: d.hands });
        teller.setDistance(Math.hypot(eye.x - TELLER.x, eye.z - TELLER.z));
      }
      this.coins.forEach((c, i) => { c.visible = seen; d.coin(i, c.position); });
    }
    if (calm && this.fresh.size) this.drawOnce();
  }

  private drawOnce(): void {
    for (const c of this.fresh) c.group.traverse((o) => { if (o.frustumCulled) { o.frustumCulled = false; this.culled.push(o); } });
    this.fresh.clear();
    this.group.scale.setScalar(0.001);
  }

  private lay(players: readonly Player[], from: number, seen: boolean): void {
    players.forEach((p, i) => {
      const o = p.present && p.hold?.what === 'order' ? p.hold : null, on = o && seen && onCounter(o), had = this.glasses.get(i);
      if (had && (!on || had.which !== o.which)) { had.glass.dispose(); this.glasses.delete(i); }
      if (!on) return;
      let laid = this.glasses.get(i);
      if (!laid) { this.glasses.set(i, (laid = { which: o.which, glass: new Glass(this.mats, DRINKS[o.which]) })); this.group.add(laid.glass.group); }
      const { group } = laid.glass, slid = clamp((o.t - courseOf(o.which).laid) / GLIDE, 0, 1);
      group.position.copy(glassAt(o.which, o.t, p.x, spot)).setY(BAR.h);
      group.rotation.y = Math.PI * slid;
      group.scale.setScalar(lerp(from, p.character.handSize, slid));
    });
  }
}
