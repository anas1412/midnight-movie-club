import type { Action } from '../core/bindings';
import { amount, type Pays } from './pays';
import { switches } from './cointable';
import type { Engraving, Saying } from '../world/props/signs';
import { inCheck, kindOf, nameOf, now, unpack, type Kind, type Line } from './chess';
import { LEVELS } from './chesshouse';
import { both, colourAt, mayAsk, STAKES, turnOf, type How, type Match } from './chessmatch';

type Key = (a: Action) => string;
export interface Eye { me: number; picked: number; cursor: number; into: Kind | null; sure: boolean; partner: number; thinking: boolean; advice: number; left: readonly [number, number]; other: string; wait: boolean; warm: boolean; pays: Pays; held: number | null; gone: string }

export const CALLED: Record<Kind, string> = { p: 'Pawn', n: 'Knight', b: 'Bishop', r: 'Rook', q: 'Queen', k: 'King' };
const GOES: Record<Kind, string> = {
  p: 'Forward one, or two from its start. Takes slantwise.', n: 'Two one way and one the other. It may jump.', b: 'Slantwise, as far as it likes.', r: 'Straight, as far as it likes.', q: 'Straight or slantwise, as far as it likes.', k: 'One step, and never into danger.',
};
export const timeOf = (s: number): string => (s < 10 ? `0:0${Math.max(0, s).toFixed(1)}` : `${Math.floor(Math.ceil(s) / 60)}:${String(Math.ceil(s) % 60).padStart(2, '0')}`);
export const WHY: Record<How, string> = {
  mate: 'Checkmate.', stalemate: 'Stalemate: no move left, and no check.', material: 'Too few pieces left to win.', thrice: 'The same position for the third time.', fifty: 'Fifty moves without a pawn or a capture.', time: 'The flag fell.', unwinnable: 'The flag fell, with too little left to win.', resign: 'Resigned.', agreed: 'You agreed on it.', off: 'Too early to count. The bets go back.',
};
const moved = (l: Line): string => { const n = l.moves[l.moves.length - 1], { from, to } = unpack(n), p = l.positions[l.positions.length - 2]; return `${CALLED[kindOf(p.board[from])]} to ${nameOf(to)}`; };
const plural = (n: number, what: string): string => `${n} ${what}${n === 1 ? '' : 's'}`;

export function tellPiece(l: Line, s: number): Saying | null {
  const p = now(l), piece = p.board[s];
  if (!piece || (piece > 0) !== (p.turn === 0)) return null;
  const kind = kindOf(piece), ways = new Set(l.can.filter((n) => (n & 63) === s).map((n) => (n >> 6) & 63)).size, stuck = inCheck(p) ? 'It cannot help against the check.' : kind === 'k' ? 'Every step is taken or in danger.' : 'It is blocked, or it guards your king.';
  return { head: `${CALLED[kind]} on ${nameOf(s)}`, lines: [ways ? plural(ways, 'move') : 'No move', GOES[kind], ways ? '' : stuck] };
}

export function tellChess(m: Match, l: Line, e: Eye, key: Key): Saying {
  const over = `${key('view')} turns this card over`, foot = m.on || e.into || m.moves.length ? over : switches(e.pays, key), s = m.sides[e.me], stake = amount(m.stake, e.pays), them = m.sides[1 - e.me];
  if (e.gone && !m.on) return { head: `${e.other} got up`, lines: [e.gone, 'Whoever gets up in the middle resigns.', 'Alone you can warm up until a guest sits down.'], foot };
  if (!s) return { head: 'Chess', lines: ['One moment'], foot };
  const own = `You have ${amount(e.held ?? s.chips, e.pays)}.`;
  if (e.into) return { head: `A new ${CALLED[e.into].toLowerCase()}`, lines: [`${key('left')} ${key('right')} choose another`, 'Your pawn has crossed the board.', `${key('interact')} puts it down.`], foot };
  if (m.on) {
    if (e.warm) return { head: `${e.other} has left`, lines: ['Wait a minute for them', m.moves.length < 2 ? 'Then the bets go back.' : `If they stay away, both bets are yours.`], foot };
    const clock = `You ${timeOf(e.left[e.me])}, ${e.other} ${timeOf(e.left[1 - e.me])}.`, asked = m.offer === 1 - e.me ? `${e.other} offers a draw. ${key('use')} takes it.` : m.offer === e.me ? 'You have offered a draw.' : '';
    if (e.sure) return { head: 'Give up?', lines: [`${key('drop')} again resigns`, m.moves.length < 2 ? 'So early, the bets go back.' : `${e.other} would win both bets.`, clock], foot };
    if (turnOf(m) !== e.me) return { head: `${e.other} thinks`, lines: [m.moves.length ? `You: ${moved(l)}` : 'White begins', clock, asked], foot };
    const at = e.picked >= 0 ? e.picked : e.cursor, piece = at >= 0 ? tellPiece(l, at) : null;
    if (piece && !asked) return { ...piece, lines: [piece.lines[0], piece.lines[2] || piece.lines[1], clock], foot };
    return { head: inCheck(now(l)) ? 'You are in check' : 'Your move', lines: [m.moves.length ? `${e.other}: ${moved(l)}` : 'You have white', asked || (inCheck(now(l)) ? 'Move the king, block, or take.' : 'Choose a piece, then a square.'), clock], foot };
  }
  if (e.warm) {
    const partner = `${LEVELS[e.partner].name} partner. No bets until a guest sits down.`;
    if (l.finish) return { head: l.finish === 'mate' ? (colourAt(m, e.me) === now(l).turn ? 'Checkmate' : 'Checkmate, well played') : 'A draw', lines: [`${key('drop')} sets them up again`, WHY[l.finish], partner], foot };
    if (e.thinking) return { head: 'The house thinks', lines: [m.moves.length ? `You: ${moved(l)}` : 'Warming up', partner], foot };
    const at = e.picked >= 0 ? e.picked : e.cursor, piece = at >= 0 ? tellPiece(l, at) : null, tip = e.advice >= 0 ? unpack(e.advice) : null;
    if (piece) return { ...piece, lines: [piece.lines[0], piece.lines[1], piece.lines[2] || (tip ? `The blue squares: ${nameOf(tip.from)} to ${nameOf(tip.to)}.` : '')], foot };
    return { head: inCheck(now(l)) ? 'You are in check' : 'Warming up', lines: [m.moves.length ? `The house: ${moved(l)}` : 'Bets begin with a second guest', m.moves.length ? 'Choose a piece, then a square.' : `${own} The house moves black.`, tip ? `The blue squares: ${nameOf(tip.from)} to ${nameOf(tip.to)}.` : ''], foot };
  }
  if (!both(m)) return { head: `You and ${e.other}`, lines: ['One moment', `The cashier counts what ${e.other} has.`], foot };
  const terms = `${stake} each, ${m.minutes} minutes each`;
  if (s.ready) return { head: 'You are ready', lines: [`Waiting for ${e.other}`, terms, 'The winner takes both bets.'], foot };
  if (s.chips < m.stake && !m.ends) return { head: 'Too high for you', lines: [`The bet is ${stake}`, `You can put in ${amount(s.chips, e.pays)} now.`, m.stake > STAKES[0] ? `${key('left')} makes the bet smaller.` : ''], foot };
  if (them?.ready && s.chips >= m.stake) return { head: `${e.other} is ready`, lines: [`Play for ${stake}?`, `${m.minutes} minutes each on the clock.`, own], foot };
  if (m.ends && both(m)) {
    const { how, won } = m.ends, mine = won === e.me;
    return { head: how === 'off' ? 'Called off' : won < 0 ? 'A draw' : mine ? `You win ${amount(s.bet, e.pays)}` : `${e.other} wins`, lines: [how === 'time' && !mine ? 'Your time ran out' : WHY[how].replace(/\.$/, ''), won < 0 && how !== 'off' ? 'Both bets go back.' : `${s.wins} to ${them?.wins ?? 0} so far.`, s.chips < m.stake ? `You can put in ${amount(s.chips, e.pays)} now.` : `Next: ${terms}.`], foot };
  }
  return { head: `You and ${e.other}`, lines: [`${stake} each`, `${m.minutes} minutes each. The winner takes both bets.`, own], foot };
}

export function chessPlates(m: Match, e: Eye, key: Key): (Engraving | null)[] {
  const away: Engraving = { keys: [key('jump')], says: 'Get up', lit: true }, i = e.me, may = (what: Parameters<typeof mayAsk>[2]): boolean => !e.wait && mayAsk(m, i, what);
  if (e.into) return [{ keys: [key('interact')], says: 'Put down', lit: true }, { keys: [key('left'), key('right')], says: 'Other', lit: true }, null, away];
  if (m.on) return [
    { keys: [key('interact')], says: e.picked >= 0 ? 'Move here' : 'Choose', lit: turnOf(m) === i && !e.wait }, { keys: [key('use')], says: m.offer === 1 - i ? 'Take the draw' : 'Offer a draw', lit: may('draw') }, { keys: [key('drop')], says: e.sure ? 'Yes, resign' : 'Resign', lit: may('resign') }, away];
  if (e.warm) return [{ keys: [key('interact')], says: e.picked >= 0 ? 'Move here' : 'Choose', lit: !e.thinking }, { keys: [key('use')], says: LEVELS[e.partner].name, lit: true }, { keys: [key('drop')], says: 'Start again', lit: may('again') }, away];
  return [{ keys: [key('interact')], says: 'Ready', lit: may('ready') && !m.sides[i]?.ready }, { keys: [key('left'), key('right')], says: `Bet ${m.stake}`, lit: may('more') || may('less') }, { keys: [key('forward'), key('back')], says: `${m.minutes} min`, lit: may('longer') || may('shorter') }, away];
}
