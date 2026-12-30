import { Croupier, PLAYERS, sideOf, staked } from '../../src/play/wheel.ts';
import { PLAYS } from '../plays.js';

export const rules = {
  seats: PLAYERS, asks: PLAYS.roulette.asks,
  make: () => new Croupier(undefined, false),
  state: (c) => c.wheel,
  shown: (w) => w,
  playing(w, i) {
    const s = w.sides[i];
    if (w.rolling && s?.bets.length) return { hand: w.spin, staked: staked(s.bets), over: false, back: 0 };
    return !w.rolling && s && s.won !== null ? { hand: w.spin, staked: staked(s.before), over: true, back: staked(s.before) + s.won } : null;
  },
  join: (c, at) => (c.ask(at, 'join') ? sideOf(c.wheel, at) : -1),
  drop(c, i) { c.ask(c.wheel.sides[i].who, 'leave'); },
  move: (c, i, what, spot) => c.ask(c.wheel.sides[i].who, what, spot),
  giveUp: () => false,
  refuse(s) { s.ready = false; s.bets = []; s.before = []; },
};
