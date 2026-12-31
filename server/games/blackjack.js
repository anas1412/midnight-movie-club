import { CHAIRS, Dealer } from '../../src/play/cards.ts';
import { PLAYS } from '../plays.js';
import { shuffled } from '../shuffled.js';

export const rules = {
  seats: CHAIRS, asks: PLAYS.blackjack.asks, refills: true,
  make: () => new Dealer(undefined, shuffled),
  state: (d) => d.table,
  shown: (t) => (t.hidden ? { ...t, house: [t.house[0], t.house[0]] } : t),
  playing(t, i) { const s = t.sides[i]; return s?.bet ? { hand: t.hand, staked: s.bet, over: s.won !== null, back: s.won === null ? 0 : s.bet + s.won } : null; },
  join(d, at, doors) { return at < CHAIRS && !d.table.sides[at] && d.seat(doors.map((o, i) => o !== null || i === at)) ? at : -1; },
  drop(d, i, doors) { d.seat(doors.map((o, k) => o !== null && k !== i)); },
  move: (d, i, what) => d.move(i, what),
  giveUp: (d, i) => d.table.turn === i && d.move(i, 'stand'),
  refuse(s) { s.ready = false; },
};
