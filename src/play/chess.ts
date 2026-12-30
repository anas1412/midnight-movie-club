export type Kind = 'p' | 'n' | 'b' | 'r' | 'q' | 'k';
export type Colour = 0 | 1;
export interface Move { from: number; to: number; into: Kind | null }
export interface Position { board: Int8Array; turn: Colour; castle: number; past: number; quiet: number }

export const KINDS: readonly Kind[] = ['p', 'n', 'b', 'r', 'q', 'k'];
export const INTO: readonly Kind[] = ['q', 'r', 'b', 'n'];
const PAWN = 1, KNIGHT = 2, BISHOP = 3, ROOK = 4, QUEEN = 5, KING = 6;
export const fileOf = (s: number): number => s & 7;
export const rankOf = (s: number): number => s >> 3;
export const nameOf = (s: number): string => `${'abcdefgh'[fileOf(s)]}${rankOf(s) + 1}`;
export const squareOf = (says: string): number => 'abcdefgh'.indexOf(says[0]) + (Number(says[1]) - 1) * 8;
export const kindOf = (piece: number): Kind => KINDS[Math.abs(piece) - 1];
export const colourOf = (piece: number): Colour => (piece > 0 ? 0 : 1);
export const pack = (m: Move): number => m.from + m.to * 64 + (m.into ? INTO.indexOf(m.into) + 1 : 0) * 4096;
export const unpack = (n: number): Move => ({ from: n & 63, to: (n >> 6) & 63, into: INTO[(n >> 12) - 1] ?? null });
export const MOST_PACKED = 63 + 63 * 64 + 4 * 4096;

const reach = (steps: readonly (readonly [number, number])[], far: number): number[][][] => Array.from({ length: 64 }, (_, s) => steps.map(([f, r]) => {
  const out: number[] = [];
  for (let k = 1; k <= far; k++) { const x = fileOf(s) + f * k, y = rankOf(s) + r * k; if (x < 0 || x > 7 || y < 0 || y > 7) break; out.push(y * 8 + x); }
  return out;
}).filter((l) => l.length));
const STRAIGHT = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const, SLANTED = [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const;
const ROOKS = reach(STRAIGHT, 7), BISHOPS = reach(SLANTED, 7), KINGS = reach([...STRAIGHT, ...SLANTED], 1), KNIGHTS = reach([[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]], 1);
const HITS = [reach([[1, 1], [-1, 1]], 1), reach([[1, -1], [-1, -1]], 1)];
const RIGHTS = new Int8Array(64); RIGHTS[4] = 3; RIGHTS[7] = 1; RIGHTS[0] = 2; RIGHTS[60] = 12; RIGHTS[63] = 4; RIGHTS[56] = 8;

export function start(): Position {
  const board = new Int8Array(64), back = [ROOK, KNIGHT, BISHOP, QUEEN, KING, BISHOP, KNIGHT, ROOK];
  back.forEach((k, f) => { board[f] = k; board[8 + f] = PAWN; board[48 + f] = -PAWN; board[56 + f] = -k; });
  return { board, turn: 0, castle: 15, past: -1, quiet: 0 };
}
export function fromFen(fen: string): Position {
  const [rows, turn, castle, past, quiet] = fen.split(' '), board = new Int8Array(64);
  rows.split('/').forEach((row, i) => { let f = 0; for (const c of row) if (/\d/.test(c)) f += Number(c); else { const k = KINDS.indexOf(c.toLowerCase() as Kind) + 1; board[(7 - i) * 8 + f++] = c === c.toLowerCase() ? -k : k; } });
  return { board, turn: turn === 'b' ? 1 : 0, castle: [...'KQkq'].reduce((n, c, i) => n + (castle?.includes(c) ? 1 << i : 0), 0), past: past && past !== '-' ? squareOf(past) : -1, quiet: Number(quiet ?? 0) };
}

export function hit(board: Int8Array, s: number, by: Colour): boolean {
  const own = by ? -1 : 1;
  for (const [t] of HITS[1 - by][s]) if (board[t] === own * PAWN) return true;
  for (const [t] of KNIGHTS[s]) if (board[t] === own * KNIGHT) return true;
  for (const [t] of KINGS[s]) if (board[t] === own * KING) return true;
  for (const [lines, one] of [[ROOKS[s], ROOK], [BISHOPS[s], BISHOP]] as const) for (const line of lines) for (const t of line) { const p = board[t] * own; if (p === 0) continue; if (p === one || p === QUEEN) return true; break; }
  return false;
}
export const kingOf = (board: Int8Array, c: Colour): number => board.indexOf(c ? -KING : KING);
export const inCheck = (p: Position, c: Colour = p.turn): boolean => hit(p.board, kingOf(p.board, c), (1 - c) as Colour);

export function play(p: Position, n: number): Position {
  const from = n & 63, to = (n >> 6) & 63, into = n >> 12, board = p.board.slice(), piece = board[from], own = p.turn ? -1 : 1, pawn = piece === own * PAWN, takes = board[to] !== 0;
  board[from] = 0; board[to] = into ? own * [QUEEN, ROOK, BISHOP, KNIGHT][into - 1] : piece;
  if (pawn && to === p.past) board[to - own * 8] = 0;
  if (piece === own * KING && Math.abs(to - from) === 2) { const right = to > from, rook = right ? to + 1 : to - 2; board[right ? to - 1 : to + 1] = board[rook]; board[rook] = 0; }
  return { board, turn: (1 - p.turn) as Colour, castle: p.castle & ~RIGHTS[from] & ~RIGHTS[to], past: pawn && Math.abs(to - from) === 16 ? (from + to) / 2 : -1, quiet: pawn || takes ? 0 : p.quiet + 1 };
}

export function reaches(p: Position, takesOnly = false): number[] {
  const { board, turn } = p, own = turn ? -1 : 1, out: number[] = [];
  for (let s = 0; s < 64; s++) {
    const piece = board[s] * own;
    if (piece <= 0) continue;
    if (piece === PAWN) {
      const last = turn ? 0 : 7, put = (t: number): void => { if (rankOf(t) === last) for (let k = 1; k <= (takesOnly ? 1 : 4); k++) out.push(s + t * 64 + k * 4096); else out.push(s + t * 64); };
      for (const [t] of HITS[turn][s]) if (board[t] * own < 0 || (t === p.past && rankOf(t) === (turn ? 2 : 5))) put(t);
      const one = s + own * 8;
      if (board[one] === 0 && (!takesOnly || rankOf(one) === last)) { put(one); if (!takesOnly && rankOf(s) === (turn ? 6 : 1) && board[one + own * 8] === 0) put(one + own * 8); }
      continue;
    }
    const lines = piece === KNIGHT ? [KNIGHTS] : piece === BISHOP ? [BISHOPS] : piece === ROOK ? [ROOKS] : piece === QUEEN ? [ROOKS, BISHOPS] : [KINGS];
    for (const l of lines) for (const line of l[s]) for (const t of line) { const there = board[t] * own; if (there > 0) break; if (there < 0 || !takesOnly) out.push(s + t * 64); if (there < 0) break; }
    if (piece === KING && !takesOnly && p.castle & (turn ? 12 : 3) && s === (turn ? 60 : 4)) {
      const foe = (1 - turn) as Colour, short = turn ? 4 : 1;
      if (hit(board, s, foe)) continue;
      if (p.castle & short && !board[s + 1] && !board[s + 2] && board[s + 3] === own * ROOK && !hit(board, s + 1, foe)) out.push(s + (s + 2) * 64);
      if (p.castle & (short * 2) && !board[s - 1] && !board[s - 2] && !board[s - 3] && board[s - 4] === own * ROOK && !hit(board, s - 1, foe)) out.push(s + (s - 2) * 64);
    }
  }
  return out;
}
export const safe = (p: Position, n: number): boolean => { const q = play(p, n); return !inCheck(q, p.turn); };
export const legal = (p: Position): number[] => reaches(p).filter((n) => safe(p, n));

export function tooFew(board: Int8Array): boolean {
  const bishops: number[] = [];
  let knights = 0;
  for (let s = 0; s < 64; s++) { const k = Math.abs(board[s]); if (k === PAWN || k === ROOK || k === QUEEN) return false; if (k === KNIGHT) knights++; if (k === BISHOP) bishops.push((fileOf(s) + rankOf(s)) % 2); }
  return knights + bishops.length <= 1 || (knights === 0 && bishops.every((b) => b === bishops[0]));
}
export function canEverMate(board: Int8Array, c: Colour): boolean {
  const own = c ? -1 : 1;
  let small = 0, foes = 0;
  for (const p of board) { const k = p * own; if (k === PAWN || k === ROOK || k === QUEEN) return true; if (k === KNIGHT || k === BISHOP) small++; else if (k < 0 && k !== -KING) foes++; }
  return small > 1 || (small === 1 && foes > 0);
}
export const sameAs = (p: Position): string => {
  const past = p.past >= 0 && reaches(p, true).some((n) => ((n >> 6) & 63) === p.past && Math.abs(p.board[n & 63]) === PAWN && safe(p, n));
  return `${p.board.join('')}/${p.turn}/${p.castle}/${past ? p.past : ''}`;
};

export type Finish = 'mate' | 'stalemate' | 'material' | 'thrice' | 'fifty';
export interface Line { moves: readonly number[]; positions: Position[]; seen: string[]; can: number[]; finish: Finish | null }
export const newLine = (at: Position = start()): Line => ({ moves: [], positions: [at], seen: [sameAs(at)], can: legal(at), finish: null });
export const now = (l: Line): Position => l.positions[l.positions.length - 1];
export function further(l: Line, n: number): Line | null {
  if (l.finish || !l.can.includes(n)) return null;
  const at = play(now(l), n), key = sameAs(at), seen = [...l.seen, key], can = legal(at);
  const finish: Finish | null = !can.length ? (inCheck(at) ? 'mate' : 'stalemate') : tooFew(at.board) ? 'material' : seen.filter((k) => k === key).length > 2 ? 'thrice' : at.quiet >= 100 ? 'fifty' : null;
  return { moves: [...l.moves, n], positions: [...l.positions, at], seen, can, finish };
}
let known = newLine();
export function follow(moves: readonly number[]): Line | null {
  let same = 0;
  while (same < known.moves.length && known.moves[same] === moves[same]) same++;
  let l: Line | null = known;
  if (same < known.moves.length) {
    const positions = known.positions.slice(0, same + 1), at = positions[same];
    l = { moves: known.moves.slice(0, same), positions, seen: known.seen.slice(0, same + 1), can: legal(at), finish: null };
  }
  for (let i = same; l && i < moves.length; i++) l = further(l, moves[i]);
  if (l) known = l;
  return l;
}

export function written(l: Line, i: number): string {
  const p = l.positions[i], q = l.positions[i + 1], n = l.moves[i], { from, to, into } = unpack(n), kind = kindOf(p.board[from]), takes = p.board[to] !== 0 || (kind === 'p' && to === p.past);
  const mark = inCheck(q) ? (legal(q).length ? '+' : '#') : '';
  if (kind === 'k' && Math.abs(to - from) === 2) return `${to > from ? 'O-O' : 'O-O-O'}${mark}`;
  if (kind === 'p') return `${takes ? `${'abcdefgh'[fileOf(from)]}x` : ''}${nameOf(to)}${into ? `=${into.toUpperCase()}` : ''}${mark}`;
  const others = legal(p).filter((o) => o !== n && ((o >> 6) & 63) === to && p.board[o & 63] === p.board[from]).map((o) => o & 63);
  const which = !others.length ? '' : others.every((o) => fileOf(o) !== fileOf(from)) ? nameOf(from)[0] : others.every((o) => rankOf(o) !== rankOf(from)) ? nameOf(from)[1] : nameOf(from);
  return `${kind.toUpperCase()}${which}${takes ? 'x' : ''}${nameOf(to)}${mark}`;
}

export interface Man { colour: Colour; kind: Kind; at: number; taken: number }
export function men(l: Line): Man[] {
  const first = l.positions[0].board, all: Man[] = [];
  for (let s = 0; s < 64; s++) if (first[s]) all.push({ colour: colourOf(first[s]), kind: kindOf(first[s]), at: s, taken: -1 });
  l.moves.forEach((n, i) => {
    const { from, to, into } = unpack(n), p = l.positions[i], on = (s: number): Man | undefined => all.find((m) => m.at === s), man = on(from)!;
    const foe = on(man.kind === 'p' && to === p.past ? to - (man.colour ? -8 : 8) : to);
    if (foe) { foe.at = -1; foe.taken = i; }
    if (man.kind === 'k' && Math.abs(to - from) === 2) on(to > from ? to + 1 : to - 2)!.at = to > from ? to - 1 : to + 1;
    man.at = to; if (into) man.kind = into;
  });
  return all;
}
