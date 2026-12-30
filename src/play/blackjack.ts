import { Vector3 } from 'three';
import type { Action } from '../core/bindings';
import type { Feat } from '../characters/hands';
import type { Seat } from '../player/seats';
import { ANGLES, chairAt, inRoom, JACK, onTable } from '../world/props/jack-table';
import type { Engraving, Saying } from '../world/props/signs';
import { Dealer, emptyTable, isTwentyOne, mayAt, MOVES, rankOf, total, type Move, type Table } from './cards';
import type { Game, GameHouse } from './game';
import { Gestures } from './gestures';
import type { Player } from '../player/controller';
import { advise, type Advice } from './odds';
import { CardTable } from './table';

const onFelt = (i: number, r: number, along = 0): Vector3 => { const { x, z } = inRoom(onTable(ANGLES[Math.max(0, i)], r, along)); return new Vector3(x, JACK.top, z); };
const inHundred = (n: number): number => Math.round(n * 100);
const cardName = (card: number): string => (rankOf(card) === 0 ? 'an ace' : String(Math.min(10, rankOf(card) + 1)));

export function adviceFor(t: Table, by: number): Advice | null {
  const s = t.sides[by];
  if (!s || t.turn !== by || !t.house.length) return null;
  return advise(s.cards, t.house[0], t.sides.flatMap((o, i) => (o && i !== by ? o.cards : [])), mayAt(t, by).includes('double'));
}

export function tellHand(t: Table, by: number, advice: Advice | null, key: (a: Action) => string, whose: (i: number) => string): Saying | null {
  const s = t.sides[by];
  if (!s) return null;
  const mine = total(s.cards), house = total(t.house).points, foot = `${key('forward')} turns this card over`;
  if (t.turn === by && advice) {
    const { best, breaks, wins, loses, doubled } = advice, head = `${mine.points}${mine.soft ? ' with an ace' : ''} against ${cardName(t.house[0])}`;
    const breaking = breaks < 0.005 ? 'No card can break you.' : `A card breaks you ${inHundred(breaks)} times in 100.`;
    if (best === 'double') return { head, foot, lines: ['Double', 'Twice the bet for one more card.', `You win ${inHundred(doubled)} times in 100.`] };
    if (best === 'hit') return { head, foot, lines: ['Take a card', breaking, `Staying loses ${inHundred(loses)} in 100.`] };
    return { head, foot, lines: ['Stay', breaking, `Staying wins ${inHundred(wins)} in 100.`] };
  }
  if (t.turn >= 0) {
    if (!s.cards.length) return { head: 'Next hand', foot, lines: ['You are in the next one', 'Watch this hand to its end.'] };
    const lines = mine.points > 21 ? ['Over 21', 'This one goes to the house.'] : isTwentyOne(s.cards) ? ['Blackjack', 'It pays 3 to 2.'] : [`You have ${mine.points}`, 'The house draws last.'];
    return { head: `${whose(t.turn)} is playing`, foot, lines };
  }
  if (s.ready) return { head: 'You are in', foot, lines: [`${s.stake} on the ring`, 'Waiting for the others.', 'The sand will not wait long.'] };
  if (s.won !== null) {
    const over = house > 21, why = mine.points > 21 ? `${mine.points} is over 21.` : isTwentyOne(s.cards) ? (s.won > 0 ? 'An ace and a ten pay 3 to 2.' : 'Two blackjacks. Nobody wins.')
      : isTwentyOne(t.house) ? 'The house has blackjack.' : over ? `The house went over with ${house}.` : `Your ${mine.points}, the house\u2019s ${house}.`;
    return { head: s.won > 0 ? `You win ${s.won}` : s.won === 0 ? 'A draw' : 'The house wins', foot, lines: [`You have ${s.chips} in chips`, why] };
  }
  return { head: 'Blackjack', foot, lines: ['Get closer to 21 than the house', 'Go over and you lose at once.', `The chips are the house\u2019s. You have ${s.chips}.`] };
}

export function platesFor(t: Table, by: number, busy: boolean, key: (a: Action) => string): (Engraving | null)[] {
  const s = t.sides[by], may = busy ? [] : mayAt(t, by);
  if (!s) return [null, null, null];
  if (t.turn >= 0 || busy) return [{ keys: [key('interact')], says: 'Card', lit: may.includes('hit') }, { keys: [key('use')], says: 'Stay', lit: may.includes('stand') }, { keys: [key('drop')], says: 'Double', lit: may.includes('double') }];
  return [{ keys: [key('interact')], says: 'Deal', lit: may.includes('deal') }, { keys: [key('left'), key('right')], says: String(s.stake), lit: may.includes('more') || may.includes('less') }, { keys: [key('back')], says: 'Get up', lit: true }];
}

export class Blackjack implements Game {
  readonly view: CardTable;
  private dealer = new Dealer();
  private table: Table = emptyTable();
  private chairs: Seat[];
  private gestures = new Gestures((p) => { const i = this.chairOf(p); return [onFelt(i, 0.955, -0.285), onFelt(i, 0.955, 0.285)]; });
  private told: { t: Table; advice: Advice | null } | null = null;

  constructor(private h: GameHouse, private keeping: () => boolean) {
    this.chairs = ANGLES.map((_, i) => { const { x, z } = chairAt(i); return h.seats.reduce((a, b) => (Math.hypot(b.x - x, b.z - z) < Math.hypot(a.x - x, a.z - z) ? b : a)); });
    this.view = new CardTable(h.mats);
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
    if (action === 'forward') { this.view.fold(); return true; }
    const between = this.table.turn < 0, may = mayAt(this.table, by);
    const want: Move | null = action === 'interact' ? (between ? 'deal' : 'hit') : action === 'use' ? 'stand' : action === 'drop' ? 'double' : action === 'right' ? 'more' : action === 'left' ? 'less' : null;
    if (!want) return false;
    if (may.includes(want) && !this.view.settling) {
      if (this.keeping()) { if (this.dealer.move(by, want)) this.deal(); } else this.h.session.askPlay(MOVES.indexOf(want));
    }
    return true;
  }
  asked(by: number, move: number): void {
    const seat = this.h.players[by]?.seat, i = seat ? this.chairs.indexOf(seat) : -1;
    if (this.keeping() && i >= 0 && this.dealer.move(i, MOVES[move])) this.deal();
  }

  shot(from: Vector3, at: Vector3): void {
    const a = ANGLES[Math.max(0, this.side)], eye = inRoom(onTable(a, 1.3)), to = inRoom(onTable(a, 0.6));
    from.set(eye.x, JACK.top + 0.87, eye.z); at.set(to.x, JACK.top, to.z);
  }

  sit(): void { this.hear(this.table); }
  leave(): void { this.view.mine = -1; this.view.say(null, []); }
  takeOver(): void { this.dealer.adopt(this.table); }
  arrived(i: number): void { if (this.table.hand || this.table.sides.some((s) => s)) this.h.session.showTable(this.table, i); }

  private deal(): void { this.hear(structuredClone(this.dealer.table)); this.h.session.showTable(this.table); }
  hear(t: Table): void {
    const was = this.table;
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
    if (this.told?.t !== t) this.told = { t, advice: adviceFor(t, by) };
    const whose = (i: number): string => { const who = players.findIndex((p) => p.seat === this.chairs[i] && p.present); return who >= 0 ? nameOf(who) : 'Somebody'; };
    const shown = busy && t.turn < 0 && t.sides[by]?.won !== null ? null : tellHand(t, by, this.told.advice, key, whose);
    this.view.say(shown ?? { head: 'The house plays', lines: [`You have ${total(t.sides[by]?.cards ?? []).points}`, 'It takes cards up to 16', 'and stays on 17.'], foot: `${key('forward')} turns this card over` }, platesFor(t, by, busy, key));
  }

  update(dt: number, keeper: boolean): void {
    if (keeper) {
      const me = this.h.me(), on = this.chairs.map((c) => this.h.players.some((q) => q.seat === c && (q === me || q.present)));
      if (this.dealer.seat(on)) this.deal();
      if (this.dealer.tick(dt)) this.deal();
    }
    this.gestures.update(dt, this.seated);
    this.view.update(dt);
  }
}
