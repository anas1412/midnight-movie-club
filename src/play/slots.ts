import { Vector3, type Ray } from 'three';
import { PullingHands } from '../characters/hands';
import type { Action } from '../core/bindings';
import type { Player } from '../player/controller';
import { MACHINE } from '../world/props/bandit';
import type { Engraving, Saying } from '../world/props/signs';
import { BANDIT } from '../world/games';
import { BanditView } from './banditview';
import { CoinTable, counting, switches, tellTrouble } from './cointable';
import type { Game, GameHouse } from './game';
import { amount, type Pays } from './pays';
import { Bandit, emptySlots, isSlots, mayPull, PULLS, STAKES, type Pulls, type Slots } from './reels';

export const AT_BANDIT = { x: BANDIT.x - MACHINE.stand - 0.42, z: BANDIT.z + 0.03 };
export const BESIDE_BANDIT = 1.1;
const WIDE = Math.tan((52 * Math.PI) / 360), SEEN = 0.335;
const KNOCK = 1.5, LATE = 6;
const NAMES = ['Three moons', 'Three bars', 'Three bells', 'Three plums', 'Three oranges', 'Two cherries', 'A cherry'];

export function tellPull(m: Slots, stake: number, prize: number | null, pays: Pays, more = ''): Saying {
  const [s] = m.sides, kind = pays === 'coins' ? 'coins' : 'chips';
  if (!s) return { head: 'One moment', lines: ['The machine is being opened'] };
  const has = `You have ${s.chips.toLocaleString('en')} ${kind}${pays === 'coins' ? ' to bet' : ''}`;
  if (prize !== null && s.bet !== null) return s.back ? { head: `${NAMES[prize]}: ${s.back.toLocaleString('en')} ${kind}`, lines: [has] } : { head: 'Nothing this time', lines: [has] };
  if (s.chips < stake) return { head: 'Not enough for that', lines: [has, 'A smaller bet will do'] };
  return { head: `${stake} ${kind} a pull`, lines: [has, more || 'Every stop is as likely as the next'] };
}
export function pullPlates(m: Slots, who: number, at: number, busy: boolean, turn: string, key: (a: Action) => string): (Engraving | null)[] {
  return [
    { keys: [key('interact')], says: 'Pull the lever', lit: !busy && mayPull(m, who, 'pull', at) },
    { keys: [key('left'), key('right')], says: `Bet ${STAKES[at]}`, lit: !busy },
    turn ? { keys: [key('subtitles')], says: turn, lit: !busy } : null,
    { keys: [key('jump')], says: 'Leave', lit: true },
  ];
}

export class SlotMachine implements Game {
  readonly view: BanditView;
  readonly mouse = true;
  readonly facing = Math.PI / 2;
  private bandit = new Bandit();
  private base: Slots = emptySlots();
  private machine: Slots = emptySlots();
  private coins: CoinTable<Slots>;
  private paid: Pays = 'chips';
  private standing = false;
  private there = false;
  private knock = 0;
  private bet = 0;
  private late = 0;
  private prize: number | null = null;
  private hands = new Map<Player, PullingHands>();
  private knob = new Vector3();

  constructor(private h: GameHouse, private keeping: () => boolean) {
    this.view = new BanditView(h.mats, BANDIT, this.base.stops);
    this.coins = new CoinTable({ game: 'slots', bank: h.bank, is: isSlots, runs: () => false, show: () => this.refresh(), turn: (what) => { if (what !== 'stir' || (h.session.online && h.players.some((p) => p !== h.me() && p.present))) this.ask(what); } });
    const at = { x: BANDIT.x - 0.3, y: MACHINE.base + 0.3, z: BANDIT.z };
    this.view.onLatch = () => h.sounds.noise('latch', at, 0.5);
    this.view.onTurn = () => h.sounds.noise('reels', at, 0.35);
    this.view.onStop = () => h.sounds.noise('thud', at, 0.35);
    this.view.onCoins = () => h.sounds.noise('chips', at, 0.4);
    this.view.onDone = (prize, back) => { this.prize = prize; if (back && prize < 4) h.sounds.noise('bell', at, prize < 2 ? 0.6 : 0.35); this.say(); };
  }

  private get who(): number { return this.h.players.indexOf(this.h.me()); }
  get playing(): boolean { return this.standing; }
  get still(): boolean { return this.standing; }
  get free(): boolean { const [s] = this.base.sides; return (!s || !this.near(s.who)) && !this.h.players.some((p) => p !== this.h.me() && p.present && !p.seat && p.floor < 1 && Math.hypot(p.x - AT_BANDIT.x, p.z - AT_BANDIT.z) < 0.4); }
  private near(i: number): boolean { const p = this.h.players[i]; return !!p && (p === this.h.me() || p.present) && !p.seat && p.floor < 1 && Math.hypot(p.x - AT_BANDIT.x, p.z - AT_BANDIT.z) < BESIDE_BANDIT; }
  private get mine(): boolean { return this.base.sides[0]?.who === this.who; }

  stand(): void { this.standing = true; this.h.me().stepTo({ ...AT_BANDIT, yaw: this.facing }); }
  sit(): void { this.there = true; this.knock = 0; this.prize = null; this.view.lists(STAKES[this.bet]); this.say(); }
  leave(): void {
    this.coins.leave();
    if (this.there) this.ask('leave');
    if (this.standing) this.view.letGo();
    this.there = this.standing = false; this.view.say(null, []);
  }
  takeOver(): void { this.bandit.load(structuredClone(this.base)); }
  arrived(i: number): void { if (this.base.pull || this.base.sides[0]) this.h.session.showSlots(this.base, i); }

  private ask(what: Pulls, spot = 0): void {
    if (this.coins.on && what === 'pull') { void this.coins.ask(what, this.who, spot); return; }
    if (this.keeping()) { if (this.bandit.ask(this.who, what, spot)) this.tell(); } else this.h.session.askPull(PULLS.indexOf(what), spot);
  }
  asked(by: number, what: number, spot = 0): void { if (this.keeping() && this.near(by) && this.bandit.ask(by, PULLS[what], spot)) this.tell(); }

  act(action: Action): boolean {
    if (action === 'jump' || action === 'back') { this.leave(); return true; }
    if (action === 'subtitles') { if (this.mayTurn) { this.prize = null; this.ask('coins'); } return true; }
    if (action === 'left' || action === 'right') { if (!this.view.busy) { this.bet = (this.bet + (action === 'left' ? STAKES.length - 1 : 1)) % STAKES.length; this.prize = null; this.view.lists(STAKES[this.bet]); this.say(); } return true; }
    if (action !== 'interact') return false;
    if (this.coins.on && this.coins.trouble(this.who) === 'age') void this.coins.ask('grown', this.who); else this.pull();
    return true;
  }
  private get mayTurn(): boolean { return this.mine && this.coins.on && !this.view.busy && !this.coins.waits; }
  private pull(): void {
    if (this.view.busy || this.coins.waits || this.h.me().underWay || !this.mine || (this.coins.on && this.coins.mine < 0)) return;
    if (!mayPull(this.machine, this.who, 'pull', this.bet)) { this.prize = null; this.say(); return; }
    this.prize = null; this.late = 0; this.view.start(); this.say();
    this.ask('pull', this.bet);
  }
  point(ray: Ray, pressed: boolean): boolean {
    const on = this.view.pick(ray.origin, ray.direction);
    if (on === null) return false;
    if (pressed) this.act(on === 'lever' ? 'interact' : (['interact', 'right', 'subtitles', 'jump'] as const)[on]);
    return true;
  }
  private get back(): number { return Math.min(0.95, BANDIT.x - MACHINE.d - AT_BANDIT.x - this.h.me().character.brow - 0.03); }
  get zoom(): number { return Math.min(1, (this.back * WIDE) / SEEN); }
  shot(from: Vector3, at: Vector3): void {
    from.set(BANDIT.x - MACHINE.d - this.back, MACHINE.base + 0.4, BANDIT.z + 0.02);
    at.set(BANDIT.x - MACHINE.d, MACHINE.base + 0.29, BANDIT.z + 0.02);
  }

  private tell(): void { this.hear(structuredClone(this.bandit.state)); this.h.session.showSlots(this.base); }
  hear(m: Slots): void {
    this.base = m;
    this.coins.hint(m.pays, m.look);
    this.refresh();
  }
  private refresh(): void {
    if (this.paid !== this.coins.pays) { this.paid = this.coins.pays; this.view.forget(); this.prize = null; this.machine = emptySlots(); }
    this.machine = this.coins.on ? this.coins.state ?? { ...emptySlots(), stops: this.machine.stops } : this.base;
    if (!this.coins.on || this.coins.state) this.view.show(this.machine, this.paid === 'coins');
    this.say();
  }
  private say(): void {
    if (!this.there) return;
    const { key } = this.h, { who } = this, { on, pays } = this.coins, trouble = this.coins.trouble(who), { busy } = this.view, plates = (m: Slots): (Engraving | null)[] => pullPlates(m, who, this.bet, busy, this.mine && on ? `Play for ${pays === 'coins' ? 'chips' : 'coins'}` : '', key);
    if (busy) return this.view.say({ head: `${amount(STAKES[this.bet], pays)} in`, lines: ['The reels decide'] }, plates(this.machine));
    if (trouble && this.prize === null) { const [, bet, turn, away] = plates(this.machine); return this.view.say(tellTrouble(trouble, true, key), [trouble === 'age' ? { keys: [key('interact')], says: 'Yes, I am 18', lit: true } : null, trouble === 'enough' ? bet : null, turn, away]); }
    if (on && this.coins.mine < 0) return this.view.say(counting(pays), plates(this.machine));
    this.view.say(tellPull(this.machine, STAKES[this.bet], this.prize, pays, on ? '' : switches(pays, key)), plates(this.machine));
  }

  update(dt: number, keeper: boolean): void {
    if (keeper && this.bandit.keep((who) => this.near(who))) this.tell();
    const me = this.h.me();
    if (this.there && !this.mine && !me.underWay && (this.knock -= dt) <= 0) { this.knock = KNOCK; this.ask('join'); }
    if (this.view.stuck && !this.coins.waits && (this.late += dt) > (this.coins.on ? 0.3 : LATE)) { this.view.letGo(); this.late = 0; this.say(); }
    this.coins.update(dt, this.base.sides[0] !== null && me.floor < 1 && Math.hypot(me.x - BANDIT.x, me.z - BANDIT.z) < 7, this.there && this.mine ? this.who : -1, this.view.busy);
    this.view.update(dt);
    const [s] = this.base.sides, puller = s && this.near(s.who) && !(s.who === this.who && (!this.there || me.underWay)) ? this.h.players[s.who] : null;
    for (const p of [...this.hands.keys()]) if (p !== puller) { p.hands = null; this.hands.delete(p); }
    if (!puller) return;
    let hands = this.hands.get(puller);
    if (!hands) this.hands.set(puller, (hands = new PullingHands(BANDIT.yaw + Math.PI, [new Vector3(BANDIT.x - MACHINE.stand + 0.04, MACHINE.base, BANDIT.z - 0.27), new Vector3(BANDIT.x - MACHINE.stand + 0.04, MACHINE.base, BANDIT.z + 0.27)])));
    hands.update(dt, this.view.hand(this.knob), this.view.gripping);
    puller.hands = hands.busy ? hands : null;
  }
}
