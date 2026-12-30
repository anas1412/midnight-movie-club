import { dartAt, Marker, NOBODY, seatOf } from '../../src/play/legs.ts';
import { PLAYS } from '../plays.js';

export const rules = {
  versus: true, seats: 2, asks: PLAYS.darts.asks,
  make: () => new Marker(false),
  state: (k) => k.match,
  shown: (m) => m,
  playing: ({ bet, sides }, i) => (bet && sides[i] ? { hand: bet.leg, staked: bet.staked, over: bet.winner !== null, back: bet.winner === i ? bet.staked * 2 : bet.winner === NOBODY ? bet.staked : 0 } : null),
  join: (k, at) => (k.order(at, 'join') ? seatOf(k.match, at) : -1),
  drop(k, i) { k.order(k.match.sides[i].who, 'leave'); },
  move(k, i, what, spot) { const { x, y } = dartAt(spot); return k.order(k.match.sides[i].who, what, x, y); },
  giveUp: (k, i) => k.forfeit(i),
  callOff: (k) => k.callOff(),
  refuse(s) { s.ready = false; },
};
