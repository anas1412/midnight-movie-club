import { anyStops, Bandit } from '../../src/play/reels.ts';
import { PLAYS } from '../plays.js';

export const rules = {
  seats: 1, asks: PLAYS.slots.asks,
  make: () => new Bandit(anyStops, false),
  state: (b) => b.state,
  shown: (m) => m,
  playing(m, i) { const s = m.sides[i]; return s && s.bet !== null ? { hand: m.pull, staked: s.bet, over: true, back: s.back } : null; },
  join: (b, at) => (b.ask(at, 'join') ? 0 : -1),
  drop(b) { b.ask(b.state.sides[0].who, 'leave'); },
  move: (b, _i, what, spot) => b.ask(b.state.sides[0].who, what, spot),
  giveUp: () => false,
  refuse(s) { s.ready = false; },
};
