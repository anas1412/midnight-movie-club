import { Vector3, type Ray } from 'three';
import type { Action } from '../core/bindings';
import type { Feat } from '../characters/hands';
import type { Seat } from '../player/seats';
import { ANGLES, chairAt, inRoom, JACK, onTable } from '../world/props/jack-table';
import type { Engraving, Saying } from '../world/props/signs';
import { CoinTable, counting, switches, tellTrouble } from './cointable';
import { Dealer, emptyTable, isTable, isTwentyOne, lastsFor, mayAt, MOVES, total, type Move, type Table } from './cards';
import type { Game, GameHouse } from './game';
import { Gestures } from './gestures';
import { amount, type Pays } from './pays';
import type { Player } from '../player/controller';
import { advise, type Advice } from './odds';
import { CardTable } from './table';

const onFelt = (i: number, r: number, along = 0): Vector3 => { const { x, z } = inRoom(onTable(ANGLES[Math.max(0, i)], r, along)); return new Vector3(x, JACK.top, z); };

export function adviceFor(t: Table, by: number): Advice | null {
  const s = t.sides[by];
  if (!s || t.turn !== by || !t.house.length) return null;
  return advise(s.cards, t.house[0], t.sides.flatMap((o, i) => (o && i !== by ? o.cards : [])), mayAt(t, by).includes('double'));
}

export function tellHand(t: Table, by: number, advice: Advice | null, key: (a: Action) => string, whose: (i: number) => string, stack: { n: number; pays: Pays } | null = null, more = ''): Saying | null {
  const s = t.sides[by];
  if (!s) return null;
  const mine = total(s.cards).points, house = total(t.house).points, foot = more || `${key('forward')} hides this help`, held = stack ? amount(stack.n, stack.pays) : `${s.chips} in chips`;
  if (t.turn === by && advice) {
    if (advice.best === 'double') return { head: 'Double your bet', foot, lines: [`Press ${key('drop')}`, 'Good cards! You get one more.'] };
    if (advice.best === 'hit') return { head: 'Take a card', foot, lines: [`Press ${key('interact')}`, advice.breaks < 0.005 ? 'It cannot take you over 21.' : `${mine} is too low to win.`] };
    return { head: 'Stop here', foot, lines: [`Press ${key('use')}`, mine >= 19 ? `${mine} is a great hand.` : 'Another card is too risky.'] };
  }
  if (t.turn >= 0) {
    if (!s.cards.length) return { head: 'Wait for the next hand', foot, lines: ['You are in it'] };
    return { head: mine > 21 ? 'You went over 21' : isTwentyOne(s.cards) ? 'Blackjack!' : `You stopped at ${mine}`, foot, lines: [`${whose(t.turn)} is playing`], ...(mine > 21 && { tone: 'lose' as const }) };
  }
  if (s.ready) return { head: 'You are in', foot, lines: ['Waiting for the others'] };
  if (s.won !== null) {
    const why = mine > 21 ? 'You went over 21.' : isTwentyOne(s.cards) ? (s.won > 0 ? 'Blackjack! The best hand there is.' : 'You both have blackjack.')
      : isTwentyOne(t.house) ? 'The house has blackjack.' : house > 21 ? 'The house went over 21.' : s.won > 0 ? `Your ${mine} beats ${house}.` : s.won < 0 ? `The house\u2019s ${house} beats ${mine}.` : `You both have ${mine}.`;
    return { head: s.won > 0 ? `You win ${s.won}` : s.won === 0 ? 'A draw' : `You lose ${-s.won}`, foot, lines: [why, s.won === 0 ? 'You get your bet back.' : `You have ${held}`], ...(s.won !== 0 && { tone: s.won > 0 ? 'win' as const : 'lose' as const }) };
  }
  return { head: `Press ${key('interact')} to play`, foot, lines: ['Closest to 21 wins. Over 21 loses.', !stack ? `The house lends you ${s.chips} chips.` : stack.pays === 'chips' ? `You have ${amount(stack.n, 'chips')} left today.` : `You play for your own ${amount(stack.n, 'coins')}.`] };
}

export const PRESSES: readonly (readonly Action[])[] = [['interact', 'use', 'drop'], ['interact', 'right', 'back']];
export function platesFor(t: Table, by: number, busy: boolean, key: (a: Action) => string, best: Advice['best'] | null = null): (Engraving | null)[] {
  const s = t.sides[by], may = busy ? [] : mayAt(t, by), glows = (what: Advice['best']): { lit: boolean; best?: boolean } => ({ lit: may.includes(what), ...(best && { best: best === what }) });
  if (!s) return [null, null, null];
  if (t.turn >= 0 || busy) return [{ keys: [key('interact')], says: 'Take a card', ...glows('hit') }, { keys: [key('use')], says: 'Stop', ...glows('stand') }, may.includes('double') ? { keys: [key('drop')], says: 'Double bet', ...glows('double') } : null];
  const deals = may.includes('deal');
  return [{ keys: [key('interact')], says: s.won === null ? 'Play' : 'Play again', lit: deals, best: deals }, { keys: [key('left'), key('right')], says: `Bet ${s.stake}`, lit: may.includes('more') || may.includes('less'), best: false }, { keys: [key('back')], says: 'Get up', lit: true, best: false }];
}

export class Blackjack implements Game {
  readonly view: CardTable;
  readonly mouse = true;
  private dealer = new Dealer();
  private base: Table = emptyTable();
  private table: Table = emptyTable();
  private coins: CoinTable<Table>;
  private paid: Pays = 'chips';
  private chairs: Seat[];
  private gestures = new Gestures((p) => { const i = this.chairOf(p); return [onFelt(i, 0.955, -0.3), onFelt(i, 0.955, 0.3)]; });
  private told: { t: Table; advice: Advice | null } | null = null;

  constructor(private h: GameHouse, private keeping: () => boolean) {
    this.chairs = ANGLES.map((_, i) => { const { x, z } = chairAt(i); return h.seats.reduce((a, b) => (Math.hypot(b.x - x, b.z - z) < Math.hypot(a.x - x, a.z - z) ? b : a)); });
    this.view = new CardTable(h.mats);
    this.coins = new CoinTable({ game: 'blackjack', bank: h.bank, is: isTable, runs: (t, i) => !!t.sides[i]?.bet && t.sides[i].won === null, show: () => this.refresh(), turn: (what) => { if (what !== 'stir' || (h.session.online && h.players.some((p) => p !== h.me() && p.present))) this.play(what); } });
    const at = { x: JACK.x, y: 0, z: JACK.z };
    this.view.onCard = () => h.sounds.noise('card', at, 0.5);
    this.view.onChips = () => h.sounds.noise('chips', at, 0.4);
    this.view.onSettled = () => this.say();
    this.view.onGather = () => this.table.sides.forEach((s, i) => { if (s?.won) this.gesture(i, s.won > 0 ? 'rake' : null, 0.79, 0.17, JACK.ring, 0.03); });
  }

  private chairOf(p: Player): number { return p.seat ? this.chairs.indexOf(p.seat) : -1; }
  private gesture(i: number, what: Feat | null, r: number, along: number, to: number, aside = 0): void { const p = this.seated.find((q) => this.chairOf(q) === i); if (p && what) this.gestures.of(p).do(what, onFelt(i, r, along), onFelt(i, to, aside)); }
  private get seated(): Player[] { const me = this.h.me(); return this.h.players.filter((p) => (p === me || p.present) && this.chairOf(p) >= 0); }
  private get side(): number { return this.chairOf(this.h.me()); }
  get playing(): boolean { return this.side >= 0; }

  act(action: Action): boolean {
    const by = this.side;
    if (by < 0) return false;
    if (action === 'back') { this.leave(); this.h.me().interact(); return true; }
    if (action === 'forward') { this.view.fold(); this.say(); return true; }
    if (action === 'subtitles') { if (this.mayTurn(by)) this.play('coins'); return true; }
    if (this.coins.on && action === 'interact' && this.coins.trouble(by) === 'age') { void this.coins.ask('grown', by); return true; }
    const between = this.table.turn < 0, may = this.coins.on && this.coins.mine !== by ? [] : mayAt(this.table, by);
    const want: Move | null = action === 'interact' ? (between ? 'deal' : 'hit') : action === 'use' ? 'stand' : action === 'drop' ? 'double' : action === 'right' ? 'more' : action === 'left' ? 'less' : null;
    if (!want) return false;
    if (may.includes(want) && !this.view.settling) { if (!this.coins.on) this.play(want); else if (!this.coins.waits) void this.coins.ask(want, by); }
    return true;
  }
  private mayTurn(by: number): boolean { return this.coins.on && !this.view.settling && !this.coins.waits && lastsFor(this.base, by) && (this.coins.mine < 0 || lastsFor(this.table, by)); }
  private play(what: Move): void {
    if (this.keeping()) { if (this.dealer.move(this.side, what)) this.deal(); } else this.h.session.askPlay(MOVES.indexOf(what));
  }
  asked(by: number, move: number): void {
    const seat = this.h.players[by]?.seat, i = seat ? this.chairs.indexOf(seat) : -1;
    if (this.keeping() && i >= 0 && this.dealer.move(i, MOVES[move])) this.deal();
  }

  point(ray: Ray, pressed: boolean, other: boolean): boolean {
    const k = (JACK.top - ray.origin.y) / ray.direction.y, plate = k > 0 ? this.view.plateAt(ray.origin.x + ray.direction.x * k, ray.origin.z + ray.direction.z * k) : -1;
    if (plate < 0) return false;
    const between = this.table.turn < 0 && !this.view.settling, what = PRESSES[between ? 1 : 0][plate], stakes = between && plate === 1;
    if (pressed) this.act(stakes && (other || !mayAt(this.table, this.side).includes('more')) ? 'left' : what);
    return true;
  }

  shot(from: Vector3, at: Vector3): void {
    const a = ANGLES[Math.max(0, this.side)], eye = inRoom(onTable(a, 1.3)), to = inRoom(onTable(a, 0.6));
    from.set(eye.x, JACK.top + 0.87, eye.z); at.set(to.x, JACK.top, to.z);
  }

  sit(): void { this.refresh(); }
  leave(): void { this.coins.leave(); this.view.mine = -1; this.view.say(null, []); }
  takeOver(): void { this.dealer.adopt(this.base); }
  arrived(i: number): void { if (this.base.hand || this.base.sides.some((s) => s)) this.h.session.showTable(this.base, i); }

  private deal(): void { this.hear(structuredClone(this.dealer.table)); this.h.session.showTable(this.base); }
  hear(t: Table): void {
    this.base = t;
    this.coins.hint(t.pays, t.look);
    this.refresh();
  }
  private refresh(): void {
    if (this.paid !== this.coins.pays) { this.paid = this.coins.pays; this.view.mint(this.paid === 'coins'); this.table = emptyTable(); this.view.show({ ...emptyTable(), hand: -1 }); }
    const was = this.table, t = this.coins.on ? this.coins.state ?? emptyTable() : this.base;
    t.sides.forEach((s, i) => {
      const o = was.sides[i];
      if (!s || !o) return;
      const own = was.hand === t.hand && was.turn === i;
      if ((s.ready && !o.ready) || (t.hand > was.hand && s.bet > 0 && !o.ready) || (own && s.bet > o.bet)) this.gesture(i, 'place', 0.79, 0.17, JACK.ring);
      else if (own && s.cards.length > o.cards.length) this.gesture(i, 'tap', 0.79, 0.17, 0.77, 0.075);
      else if (own && t.turn !== i) this.gesture(i, 'wave', 0.72, 0, 0.72, 0.1);
    });
    this.table = t;
    this.view.mine = this.side;
    this.view.show(t);
    this.say();
  }
  private say(): void {
    const by = this.side, t = this.table, busy = this.view.settling, { key, players, nameOf } = this.h;
    if (by < 0) return;
    const trouble = this.coins.trouble(by), broke = trouble === 'short' || trouble === 'enough' || trouble === 'out', { pays } = this.coins, alone = lastsFor(this.base, by), own = t.sides[by], more = pays === 'house' || this.mayTurn(by) ? switches(pays, key) : '';
    if (trouble && (!broke || (t.turn < 0 && own && own.won === null && !own.ready))) return this.view.say(tellTrouble(trouble, alone, key), [trouble === 'age' ? { keys: [key('interact')], says: 'Yes, I am', lit: true } : null, null, { keys: [key('back')], says: 'Get up', lit: true }]);
    if (this.coins.on && this.coins.mine !== by) return this.view.say(counting(pays), [null, null, { keys: [key('back')], says: 'Get up', lit: true }]);
    if (this.told?.t !== t) this.told = { t, advice: adviceFor(t, by) };
    const whose = (i: number): string => { const who = players.findIndex((p) => p.seat === this.chairs[i] && p.present); return who >= 0 ? nameOf(who) : 'Somebody'; };
    const shown = busy && t.turn < 0 && t.sides[by]?.won !== null ? null : tellHand(t, by, this.told.advice, key, whose, this.coins.on ? { n: this.coins.held ?? 0, pays } : null, more);
    if (shown && broke && t.turn < 0 && own && own.won !== null) shown.lines = [shown.lines[0], tellTrouble(trouble, alone, key).lines[0]];
    this.view.say(shown ?? { head: 'The house plays', lines: total(own?.cards ?? []).points > 21 ? ['You went over 21'] : [`You have ${total(own?.cards ?? []).points}`, 'If it goes over 21, you win.'], foot: `${key('forward')} hides this help` }, platesFor(t, by, busy, key, this.view.shut ? null : this.told.advice?.best ?? null));
  }

  update(dt: number, keeper: boolean): void {
    if (keeper) {
      const me = this.h.me(), on = this.chairs.map((c) => this.h.players.some((q) => q.seat === c && (q === me || q.present)));
      if (this.dealer.seat(on)) this.deal();
      if (this.dealer.tick(dt)) this.deal();
    }
    const { x, z, floor } = this.h.me();
    this.coins.update(dt, this.base.sides.some((s) => s) && floor < 1 && Math.hypot(x - JACK.x, z - JACK.z) < 7, this.side, this.view.settling);
    this.gestures.update(dt, this.seated);
    this.view.update(dt);
  }
}
