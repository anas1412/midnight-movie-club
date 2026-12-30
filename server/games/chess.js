import { Arbiter, ASKS } from '../../src/play/chessmatch.ts';

export const rules = {
  versus: true,
  seats: 2,
  asks: ASKS.slice(0, 8),
  make: () => new Arbiter('chips', () => true),
  state: (h) => h.match,
  shown: (m) => m,
  playing(m, i) { const s = m.sides[i]; return s?.bet ? { hand: m.game, staked: s.bet, over: s.back !== null, back: s.back ?? 0 } : null; },
  join: (h, at) => (h.sit(at) ? at : -1),
  drop(h, i) { h.rise(i); },
  move: (h, i, what, spot) => what !== 'move' || h.match.on ? h.move(i, what, spot) : false,
  giveUp: (h, i) => h.move(i, 'resign'),
  refuse(s) { s.ready = false; },
};
