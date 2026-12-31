export const PLAYS = {
  blackjack: { asks: ['deal', 'hit', 'stand', 'double', 'more', 'less'], spots: 0 },
  darts: { asks: ['throw', 'fetch', 'swap', 'more', 'less', 'ready'], spots: 5801 * 6601 - 1 },
  slots: { asks: ['spin'], spots: 4, many: 2 },
  roulette: { asks: ['put', 'take', 'ready', 'again'], spots: 156 },
  chess: { asks: ['ready', 'more', 'less', 'longer', 'shorter', 'move', 'resign', 'draw'], spots: 32767 },
};
const ALWAYS = ['look', 'join', 'grown', 'leave'];
const upTo = (n, most) => Number.isInteger(n) && n >= 0 && n <= most;

export const isPlay = ({ game, pays, what, at, spot, nth = 0 }) => typeof game === 'string' && Object.hasOwn(PLAYS, game) && pays !== 'chips'
  && (ALWAYS.includes(what) || PLAYS[game].asks.includes(what)) && upTo(at, 63) && upTo(spot, PLAYS[game].spots) && upTo(nth, (PLAYS[game].many ?? 1) - 1);
export const tableIn = ({ room, nth }, who) => (nth ? `${room || `alone:${who}`}:${nth + 1}` : room);
