import { Vector3 } from 'three';
import { ThrowingHands } from '../characters/hands';
import type { Action } from '../core/bindings';
import { clamp, damp, lerp, smoothstep } from '../core/math';
import type { Player } from '../player/controller';
import { GAMES } from '../world/layout';
import { DARTS } from '../world/props/dartboard';
import { chalkUp, DartsView, type Chalked } from './dartsview';
import type { Game, GameHouse } from './game';
import { advise, bedOf, emptyMatch, FAR, FINE, longOf, Marker, mayOrder, mustFetch, ORDERS, seatOf, shortOf, visit, worth, type Dart, type Match, type Order } from './legs';

export const LINE = { x: DARTS.x, z: GAMES.z1 - DARTS.throw - 0.12 }, ASIDE = { x: 2.3, z: LINE.z - 0.76 }, BEFORE = { x: DARTS.x + 0.12, z: GAMES.z1 - 0.72 };
export const BESIDE_BOARD = 3.4;
const KNOCK = 1.5, PULLS = 0.8, LOOSE = 0.055, TIGHT = 0.027, SPENT = 0.09, SAG = 0.08, CARRY = 0.05;
export const CALM = { far: 1.5, near: 2.7, watching: 1 };
const MOUSE = 0.0011, KEYS = 0.16, { sin } = Math;
const WAYS = { left: [-1, 0], right: [1, 0], forward: [0, 1], back: [0, -1] } as const;

export const unsteady = (held: number): number => (held <= 0 ? LOOSE : lerp(lerp(LOOSE, TIGHT, smoothstep(0, 0.7, held)), SPENT, smoothstep(1.5, 3.2, held)));
export const sagging = (held: number): number => (held < 0 ? 0 : SAG * (1 - smoothstep(0, 0.7, held)));
export const swayAt = (t: number, much: number): { x: number; y: number } => ({ x: much * (0.66 * sin(t * 2.1) + 0.28 * sin(t * 4.7 + 1) + 0.06 * sin(t * 9.1)), y: much * (0.66 * sin(t * 2.5 + 2) + 0.28 * sin(t * 4.1) + 0.06 * sin(t * 8.3 + 1)) });

export function tellDarts(m: Match, who: number, hint: boolean, name: (i: number) => string, key: (a: Action) => string): Chalked {
  const at = seatOf(m, who), now = m.sides[m.turn], mine = at >= 0 && at === m.turn, over = mustFetch(m), beds = m.darts.map(bedOf), won = m.ends === 'won', left = 3 - m.darts.length;
  const plan = now && !over && hint ? advise(now.left, left) : null, sum = beds.reduce((a, b) => a + worth(b), 0), may = (what: Order): boolean => mayOrder(m, who, what);
  const board: Chalked = {
    head: `${m.from}`, about: 'Down to nothing, and the last dart in a double',
    sides: m.sides.flatMap((s, i) => (s ? [{ name: s.who === who ? 'You' : name(s.who), left: `${s.left}`, note: `${s.legs ? `won ${s.legs}` : ''}${s.legs && s.last !== null ? ', ' : ''}${s.last !== null ? `last visit ${s.last}` : ''}`, on: i === m.turn }] : [])),
    visit: beds.length ? `${beds.map(shortOf).join('   ')}${beds.length > 1 ? `  =  ${sum}` : ''}` : '',
    news: '', advice: '', keys: [], foot: m.best ? `Best three darts tonight: ${m.best.score}, ${m.best.who === who ? 'you' : name(m.best.who)}` : '',
  };
  if (!now) return { ...board, head: 'Darts', about: '', visit: 'Stand at the brass line', news: `${key('interact')} to play, alone or two`, foot: board.foot };
  if (won) board.news = mine ? 'Finished. The leg is yours' : `${name(now.who)} takes the leg`;
  else if (m.ends === 'bust') { const rest = m.start - sum; board.news = rest < 0 ? `Bust: ${-rest} too many. Back to ${m.start}` : rest === 1 ? `Bust: 1 left has no double. Back to ${m.start}` : `Bust: the last was no double. Back to ${m.start}`; }
  else if (over) board.news = visit(m) === 180 ? 'One hundred and eighty!' : `${visit(m)} scored`;
  else if (!mine && at >= 0) board.news = `${name(now.who)} throws`;
  if (plan) board.advice = plan.way ? `To finish:  ${plan.way.map(shortOf).join('  ')}` : `Aim for ${longOf(plan.at)}`;
  if (at < 0) { if (may('join')) board.keys = [{ keys: key('interact'), says: 'at the brass line to play too', lit: true }]; return board; }
  board.keys = [
    over && mine ? { keys: key('interact'), says: 'Fetch the darts', lit: true } : { keys: key('interact'), says: 'Hold to steady, let go to throw', lit: mine },
    { keys: 'Mouse', says: `Aim, or ${key('forward')} ${key('left')} ${key('back')} ${key('right')}`, lit: mine && !over },
    { keys: key('view'), says: hint ? 'Hide the advice' : 'Show the advice', lit: true },
    m.thrown ? { keys: key('jump'), says: 'Leave', lit: true } : { keys: key('use'), says: `Play ${m.from === 501 ? 301 : 501} instead.  ${key('jump')}: leave`, lit: true },
  ];
  return board;
}

export class Darts implements Game {
  readonly view: DartsView;
  private marker = new Marker();
  private match: Match = emptyMatch();
  private standing = false;
  private there = false;
  private knock = 0;
  private at: 'line' | 'aside' | 'board' | null = null;
  private pull = 0;
  private aimed = { x: 0, y: 0 };
  private was = { x: 0, y: 0 };
  private pace = { x: 0, y: 0 };
  private ring: Dart = { x: 0, y: 0 };
  private clock = 0;
  private held = -1;
  private pressed = false;
  private early = false;
  private waits = 0;
  private flew = 0;
  private hint = true;
  private near = 0;
  private watching = 0;
  private arms = new Map<Player, ThrowingHands>();
  private chalked = '';
  private eye = new Vector3();
  private tip = new Vector3();
  private way = new Vector3();

  constructor(private h: GameHouse, private keeping: () => boolean) {
    this.view = new DartsView(h.mats);
    this.view.onStuck = (x, y) => { h.sounds.noise('thud', { x, y, z: GAMES.z1 }, 0.55); this.chalk(); };
    this.chalk();
  }

  private get who(): number { return this.h.players.indexOf(this.h.me()); }
  get playing(): boolean { return this.standing; }
  get still(): boolean { return this.standing; }
  get free(): boolean { return this.match.sides.some((s) => !s || !this.beside(s.who)); }
  get zoom(): number { return lerp(lerp(CALM.far, CALM.near, this.near), CALM.watching, this.watching); }
  get facing(): number | null { return 0; }
  private get mine(): boolean { const at = seatOf(this.match, this.who); return at >= 0 && at === this.match.turn; }
  private get ready(): boolean { return this.mine && !mustFetch(this.match) && !this.view.busy && this.waits <= 0 && this.at === 'line' && !this.h.me().underWay; }

  stand(): void { this.standing = true; }

  private ask(what: Order, x = 0, y = 0): void {
    if (this.keeping()) { if (this.marker.order(this.who, what, x, y)) this.tell(); } else this.h.session.askDarts(ORDERS.indexOf(what), x, y);
  }
  asked(by: number, what: number, x = 0, y = 0): void {
    if (this.keeping() && this.beside(by) && this.marker.order(by, ORDERS[what], x, y)) this.tell();
  }
  private beside(i: number): boolean { const p = this.h.players[i]; return !!p && (p === this.h.me() || p.present) && !p.seat && p.floor < 1 && Math.hypot(p.x - DARTS.x, p.z - LINE.z) < BESIDE_BOARD; }

  act(action: Action): boolean {
    if (action === 'jump') { this.leave(); return true; }
    if (action === 'view') { this.hint = !this.hint; this.chalk(); return true; }
    if (action === 'use') { if (mayOrder(this.match, this.who, 'swap')) this.ask('swap'); return true; }
    if (action === 'interact') { if (this.held < 0) this.begin(); return true; }
    return action in WAYS;
  }
  press(down: boolean): void { this.pressed = down; if (down) this.begin(); }
  look(dx: number, dy: number): void {
    const k = MOUSE / (this.zoom / CALM.far);
    this.move(dx * k, -dy * k);
  }
  private move(x: number, y: number): void { this.aimed.x = clamp(this.aimed.x + x, -0.24, 0.24); this.aimed.y = clamp(this.aimed.y + y, -0.24, 0.24); }
  private begin(): void {
    if (this.ready) { this.held = 0; return; }
    this.early = this.mine && !mustFetch(this.match) && this.at === 'line';
    if (this.mine && mustFetch(this.match) && !this.view.busy && this.at === 'line' && !this.h.me().underWay) { this.at = 'board'; this.pull = 0; this.h.me().stepTo({ ...BEFORE, yaw: 0 }); }
  }
  private lands(): Dart {
    const s = swayAt(this.clock, unsteady(this.held)), whole = (v: number, most: number): number => Math.round(clamp(v, -most, most) * FINE);
    return { x: whole(this.aimed.x + s.x + this.pace.x * CARRY, FAR.x), y: whole(this.aimed.y + s.y + this.pace.y * CARRY - sagging(this.held), FAR.y) };
  }
  private follow(dt: number): void {
    const k = damp(14, dt);
    for (const a of ['x', 'y'] as const) { this.pace[a] += ((this.aimed[a] - this.was[a]) / Math.max(dt, 1e-3) - this.pace[a]) * k; this.was[a] = this.aimed[a]; }
  }
  private toss(): void {
    const d = this.ring;
    this.held = -1; this.waits = KNOCK; this.flew++;
    this.launch(this.h.me(), this.match.turn, d);
    this.ask('throw', d.x, d.y);
  }
  private launch(p: Player, side: number, d: Dart): void {
    this.hands(p).throw();
    this.inHand(p); this.view.fly(side, this.tip, d);
    this.h.sounds.noise('whoosh', { x: p.x, y: 1.5, z: p.z }, 0.12);
  }

  shot(from: Vector3, at: Vector3): void {
    const me = this.h.me(), k = this.near, brow = me.character.brow;
    me.character.anchor(from); from.x += sin(me.yaw) * brow; from.z += Math.cos(me.yaw) * brow;
    if (this.at === 'board') { at.set(DARTS.x, DARTS.y, GAMES.z1); return; }
    at.set(DARTS.x - lerp(this.aimed.x * 0.2 + 0.32, this.aimed.x * 0.6, k), lerp(1.66, DARTS.y + this.aimed.y * 0.6, k), GAMES.z1);
    at.x = lerp(at.x, DARTS.x + 0.05, this.watching); at.y = lerp(at.y, 1.5, this.watching);
  }

  sit(): void { this.there = true; this.knock = 0; this.at = null; this.held = -1; this.waits = 0; this.chalk(); }
  leave(): void {
    if (this.there) this.ask('leave');
    this.there = this.standing = this.pressed = false; this.at = null; this.held = -1; this.view.aim = null; this.view.target = null; this.chalk();
  }
  takeOver(): void { this.marker.adopt(this.match); }
  arrived(i: number): void { if (this.match.serial || this.match.sides.some((s) => s)) this.h.session.showDarts(this.match, i); }
  private tell(): void { this.hear(structuredClone(this.marker.match)); this.h.session.showDarts(this.match); }

  hear(m: Match): void {
    const was = this.match, side = m.sides[m.turn], threw = m.serial === was.serial + 1 && m.darts.length > 0;
    this.match = m;
    if (threw) {
      if (side?.who === this.who && this.flew) this.flew--;
      else { const p = side && this.h.players[side.who]; if (p && this.beside(side.who)) { this.view.show(m.turn, m.darts.slice(0, -1)); this.launch(p, m.turn, m.darts[m.darts.length - 1]); } }
      this.waits = 0;
    } else this.flew = 0;
    this.view.show(m.turn, m.darts);
    if (m.darts.length < was.darts.length || m.turn !== was.turn) { this.waits = 0; if (this.at === 'board') this.at = null; }
    if (!this.view.busy) this.chalk();
  }

  private chalk(): void {
    const t = tellDarts(this.match, this.there ? this.who : -1, this.hint, (i) => this.h.nameOf(i), this.h.key), all = JSON.stringify(t);
    if (all === this.chalked) return;
    if (this.chalked && this.there) this.h.sounds.noise('chalk', { x: 2.45, y: 1.6, z: GAMES.z1 }, 0.1);
    this.chalked = all; chalkUp(this.h.room.slate, t);
  }

  private hands(p: Player): ThrowingHands { let a = this.arms.get(p); if (!a) this.arms.set(p, (a = new ThrowingHands())); return a; }
  private inHand(p: Player): void {
    const a = this.hands(p), aim = this.way.set(DARTS.x, DARTS.y, GAMES.z1).sub(a.at[1]).normalize();
    this.tip.copy(a.at[1]).addScaledVector(aim, 0.075).addScaledVector(a.ways[1].fingers, 0.055 / Math.max(0.01, a.ways[1].fingers.length()));
  }

  private walk(): void {
    const me = this.h.me(), at = seatOf(this.match, this.who);
    if (at < 0 || this.at === 'board') return;
    const to = this.mine || !this.match.sides[1 - at] ? 'line' : 'aside';
    if (to === this.at || this.view.busy) return;
    const first = this.at === null && Math.hypot(me.x - BEFORE.x, me.z - BEFORE.z) > 0.6;
    this.at = to; me.stepTo({ ...(to === 'line' ? LINE : ASIDE), yaw: 0 }, !first);
  }

  private play(dt: number): void {
    const me = this.h.me();
    if (seatOf(this.match, this.who) < 0) {
      if ((this.knock -= dt) <= 0) { this.knock = KNOCK; if (mayOrder(this.match, this.who, 'join') || !this.keeping()) this.ask('join'); }
    } else this.walk();
    if (this.at === 'board' && !me.underWay) {
      const was = this.pull;
      this.pull += dt;
      if (was < PULLS * 0.6 && this.pull >= PULLS * 0.6) this.h.sounds.noise('thud', { x: DARTS.x, y: DARTS.y, z: GAMES.z1 }, 0.2);
      if (this.pull >= PULLS) { this.at = null; this.ask('fetch'); }
    }
    const steady = this.h.held('interact') || this.pressed;
    if (!steady) this.early = false;
    if (!this.ready) this.held = -1;
    else {
      if (this.early && steady) this.held = 0;
      this.early = false;
      if (this.held >= 0) { if (steady) this.held += dt; else this.toss(); }
      const way = (Object.keys(WAYS) as (keyof typeof WAYS)[]).filter((a) => this.h.held(a)), k = (KEYS * dt) / (this.zoom / CALM.far) ** 1.4;
      for (const a of way) this.move(WAYS[a][0] * k, WAYS[a][1] * k);
    }
    this.follow(dt);
    const { ready } = this, now = this.match.sides[this.match.turn], d = this.ring = this.lands();
    this.view.aim = ready ? { x: d.x / FINE, y: d.y / FINE, steady: this.held >= 0 ? 1 : 0 } : null;
    this.view.target = ready && this.hint && now ? advise(now.left, 3 - this.match.darts.length).at : null;
  }

  update(dt: number, keeper: boolean): void {
    this.clock += dt;
    this.waits = Math.max(0, this.waits - dt);
    if (keeper) { const gone = this.marker.keep((who) => this.beside(who)), moved = this.marker.tick(dt); if (gone || moved) this.tell(); }
    if (this.there) this.play(dt);
    this.near += ((this.held >= 0 ? 1 : 0) - this.near) * damp(this.held >= 0 ? 7 : 4, dt);
    this.watching += ((this.at === 'aside' ? 1 : 0) - this.watching) * damp(4, dt);
    this.view.update(dt);
    const here = this.match.sides.flatMap((s) => (s && this.beside(s.who) && (s.who !== this.who || this.there) ? [this.h.players[s.who]] : []));
    for (const p of [...this.arms.keys()]) if (!here.includes(p)) { p.hands = null; this.arms.delete(p); }
    this.match.sides.forEach((s, i) => {
      const p = s && this.h.players[s.who];
      if (!p || !here.includes(p)) return;
      const me = p === this.h.me(), a = this.hands(p), up = i === this.match.turn, close = p.z > GAMES.z1 - 1.1 && up && mustFetch(this.match), left = 3 - this.match.darts.length;
      p.character.anchor(this.eye);
      const walking = me ? p.underWay : Math.hypot(p.x - LINE.x, p.z - LINE.z) > 0.35;
      a.update(dt, this.eye, p.yaw, p.character.brow, me && this.held >= 0, up && !mustFetch(this.match) && !walking, close ? this.view.world(this.match.darts[Math.min(this.match.darts.length - 1, Math.floor((me ? this.pull : 0) / PULLS * this.match.darts.length))] ?? { x: 0, y: 0 }, this.tip).setZ(GAMES.z1 - 0.2) : null);
      p.hands = a;
      const free = up && this.match.ends ? 0 : up ? left : 3, thrown = 3 - free;
      if (up && free > 0 && !a.throwing) { this.inHand(p); this.view.hold(i, thrown, this.tip, this.way); }
      for (let k = up ? 1 : 0; k < free; k++) { this.tip.copy(a.at[0]).addScaledVector(a.ways[0].fingers, 0.05); this.tip.y += 0.05; this.tip.x += (k - 1) * 0.012; this.way.set((k - 1) * 0.14, 0.45, 1).normalize(); this.tip.addScaledVector(this.way, 0.05); this.view.hold(i, thrown + k, this.tip, this.way); }
    });
  }
}
