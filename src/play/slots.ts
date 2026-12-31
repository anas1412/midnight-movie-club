import { Vector3, type Ray } from 'three';
import { PullingHands } from '../characters/hands';
import type { Action } from '../core/bindings';
import type { Player } from '../player/controller';
import { MACHINE } from '../world/props/bandit';
import type { Engraving, Saying } from '../world/props/signs';
import type { Seat } from '../player/seats';
import type { BanditPlace } from '../world/games';
import { BanditView, CHEERS, type Tone } from './banditview';
import { CoinTable, tellTrouble } from './cointable';
import { lastSeen, type Game, type GameHouse } from './game';
import { amount, toBet } from './pays';
import { Bandit, emptySlots, isSlots, mayPull, PULLS, shownAt, STAKES, type Pulls, type Slots } from './reels';

export const BESIDE_BANDIT = 0.9;
const WIDE = Math.tan((52 * Math.PI) / 360), SEEN = 0.355;
const KNOCK = 1.5, TELLS = 3.5;
const { sin, cos } = Math;
const before = (m: BanditPlace, out: Vector3, x: number, y: number, z: number): Vector3 => out.set(m.x + x * cos(m.yaw) + z * sin(m.yaw), y, m.z - x * sin(m.yaw) + z * cos(m.yaw));

export function tellPull(m: Slots, prize: number | null, held: number | null = null): Saying & { tone?: Tone } {
  const [s] = m.sides;
  if (!s) return { head: 'One moment', lines: [] };
  const lines = [toBet(s.chips, held)];
  if (prize !== null && s.bet !== null) return s.back ? { head: `You win ${s.back.toLocaleString('en')}!`, lines, tone: 'win' } : { head: 'No win', lines: shownAt(m.stops).includes('cherry') ? ['A cherry must be on the left to win'] : lines, tone: 'lose' };
  return { head: 'Pull the lever', lines };
}
export function pullPlates(m: Slots, who: number, at: number, busy: boolean, again: boolean, key: (a: Action) => string): (Engraving | null)[] {
  return [
    { keys: [key('interact')], says: again ? 'Pull again' : 'Pull', lit: !busy && mayPull(m, who, 'spin', at), best: true },
    { keys: [key('left'), key('right')], says: `Bet ${STAKES[at]}`, lit: !busy, best: false },
    { keys: [key('jump')], says: 'Get up', lit: true, best: false },
  ];
}

export class SlotMachine implements Game {
  readonly view: BanditView;
  readonly mouse = true;
  private bandit = new Bandit();
  private base: Slots = emptySlots();
  private machine: Slots = emptySlots();
  private coins: CoinTable<Slots>;
  private there = false;
  private knock = 0;
  private bet = 0;
  private late = 0;
  private prize: number | null = null;
  private told = 0;
  private seat: Seat;
  private hands = new Map<Player, PullingHands>();
  private knob = new Vector3();

  constructor(private h: GameHouse, private keeping: () => boolean, private place: BanditPlace, private nth: number) {
    const to = place.seat;
    this.seat = h.seats.reduce((a, b) => (Math.hypot(b.x - to.x, b.z - to.z) < Math.hypot(a.x - to.x, a.z - to.z) ? b : a));
    this.view = new BanditView(h.mats, place, this.base.stops);
    this.coins = new CoinTable({ game: 'slots', nth, atOnce: true, bank: h.bank, is: isSlots, show: () => this.refresh(), again: () => { if (h.session.online && h.players.some((p) => p !== h.me() && p.present)) this.ask('stir'); } });
    const at = before(place, new Vector3(), 0, MACHINE.base + 0.3, 0.3), cup = before(place, new Vector3(), 0, MACHINE.base, MACHINE.cup.z);
    this.view.onPull = () => h.sounds.noise('pull', at, 0.6);
    this.view.onFeed = () => h.sounds.noise('coin', at, 0.22);
    this.view.onWhirl = (reels, since) => h.sounds.run('whirr', at, 0.1 + 0.08 * reels, since, reels > 0, `whirr${nth}`);
    this.view.onJackpot = (on, since) => h.sounds.run('jackpot', cup, 0.5, since, on, `jackpot${nth}`);
    this.view.onStop = () => h.sounds.noise('stop', at, 0.55);
    this.view.onCoins = () => h.sounds.noise('pay', cup, 0.4);
    this.view.onDone = (prize, back) => { this.prize = back ? prize : -1; this.told = back ? Math.max(TELLS, CHEERS[prize]) : TELLS; this.say(); };
  }

  private get who(): number { return this.h.players.indexOf(this.h.me()); }
  get playing(): boolean { return this.h.me().seat === this.seat; }
  at(seat: Seat): boolean { return seat === this.seat; }
  private near(i: number): boolean { const p = this.h.players[i], at = p && lastSeen(p); return !!p && (p === this.h.me() || p.present) && at.floor < 1 && Math.hypot(at.x - this.place.seat.x, at.z - this.place.seat.z) < BESIDE_BANDIT; }
  private get settled(): boolean { return this.there && !this.h.me().underWay; }
  private get mine(): boolean { return this.base.sides[0]?.who === this.who; }

  sit(): void { this.there = true; this.knock = 0; this.prize = null; this.view.lists(STAKES[this.bet]); this.say(); }
  leave(): void {
    this.coins.leave();
    if (this.there) { this.ask('leave'); this.view.letGo(); }
    this.there = this.view.beckons = false; this.view.say(null, []);
  }
  takeOver(): void { this.bandit.load(structuredClone(this.base)); }
  arrived(i: number): void { if (this.base.pull || this.base.sides[0]) this.h.session.showSlots(this.nth, this.base, i); }

  private ask(what: Pulls, spot = 0): void {
    if (what === 'spin') { void this.coins.ask(what, this.who, spot); return; }
    if (this.keeping()) { if (this.bandit.ask(this.who, what, spot)) this.tell(); } else this.h.session.askPull(this.nth, PULLS.indexOf(what), spot);
  }
  asked(by: number, what: number, spot = 0): void { if (!this.keeping() || !this.near(by) || PULLS[what] === 'spin') return; const left = this.bandit.keep((who) => this.near(who)); if (this.bandit.ask(by, PULLS[what], spot) || left) this.tell(); }

  act(action: Action): boolean {
    if (action === 'jump') { this.leave(); this.h.me().interact(); return true; }
    if (action === 'left' || action === 'right') { if (!this.view.busy) { this.bet = (this.bet + (action === 'left' ? STAKES.length - 1 : 1)) % STAKES.length; this.prize = null; this.view.lists(STAKES[this.bet]); this.say(); } return true; }
    if (action !== 'interact') return false;
    if (this.coins.trouble(this.who) === 'age') void this.coins.ask('grown', this.who); else this.pull();
    return true;
  }
  private pull(): void {
    if (this.view.busy || this.coins.waits || !this.settled || this.coins.mine < 0) return;
    if (!mayPull(this.machine, this.who, 'spin', this.bet)) { this.prize = null; this.say(); return; }
    this.prize = null; this.late = 0; this.view.start(STAKES[this.bet]); this.coins.tells(); this.coins.lays(STAKES[this.bet]); this.say();
    this.ask('spin', this.bet);
  }
  point(ray: Ray, pressed: boolean): boolean {
    const on = this.view.pick(ray.origin, ray.direction);
    if (on === null) return false;
    if (pressed) this.act(on === 'lever' ? 'interact' : (['interact', 'right', 'jump'] as const)[on]);
    return true;
  }
  private get back(): number { return Math.min(0.95, MACHINE.seat.z - MACHINE.d - this.h.me().character.brow - 0.03); }
  get zoom(): number { return Math.min(1, (this.back * WIDE) / SEEN); }
  shot(from: Vector3, at: Vector3): void { before(this.place, from, 0, MACHINE.base + 0.42, MACHINE.d + this.back); before(this.place, at, 0, MACHINE.base + 0.305, MACHINE.d); }

  private tell(): void { this.hear(structuredClone(this.bandit.state)); this.h.session.showSlots(this.nth, this.base); }
  hear(m: Slots): void {
    this.base = m;
    this.coins.hint(m.look);
    this.refresh();
  }
  private afford(): void { const [s] = this.machine.sides; if (s?.who === this.who && !this.view.busy) while (this.bet > 0 && s.chips < STAKES[this.bet]) { this.bet--; this.view.lists(STAKES[this.bet]); } }
  private refresh(): void {
    this.machine = this.coins.state ?? { ...emptySlots(), stops: this.machine.stops };
    if (this.coins.state) this.view.show(this.machine);
    this.say();
  }
  private say(): void {
    if (!this.there) return;
    if (this.prize === null) this.afford();
    const { key } = this.h, { who } = this, trouble = this.coins.trouble(who), { busy } = this.view, plates = (m: Slots): (Engraving | null)[] => pullPlates(m, who, this.bet, busy, this.prize !== null, key);
    this.view.beckons = !busy && !trouble && this.coins.mine >= 0;
    if (busy) return this.view.say({ head: 'Good luck!', lines: [`${amount(STAKES[this.bet])} in`] }, plates(this.machine));
    if (trouble && this.prize === null) { const [, bet, away] = plates(this.machine); return this.view.say(tellTrouble(trouble, key), [trouble === 'age' ? { keys: [key('interact')], says: 'Yes, I am 18', lit: true, best: true } : null, trouble === 'enough' ? bet : null, away]); }
    if (this.coins.mine < 0) return this.view.say(this.coins.waitsFor(who), plates(this.machine));
    const said = tellPull(this.machine, this.prize, this.coins.held);
    this.view.say(said, plates(this.machine), said.tone);
  }

  update(dt: number, keeper: boolean): void {
    if (keeper && this.bandit.keep((who) => this.near(who))) this.tell();
    const me = this.h.me();
    if (this.there && !this.mine && !me.underWay && (this.knock -= dt) <= 0) { this.knock = KNOCK; this.ask('join'); }
    if (this.prize !== null && (this.told -= dt) <= 0) { this.prize = null; this.say(); }
    if (this.view.stuck && !this.coins.waits && (this.late += dt) > 0.3) { this.view.letGo(); this.late = 0; this.say(); }
    this.coins.update(dt, this.base.sides[0] !== null && me.floor < 1 && Math.hypot(me.x - this.place.x, me.z - this.place.z) < 7, this.settled ? this.who : -1, this.view.busy);
    this.view.update(dt);
    const [s] = this.base.sides, puller = this.settled ? me : s && s.who !== this.who && this.near(s.who) ? this.h.players[s.who] : null;
    for (const p of [...this.hands.keys()]) if (p !== puller) { p.hands = null; this.hands.delete(p); }
    if (!puller) return;
    let hands = this.hands.get(puller);
    if (!hands) this.hands.set(puller, (hands = new PullingHands(this.place.yaw + Math.PI, [-0.34, 0.34].map((x) => before(this.place, new Vector3(), x, MACHINE.base, MACHINE.stand - 0.05)) as [Vector3, Vector3])));
    hands.update(dt, this.view.hand(this.knob), this.view.gripping);
    puller.hands = hands;
  }
}
