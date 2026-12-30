import { Vector3, type Ray } from 'three';
import type { Player } from '../player/controller';
import type { Action } from '../core/bindings';
import { clamp, damp, lerp } from '../core/math';
import type { Seat } from '../player/seats';
import type { Engraving, Saying } from '../world/props/signs';
import { STOOLS } from '../world/games';
import { CLOTH, isRed, WHEEL } from '../world/props/wheel-table';
import type { Game, GameHouse } from './game';
import { Gestures } from './gestures';
import type { Pays } from './pays';
import { CoinTable, counting, switches, tellTrouble } from './cointable';
import { ASKS, CHIP, Croupier, emptyWheel, isWheel, mayAsk, MOST, nearestSpot, paysOn, sideOf, SPOTS, staked, stepSpot, type Asked, type Stake, type Wheel } from './wheel';
import { PURSE_Z, WheelView } from './wheelview';

export const STANDS = [-0.635, 0, 0.62].map((x) => ({ x: WHEEL.x + x, z: WHEEL.z - 1.42 }));
export const BESIDE_WHEEL = 2;
const FIRST = SPOTS.findIndex((s) => s.says === 'Red'), HOLD = 0.38, AGAIN = 0.1, KNOCK = 1.5, READS = 9;
const WAYS = { left: [1, 0], right: [-1, 0], forward: [0, 1], back: [0, -1] } as const;
const isWay = (a: Action): a is keyof typeof WAYS => a in WAYS;
const onCloth = (x: number, z: number): Vector3 => new Vector3(WHEEL.x + x, WHEEL.top, WHEEL.z + z);
export const colourOf = (n: number): string => (n === 0 ? 'Zero' : `${n}, ${isRed(n) ? 'red' : 'black'}`);

export function tellBet(w: Wheel, who: number, cursor: number, landed: boolean, reading: boolean, key: (a: Action) => string, kind: Pays = 'house', more = ''): Saying {
  const s = w.sides[sideOf(w, who)], foot = `${key('view')} turns this card over`;
  if (!s) return { head: 'Roulette', foot, lines: w.sides.includes(null) ? ['One moment'] : ['The table is full', 'Six are betting already.'] };
  const on = staked(s.bets), purse = `You have ${s.chips} ${kind === 'coins' ? 'coins to bet' : kind === 'chips' ? 'chips to bet' : 'in chips'}. ${more || foot}`;
  if (w.rolling) return landed ? { head: colourOf(w.number!), foot, lines: [s.bets.length ? 'Is it yours?' : 'The ball is down'] } : { head: 'Watch the ball', foot, lines: on ? ['You win on the numbers that glow'] : ['You have no bet this time'] };
  if (reading && w.number !== null && s.won !== null) return { head: s.won > 0 ? `You win ${s.won}` : s.won === 0 ? 'You get your bet back' : `You lose ${-s.won}`, foot: purse, lines: [`The ball fell on ${colourOf(w.number)}`], ...(s.won !== 0 && { tone: s.won > 0 ? 'win' as const : 'lose' as const }) };
  if (s.ready) return { head: 'You are in', foot: purse, lines: ['Waiting for the others'] };
  const spot = SPOTS[cursor], pays = paysOn(spot), here = staked(s.bets.filter(([b]) => b === cursor));
  return { head: spot.says, foot: purse, lines: [here ? `You bet ${here} to win ${here * pays}` : on >= MOST ? `${MOST} is the most for one spin` : `Bet ${CHIP} to win ${CHIP * pays}`, on ? `Press ${key('use')} when you are done.` : 'Win if it lands on a glowing number.'] };
}
export function wheelPlates(w: Wheel, who: number, cursor: number, key: (a: Action) => string): Engraving[] {
  const may = (what: Asked): boolean => mayAsk(w, who, what, cursor), bets = !!w.sides[sideOf(w, who)]?.bets.length, others = w.sides.filter((s) => s).length > 1, s = w.sides[sideOf(w, who)], again = !!s && !s.bets.length && s.before.length > 0;
  return [
    { keys: [key('forward'), key('left'), key('back'), key('right')], says: 'Move', lit: !w.rolling && !!s && !s.ready, best: false },
    { keys: [key('interact')], says: `Bet ${CHIP}`, lit: may('put'), best: !bets && !again && may('put') },
    { keys: [key('drop')], says: 'Take back', lit: may('take'), best: false },
    { keys: [key('use')], says: again ? 'Same again' : others ? 'Ready' : 'Spin', lit: may(again ? 'again' : 'ready'), best: (bets || again) && may(again ? 'again' : 'ready') },
    { keys: [key('jump')], says: 'Leave', lit: true, best: false },
  ];
}

export class Roulette implements Game {
  readonly view: WheelView;
  readonly mouse = true;
  private croupier = new Croupier();
  private base: Wheel = emptyWheel();
  private wheel: Wheel = emptyWheel();
  private coins: CoinTable<Wheel>;
  private paid: Pays = 'chips';
  private stools: Seat[];
  private gestures = new Gestures((p) => [1, -1].map((s) => (this.onStool(p) ? onCloth(p.x - WHEEL.x + s * 0.2, -0.53) : new Vector3(p.x + s * 0.2, 1, p.z + 0.32))) as [Vector3, Vector3], (p) => this.onStool(p));
  private standing = false;
  private there = false;
  private knock = 0;
  private read = 0;
  private holding = 0;
  private lean = 0;
  private close = 0;
  private held = false;

  constructor(private h: GameHouse, private keeping: () => boolean) {
    this.stools = h.seats.filter((s) => STOOLS.some(({ x, z }) => Math.hypot(s.x - x, s.z - z) < 0.1));
    this.view = new WheelView(h.mats, h.room.rotor, h.room.spins);
    this.view.cursor = FIRST;
    this.coins = new CoinTable({ game: 'roulette', bank: h.bank, is: isWheel, runs: (w, i) => w.rolling && !!w.sides[i]?.bets.length, show: () => this.refresh(), turn: (what) => { if (what !== 'stir' || (h.session.online && h.players.some((p) => p !== h.me() && p.present))) this.ask(what); } });
    const at = { x: WHEEL.x, y: WHEEL.top, z: WHEEL.z }, bowl = { ...at, x: WHEEL.x + WHEEL.bowl.x };
    this.view.edge = (who) => (h.players[who]?.x ?? WHEEL.x) - WHEEL.x;
    this.view.onChips = () => h.sounds.noise('chips', at, 0.35);
    this.view.onBall = (what) => { if (what === 'roll') h.sounds.noise('bell', at, 0.25); };
    this.view.onRun = (pace, p) => h.sounds.run('rim', { ...at, x: WHEEL.x + p.x, z: WHEEL.z + p.z }, 0.1 + pace * 0.05, 0.62 + pace * 0.045, pace > 0);
    this.view.onHit = (what, hard) => h.sounds.noise(what === 'wood' ? 'piece' : what, bowl, (what === 'diamond' ? 0.3 : what === 'fret' ? 0.4 : 0.22) * Math.min(1, 0.2 + hard * 0.8));
    this.view.onSettled = () => this.say();
    this.view.onGather = () => { for (const s of this.wheel.sides) if (s?.won != null && s.won + staked(s.before) > 0) this.reach(s.who, 'rake', SPOTS[(s.before.find(([b]) => SPOTS[b].covers.includes(this.wheel.last[0])) ?? s.before[0])[0]]); };
  }

  private onStool(p: Player): boolean { return !!p.seat && this.stools.includes(p.seat); }
  private reach(who: number, what: 'place' | 'rake', to: { x: number; z: number }): void { const p = this.h.players[who]; if (p) this.gestures.of(p).do(what, onCloth(this.view.edge(who) - 0.11, PURSE_Z), onCloth(to.x, to.z)); }
  private get who(): number { return this.h.players.indexOf(this.h.me()); }
  get playing(): boolean { const { seat } = this.h.me(); return this.standing || (!!seat && this.stools.includes(seat)); }
  get still(): boolean { return this.standing; }
  get full(): boolean { return this.stools.every((s) => !!s.occupant || this.h.players.some((p) => p.seat === s && (p === this.h.me() || p.present))); }

  freeStand(): { x: number; z: number } | null {
    const me = this.h.me();
    return STANDS.filter((s) => !this.h.players.some((p) => p !== me && p.present && !p.seat && p.floor < 1 && Math.hypot(p.x - s.x, p.z - s.z) < 0.45)).sort((a, b) => Math.hypot(a.x - me.x, a.z - me.z) - Math.hypot(b.x - me.x, b.z - me.z))[0] ?? null;
  }
  stand(): void { const to = this.freeStand(); if (to) { this.standing = true; this.h.me().stepTo({ ...to, yaw: 0 }); } }

  private ask(what: Asked, spot = 0): void {
    if (this.coins.on && (what === 'put' || what === 'take' || what === 'ready' || what === 'again')) { void this.coins.ask(what, this.who, spot); return; }
    if (this.keeping()) { if (this.croupier.ask(this.who, what, spot)) this.tell(); } else this.h.session.askBet(ASKS.indexOf(what), spot);
  }
  asked(by: number, what: number, spot = 0): void { if (this.keeping() && this.near(by) && this.croupier.ask(by, ASKS[what], spot)) this.tell(); }
  private near(i: number): boolean { const p = this.h.players[i]; return !!p && (p === this.h.me() || p.present) && p.floor < 1 && Math.hypot(p.x - WHEEL.x, p.z - WHEEL.z) < BESIDE_WHEEL; }

  act(action: Action): boolean {
    if (action === 'jump') {
      const { seat } = this.h.me();
      this.standing = false; this.leave();
      if (seat) this.h.me().interact();
      return true;
    }
    if (action === 'view') { this.view.fold(); return true; }
    if (action === 'subtitles') { if (this.mayTurn) this.ask('coins'); return true; }
    if (this.coins.on && action === 'interact' && this.coins.trouble(this.who) === 'age') { void this.coins.ask('grown', this.who); return true; }
    if (isWay(action)) { this.move(action); this.holding = HOLD; return true; }
    const s = this.wheel.sides[sideOf(this.wheel, this.who)];
    const want: Asked | null = action === 'interact' ? 'put' : action === 'drop' ? 'take' : action === 'use' ? (s && !s.bets.length && s.before.length ? 'again' : 'ready') : null;
    if (!want) return false;
    this.want(want);
    return true;
  }
  private get mayTurn(): boolean { const s = this.wheel.sides[sideOf(this.wheel, this.who)]; return this.coins.on && !this.coins.waits && mayAsk(this.base, this.who, 'coins', 0) && (this.coins.mine < 0 || (!this.wheel.rolling && !s?.bets.length)); }
  private want(what: Asked): void { if ((!this.coins.on || this.coins.mine >= 0) && mayAsk(this.wheel, this.who, what, this.view.cursor)) { this.read = 0; this.ask(what, this.view.cursor); } }
  private move(way: keyof typeof WAYS): void { this.aim(stepSpot(this.view.cursor, WAYS[way][0], WAYS[way][1])); }
  private aim(spot: number): void {
    if (spot < 0 || (spot === this.view.cursor && !this.read)) return;
    this.view.cursor = spot; this.read = 0; this.say();
  }

  point(ray: Ray, pressed: boolean, other: boolean): boolean {
    const k = (WHEEL.top - ray.origin.y) / ray.direction.y, x = ray.origin.x + ray.direction.x * k - WHEEL.x, z = ray.origin.z + ray.direction.z * k - WHEEL.z;
    if (k <= 0) return false;
    const plate = this.view.plateAt(x, z);
    if (plate > 0) { if (pressed) this.act((['interact', 'drop', 'use', 'jump'] as const)[plate - 1]); return true; }
    const spot = nearestSpot(x, z);
    if (spot < 0 || this.wheel.rolling) return false;
    this.aim(spot);
    if (pressed) this.want(other ? 'take' : 'put');
    return true;
  }

  shot(from: Vector3, at: Vector3): void {
    const k = this.lean, x = lerp(WHEEL.x + CLOTH.zero - CLOTH.column * 6, this.h.me().x, 0.25), wheel = WHEEL.x + WHEEL.bowl.x;
    from.set(lerp(x, wheel - 0.12, k), WHEEL.top + lerp(0.94, lerp(0.78, 0.58, this.close), k), WHEEL.z + lerp(-0.8, lerp(-0.62, -0.44, this.close), k));
    at.set(lerp(x, wheel - 0.02, k), WHEEL.top, WHEEL.z + lerp(0.01, -0.02, k));
  }

  sit(): void { this.there = true; this.knock = 0; this.view.who = this.who; this.say(); }
  leave(): void {
    this.coins.leave();
    if (this.there) this.ask('leave');
    this.there = this.standing = false; this.read = 0; this.view.who = -1; this.view.say(null, []);
  }
  takeOver(): void { this.croupier.adopt(this.base); }
  arrived(i: number): void { if (this.base.spin || this.base.sides.some((s) => s)) this.h.session.showWheel(this.base, i); }

  private tell(): void { this.hear(structuredClone(this.croupier.wheel)); this.h.session.showWheel(this.base); }
  hear(w: Wheel): void {
    this.base = w;
    this.coins.hint(w.pays, w.look);
    this.refresh();
  }
  private refresh(): void {
    if (this.paid !== this.coins.pays) { this.paid = this.coins.pays; this.read = 0; this.view.mint(this.paid === 'coins'); this.wheel = emptyWheel(); }
    const w = this.coins.on ? this.coins.state ?? emptyWheel() : this.base;
    this.held = this.wheel.rolling && !w.rolling && w.spin === this.wheel.spin && this.view.falling;
    if (this.held) return;
    for (const s of w.sides) {
      const o = s && !w.rolling && !this.wheel.rolling ? this.wheel.sides[sideOf(this.wheel, s.who)] : null;
      if (!s || !o) continue;
      const on = (bets: readonly Stake[], b: number): number => staked(bets.filter(([q]) => q === b));
      for (const [b] of s.bets) if (on(s.bets, b) > on(o.bets, b)) this.reach(s.who, 'place', SPOTS[b]);
      for (const [b] of o.bets) if (on(s.bets, b) < on(o.bets, b)) this.reach(s.who, 'rake', SPOTS[b]);
    }
    if (this.wheel.rolling && !w.rolling) this.read = READS;
    this.wheel = w;
    this.view.show(w);
    this.say();
  }
  private get alone(): boolean { return this.base.sides.filter((s) => s).length < 2; }
  private say(): void {
    if (!this.there) return;
    const { key } = this.h, { who, wheel: w } = this, { on, pays } = this.coins, s = w.sides[sideOf(w, who)], trouble = this.coins.trouble(who), broke = trouble === 'short' || trouble === 'enough' || trouble === 'out', away = { keys: [key('jump')], says: 'Leave', lit: true };
    if (trouble && (!broke || (!w.rolling && this.read <= 0 && s && !s.bets.length))) return this.view.say(tellTrouble(trouble, this.alone, key), [null, trouble === 'age' ? { keys: [key('interact')], says: 'Yes, I am', lit: true } : null, null, null, away]);
    if (on && this.coins.mine < 0) return this.view.say(counting(pays), [null, null, null, null, away]);
    this.view.say(tellBet(w, who, this.view.cursor, this.view.landed, this.read > 0, key, pays, !on || this.mayTurn ? switches(pays, key) : ''), wheelPlates(this.wheel, this.who, this.view.cursor, key));
  }

  update(dt: number, keeper: boolean): void {
    if (keeper) {
      const gone = this.croupier.keep((who) => this.near(who)), moved = this.croupier.tick(dt);
      if (gone || moved) this.tell();
    }
    if (this.there) {
      this.view.who = this.who;
      if (sideOf(this.base, this.who) < 0 && !this.h.me().underWay && (this.knock -= dt) <= 0) { this.knock = KNOCK; this.ask('join'); }
      const way = (Object.keys(WAYS) as (keyof typeof WAYS)[]).find((a) => this.h.held(a));
      if (!way) this.holding = 0; else if (this.holding > 0 && (this.holding -= dt) <= 0) { this.move(way); this.holding = AGAIN; }
      if (this.read > 0 && (this.read -= dt) <= 0) this.say();
    }
    const { x, z, floor } = this.h.me();
    this.coins.update(dt, this.base.sides.some((s) => s) && floor < 1 && Math.hypot(x - WHEEL.x, z - WHEEL.z) < 7, this.there && sideOf(this.base, this.who) >= 0 ? this.who : -1, this.held);
    this.gestures.update(dt, this.wheel.sides.flatMap((s) => (s && this.near(s.who) ? [this.h.players[s.who]] : [])));
    this.lean += ((this.wheel.rolling ? 1 : 0) - this.lean) * damp(3, dt);
    this.lean = clamp(this.lean, 0, 1);
    this.close += ((this.view.closing ? 1 : 0) - this.close) * damp(1.6, dt);
    this.view.update(dt);
    if (this.held && !this.view.falling) this.refresh();
  }
}
