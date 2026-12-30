import { Arbiter } from '../../src/play/chessmatch.ts';
import { PLAYS } from '../plays.js';

export const rules = {
  versus: true,
  seats: 2,
  asks: PLAYS.chess.asks,
  make: () => new Arbiter('house', false),
  state: (h) => h.match,
  shown: (m) => m,
  playing(m, i) { const s = m.sides[i]; return s?.bet ? { hand: m.game, staked: s.bet, over: s.back !== null, back: s.back ?? 0 } : null; },
  join: (h, at) => (h.sit(at) ? at : -1),
  drop(h, i) { h.rise(i); },
  move: (h, i, what, spot) => what !== 'move' || h.match.on ? h.move(i, what, spot) : false,
  giveUp: (h, i) => h.move(i, 'resign'),
  callOff: (h) => h.callOff(),
  refuse(s) { s.ready = false; },
};
