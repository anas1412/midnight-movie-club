import type { Action } from '../core/bindings';
import { amount } from './pays';
import type { Engraving, Saying } from '../world/props/signs';
import { inCheck, kindOf, now, type Kind, type Line } from './chess';
import { LEVELS } from './chesshouse';
import { both, colourAt, mayAsk, STAKES, turnOf, type How, type Match } from './chessmatch';

type Key = (a: Action) => string;
export interface Eye { me: number; picked: number; cursor: number; into: Kind | null; sure: boolean; partner: number; thinking: boolean; advice: number; left: readonly [number, number]; other: string; wait: boolean; warm: boolean; held: number | null; gone: string }

export const CALLED: Record<Kind, string> = { p: 'Pawn', n: 'Knight', b: 'Bishop', r: 'Rook', q: 'Queen', k: 'King' };
const GOES: Record<Kind, string> = {
  p: 'Goes forward. Takes diagonally.', n: 'Jumps in an L.', b: 'Goes diagonally, any distance.', r: 'Goes straight, any distance.', q: 'Goes any way, any distance.', k: 'Goes one step, any way.',
};
export const timeOf = (s: number): string => (s < 10 ? `0:0${Math.max(0, s).toFixed(1)}` : `${Math.floor(Math.ceil(s) / 60)}:${String(Math.ceil(s) % 60).padStart(2, '0')}`);
export const WHY: Record<How, string> = {
  mate: 'Checkmate.', stalemate: 'Nobody can move.', material: 'Too few pieces left to win.', thrice: 'The same position for the third time.', fifty: 'Fifty moves without a pawn or a capture.', time: 'Time ran out.', unwinnable: 'Time ran out, with too little left to win.', resign: 'Resigned.', agreed: 'You agreed on it.', off: 'Too early to count. The bets go back.',
};

export function tellPiece(l: Line, s: number, up: string | null = null): Saying | null {
  const p = now(l), piece = p.board[s];
  if (!piece || (piece > 0) !== (p.turn === 0)) return null;
  const kind = kindOf(piece), ways = l.can.filter((n) => (n & 63) === s).map((n) => (n >> 6) & 63), stuck = inCheck(p) ? 'It cannot save your king.' : kind === 'k' ? 'Every step is blocked or unsafe.' : 'It is blocked, or it guards your king.';
  return { head: CALLED[kind], lines: [!ways.length ? 'It cannot move now' : up ? `${up} picks it up` : ways.some((to) => p.board[to]) ? 'Pick a dot or a red ring' : 'Pick a dot', ways.length ? GOES[kind] : stuck] };
}

export function tellChess(m: Match, l: Line, e: Eye, key: Key): Saying {
  const foot = `${key('view')} hides this help`, s = m.sides[e.me], stake = amount(m.stake), them = m.sides[1 - e.me];
  if (m.knock && !s) return m.knock === 1 ? { head: `${e.other} is playing`, lines: ['Wait for their answer', 'They were asked to play you.', 'You can watch meanwhile.'], foot } : { head: 'Not just now', lines: [`${e.other} plays on alone`, 'They are asked again after this game.', `Watch, or ${key('jump')} gets you up.`], foot };
  if (e.gone && !m.on && m.knock !== 1) return { head: `${e.other} got up`, lines: [e.gone, 'Whoever gets up in the middle resigns.', 'Alone you can warm up until a guest sits down.'], foot };
  if (!s) return { head: 'Chess', lines: ['One moment'], foot };
  const own = `You have ${amount(e.held ?? s.chips)}.`;
  if (e.into) return { head: `A new ${CALLED[e.into].toLowerCase()}`, lines: [`${key('left')} ${key('right')} choose another`, 'Your pawn has crossed the board.', `${key('interact')} puts it down.`], foot };
  if (m.on) {
    if (e.warm) return { head: `${e.other} has left`, lines: ['Wait a minute for them', m.moves.length < 2 ? 'Then the bets go back.' : `If they stay away, both bets are yours.`], foot };
    const clock = `You ${timeOf(e.left[e.me])}, ${e.other} ${timeOf(e.left[1 - e.me])}.`, asked = m.offer === 1 - e.me ? `${e.other} offers a draw. ${key('use')} takes it.` : m.offer === e.me ? 'You have offered a draw.' : '';
    if (e.sure) return { head: 'Give up?', must: true, lines: [`${key('drop')} again resigns`, m.moves.length < 2 ? 'So early, the bets go back.' : `${e.other} would win both bets.`, clock], foot };
    if (turnOf(m) !== e.me) return { head: `${e.other} is thinking`, lines: ['Wait for your turn', clock, asked], foot };
    const at = e.picked >= 0 ? e.picked : e.cursor, piece = at >= 0 ? tellPiece(l, at, e.picked >= 0 ? null : key('interact')) : null;
    if (piece && !asked) return { ...piece, lines: [...piece.lines, clock], foot };
    return { head: inCheck(now(l)) ? 'Save your king!' : 'Your turn', lines: ['Pick a piece that glows', asked || (inCheck(now(l)) ? 'Only those can save it.' : 'Trap the other king and you win.'), clock], foot };
  }
  if (e.warm) {
    const partner = 'Bets begin when a guest sits down.', blue = e.advice >= 0;
    if (m.knock === 1) return { head: `${e.other} wants to play`, must: true, lines: [`${key('use')} plays them, ${key('drop')} says not now`, 'Playing them ends this game.', 'Until you answer, you play on.'], foot };
    if (l.finish) return { head: l.finish === 'mate' ? (colourAt(m, e.me) === now(l).turn ? 'Checkmate' : 'Checkmate, well played') : 'A draw', lines: [`${key('drop')} sets them up again`, WHY[l.finish], partner], foot };
    if (e.thinking) return { head: 'The house is thinking', lines: ['Wait for your turn', partner], foot };
    const at = e.picked >= 0 ? e.picked : e.cursor, piece = at >= 0 ? tellPiece(l, at, e.picked >= 0 ? null : key('interact')) : null;
    if (piece) return { ...piece, lines: [...piece.lines, ...(blue ? ['Blue shows a good move.'] : [])], foot };
    return { head: inCheck(now(l)) ? 'Save your king!' : 'Your turn', lines: [blue ? 'Move the blue piece to the blue square' : 'Pick a piece that glows', m.moves.length ? 'Trap the other king and you win.' : partner], foot };
  }
  if (!both(m)) return { head: `You and ${e.other}`, lines: [`${e.other} cannot bet yet`, 'Whoever plays must be signed in and 18.'], foot };
  const terms = `${stake} each, ${m.minutes} minutes each`;
  if (s.ready) return { head: `Waiting for ${e.other}`, lines: ['You are ready', terms], foot };
  if (s.chips < m.stake && !m.ends) return { head: 'Too high for you', lines: [`The bet is ${stake}`, `You can put in ${amount(s.chips)} now.`, m.stake > STAKES[0] ? `${key('left')} makes the bet smaller.` : ''], foot };
  if (them?.ready && s.chips >= m.stake) return { head: `${e.other} is ready`, lines: [`Press ${key('interact')} to play for ${stake}`, own], foot };
  if (m.ends && both(m)) {
    const { how, won } = m.ends, mine = won === e.me;
    return { head: how === 'off' ? 'Called off' : won < 0 ? 'A draw' : mine ? `You win ${amount(2 * s.bet)}` : `${e.other} wins`, ...(how !== 'off' && won >= 0 && { tone: mine ? 'win' as const : 'lose' as const }), lines: [how === 'time' && !mine ? 'Your time ran out' : WHY[how].replace(/\.$/, ''), won < 0 && how !== 'off' ? 'Both bets go back.' : `${s.wins} to ${them?.wins ?? 0} so far.`, s.chips < m.stake ? `You can put in ${amount(s.chips)} now.` : `Next: ${terms}.`], foot };
  }
  return { head: `Press ${key('interact')} to play ${e.other}`, lines: [`${stake} each`, 'The winner takes both bets.', own], foot };
}

export function chessPlates(m: Match, e: Eye, key: Key): (Engraving | null)[] {
  const away: Engraving = { keys: [key('jump')], says: 'Get up', lit: true }, i = e.me, may = (what: Parameters<typeof mayAsk>[2]): boolean => !e.wait && mayAsk(m, i, what);
  if (e.into) return [{ keys: [key('interact')], says: 'Put down', lit: true }, { keys: [key('left'), key('right')], says: 'Other', lit: true }, null, away];
  if (m.on) return [
    { keys: [key('interact')], says: e.picked >= 0 ? 'Move here' : 'Choose', lit: turnOf(m) === i && !e.wait }, { keys: [key('use')], says: m.offer === 1 - i ? 'Take the draw' : 'Offer a draw', lit: may('draw') }, { keys: [key('drop')], says: e.sure ? 'Yes, resign' : 'Resign', lit: may('resign') }, away];
  if (m.knock && !m.sides[i]) return [null, null, null, away];
  if (e.warm) return [{ keys: [key('interact')], says: e.picked >= 0 ? 'Move here' : 'Choose', lit: !e.thinking }, ...(m.knock === 1 ? [{ keys: [key('use')], says: 'Play them', lit: true }, { keys: [key('drop')], says: 'Not now', lit: true }, away] : [{ keys: [key('use')], says: `Level: ${LEVELS[e.partner].name.toLowerCase()}`, lit: true }, { keys: [key('drop')], says: 'Start again', lit: may('again') }, away])];
  return [{ keys: [key('interact')], says: 'Play', lit: may('ready') && !m.sides[i]?.ready, best: may('ready') && !m.sides[i]?.ready }, { keys: [key('left'), key('right')], says: `Bet ${m.stake}`, lit: may('more') || may('less') }, { keys: [key('forward'), key('back')], says: `${m.minutes} min`, lit: may('longer') || may('shorter') }, away];
}
