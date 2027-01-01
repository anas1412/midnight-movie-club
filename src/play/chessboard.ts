import { Vector3, type Ray } from 'three';
import type { Action } from '../core/bindings';
import type { Player } from '../player/controller';
import type { Seat } from '../player/seats';
import { CHESS, chessChair } from '../world/props/chess-table';
import { clamp, smoothstep } from '../core/math';
import { fileOf, INTO, kindOf, now, pack, rankOf, unpack, type Kind, type Line } from './chess';
import { CoinTable, tellTrouble, type Trouble } from './cointable';
import { amount, Swing } from './pays';
import { Arbiter, alone, ASKS, both, chairOf, colourAt, emptyMatch, isMatch, lineOf, mayAsk, turnOf, type Ask, type Match } from './chessmatch';
import { lookFrom, zoomFor, type Look } from './chesslook';
import { ChessView, NOTHING } from './chessview';
import { chessPlates, tellChess, type Eye } from './chesswords';
import type { Game, GameHouse } from './game';
import { Gestures } from './gestures';

const HOLD = 0.38, AGAIN = 0.12, SURE = 4, REPLIES = 0.7, KNOWS = 2, LISTENS = 4, TELLS = 20, TRIES = 4, LOWERS = 0.45, NOTICED = 0.8;
const WAYS = { left: [-1, 0], right: [1, 0], forward: [0, 1], back: [0, -1] } as const;
const isWay = (a: Action): a is keyof typeof WAYS => a in WAYS;
const PLATED: readonly Action[] = ['interact', 'use', 'drop', 'jump', 'subtitles'];

const NOBODY = emptyMatch();

export class Partner {
  private worker: Worker | null = null;
  private id = 0;
  private waiting = new Map<number, (move: number) => void>();
  ask(moves: readonly number[], level: number): Promise<number> {
    if (typeof Worker === 'undefined') return Promise.resolve(-1);
    if (!this.worker) {
      this.worker = new Worker(new URL('./chess.worker.ts', import.meta.url), { type: 'module' });
      this.worker.onmessage = ({ data }: MessageEvent<{ id: number; move: number }>) => { this.waiting.get(data.id)?.(data.move); this.waiting.delete(data.id); };
    }
    const id = ++this.id;
    return new Promise((r) => { this.waiting.set(id, r); this.worker!.postMessage({ id, moves, level }); });
  }
}

export class Chessboard implements Game {
  readonly view: ChessView;
  readonly mouse = true;
  private arbiter = new Arbiter();
  private betting = new Swing();
  private timing = new Swing();
  private base: Match = emptyMatch();
  private match: Match = this.base;
  private coins: CoinTable<Match>;
  private trying: { game: number; n: number; move: number; tries: number } | null = null;
  private timed: Match | null = null;
  private gone = '';
  private told = 0;
  private listens = 0;
  private known = ['Somebody', 'Somebody'];
  private line: Line = lineOf(this.match);
  private chairs: Seat[];
  private left: [number, number] = [600, 600];
  private cursor = -1;
  private picked = -1;
  private into: { from: number; to: number; k: number } | null = null;
  private low = false;
  private lowered = 0;
  private dragging = false;
  private sure = 0;
  private holding = 0;
  private partner = 1;
  private thinking = '';
  private since = 0;
  private advice = { for: 'none', move: -1 };
  private brain = new Partner();
  private there = false;
  private knocked = 0;
  private said = '';
  private gestures: Gestures;

  constructor(private h: GameHouse, private keeping: () => boolean) {
    this.chairs = [0, 1].map((i) => { const { x, z } = chessChair(i); return h.seats.reduce((a, b) => (Math.hypot(b.x - x, b.z - z) < Math.hypot(a.x - x, a.z - z) ? b : a)); });
    this.view = new ChessView(h.mats);
    this.gestures = new Gestures((p) => { const s = this.chairOf(p) === 1 ? 1 : -1; return [this.view.world(-s * 0.37, s * 0.315), this.view.world(s * 0.37, s * 0.315)]; });
    this.coins = new CoinTable({ game: 'chess', chairs: true, bank: h.bank, is: isMatch, show: () => this.answered(), again: () => { if (h.session.online && h.players.some((p) => p !== h.me() && p.present)) this.turn('stir'); } });
    this.view.onChips = () => h.sounds.noise('chips', { x: CHESS.x, y: CHESS.top, z: CHESS.z }, 0.3);
    this.view.onPiece = (at, taken) => h.sounds.noise('piece', at, taken ? 0.22 : 0.4);
  }

  private chairOf(p: Player): number { return p.seat ? this.chairs.indexOf(p.seat) : -1; }
  playsForCoins(p: Player): boolean { const i = this.side; return i >= 0 && this.match.on && p.seat === this.chairs[1 - i]; }
  private get seated(): Player[] { const me = this.h.me(); return this.h.players.filter((p) => (p === me || p.present) && this.chairOf(p) >= 0); }
  private get side(): number { return this.chairOf(this.h.me()); }
  get playing(): boolean { return this.side >= 0; }
  private nameAt(i: number): string { const { players, me, nameOf } = this.h, who = players.findIndex((p) => (p === me() || p.present) && p.seat === this.chairs[i]); return who >= 0 ? (this.known[i] = nameOf(who)) : this.known[i]; }
  private get warm(): boolean { return this.side >= 0 && alone(this.base) && !!this.base.sides[this.side]; }
  private get waiting(): boolean { return this.side >= 0 && !!this.base.knock && !this.base.sides[this.side]; }
  private get place(): number { return this.waiting ? -1 : this.side; }
  private get open(): boolean { return this.match.on || this.warm; }
  private get myTurn(): boolean { const m = this.match, i = this.side; return m.on ? turnOf(m) === i : this.warm && !this.line.finish && !!m.sides[i] && this.line.moves.length % 2 === colourAt(m, i); }

  private ask(what: Ask, spot = 0): void {
    if (this.match === this.base) return this.turn(what, spot);
    const { waits } = this.coins;
    if (what === 'move') { this.trying = { game: this.match.game, n: this.match.moves.length, move: spot, tries: 1 }; if (waits) this.trying.tries = 0; }
    if (!waits) void this.coins.ask(what, this.side, spot);
    if (what === 'move') this.refresh();
  }
  private answered(): void {
    const { coins, trying: t } = this, s = coins.state;
    if (t && !coins.waits) {
      if (!s?.on || s.game !== t.game || s.moves.length !== t.n || t.tries >= TRIES) this.trying = null;
      else if (!coins.away) { t.tries++; void coins.ask('move', this.side, t.move); }
    }
    this.refresh();
  }
  private turn(what: Ask, spot = 0): void { if (this.keeping()) { if (this.arbiter.move(this.side, what, spot)) this.tell(); } else this.h.session.askChess(ASKS.indexOf(what), spot); }
  private get stuck(): Trouble | null {
    if (this.waiting) return null;
    const why = this.coins.trouble(this.side), m = this.match;
    if (!why || m.on) return why === 'away' ? why : null;
    if (this.warm) return null;
    return m.ends && why !== 'away' ? null : why;
  }
  asked(by: number, what: number, spot = 0): void {
    const p = this.h.players[by], i = p ? this.chairOf(p) : -1;
    if (this.keeping() && i >= 0 && (ASKS[what] === 'stir' || alone(this.base)) && this.arbiter.move(i, ASKS[what], spot)) this.tell();
  }

  act(action: Action): boolean {
    const m = this.match, i = this.side;
    if (i < 0) return false;
    this.gone = '';
    if (action === 'interact' && this.stuck === 'age') { void this.coins.ask('grown', i); return true; }
    if (action === 'view') { this.view.fold(this.h.key('view')); this.show(); return true; }
    if (action === 'subtitles') { this.low = !this.low; return true; }
    if (action === 'jump') {
      if (this.into) { this.into = null; this.show(); return true; }
      if (m.on && m.moves.length > 1 && this.sure <= 0) { this.sure = SURE; this.say(); return true; }
      this.leave(); this.h.me().interact(); return true;
    }
    if (action !== 'drop') this.sure = 0;
    if (this.into) {
      if (action === 'left' || action === 'right') { this.into.k = (this.into.k + (action === 'right' ? 1 : 3)) % 4; this.show(); } else if (action === 'interact') this.crown(); else if (action === 'drop') { this.into = null; this.show(); }
      return true;
    }
    if (this.warm && m.knock === 1 && (action === 'use' || action === 'drop')) { if (action === 'drop') this.want('refuse'); else if (this.knocked >= NOTICED) this.want('let'); return true; }
    const board = this.open;
    if (isWay(action)) { if (board) { this.step(action); this.holding = HOLD; } else this.want(action === 'right' ? 'more' : action === 'left' ? 'less' : action === 'forward' ? 'longer' : 'shorter'); return true; }
    if (action === 'interact') { if (board) this.choose(this.cursor); else this.want('ready'); return true; }
    if (action === 'use') { if (m.on) this.want('draw'); else if (this.warm) { this.partner = (this.partner + 1) % 3; this.say(); } return true; }
    if (action === 'drop') {
      if (this.warm && !m.on) this.want('again');
      else if (m.on) { if (this.sure > 0) { this.sure = 0; this.want('resign'); } else { this.sure = SURE; this.say(); } }
      return true;
    }
    return false;
  }
  private want(what: Ask): void { if (mayAsk(this.match, this.side, what)) this.ask(what); }

  private step(way: keyof typeof WAYS): void {
    const k = colourAt(this.match, this.side) ? -1 : 1, from = this.cursor < 0 ? (k > 0 ? 12 : 52) : this.cursor, f = fileOf(from) + WAYS[way][0] * k, r = rankOf(from) + WAYS[way][1] * k;
    this.cursor = this.cursor < 0 ? from : f < 0 || f > 7 || r < 0 || r > 7 ? from : r * 8 + f;
    this.show();
  }
  private own(s: number): boolean { const p = now(this.line), piece = p.board[s]; return s >= 0 && piece !== 0 && (piece > 0) === (p.turn === 0); }
  private ways(from: number): number[] { return from < 0 || !this.myTurn ? [] : [...new Set(this.line.can.filter((n) => (n & 63) === from).map((n) => (n >> 6) & 63))]; }
  private get free(): number[] { return !this.myTurn || this.picked >= 0 || (this.warm && !this.match.on && !this.view.folded) ? [] : [...new Set(this.line.can.map((n) => n & 63))]; }
  private choose(s: number): void {
    if (s < 0 || !this.myTurn) return;
    this.cursor = s;
    if (this.picked >= 0 && this.ways(this.picked).includes(s)) {
      if (this.line.can.includes(pack({ from: this.picked, to: s, into: null }))) this.go(pack({ from: this.picked, to: s, into: null }));
      else this.into = { from: this.picked, to: s, k: 0 };
    } else this.picked = this.own(s) && s !== this.picked ? s : -1;
    this.show();
  }
  private crown(): void { const { from, to, k } = this.into!; this.into = null; this.go(pack({ from, to, into: INTO[k] })); this.show(); }
  private go(move: number): void { this.picked = -1; this.ask('move', move); }

  press(down: boolean): void {
    if (down || !this.dragging) return;
    this.dragging = false;
    if (this.picked >= 0 && this.cursor !== this.picked && this.ways(this.picked).includes(this.cursor)) this.choose(this.cursor);
  }
  point(ray: Ray, pressed: boolean, other: boolean): boolean {
    if (this.view.tabbed(ray)) { if (pressed) this.act('view'); return true; }
    const on = this.view.under(ray);
    if (!on) return false;
    if (on.plate >= 0) { if (pressed) this.plate(on.plate, other); return true; }
    if (pressed && other) { this.picked = -1; this.into = null; this.show(); return false; }
    if (this.into) { if (pressed && on.square === this.into.to) this.crown(); else if (pressed) { this.into = null; this.show(); } return on.square === this.into?.to; }
    if (on.square < 0 || !this.open) return false;
    if (on.square !== this.cursor) { this.cursor = on.square; this.show(); }
    if (pressed) { this.sure = 0; this.gone = ''; this.dragging = this.own(on.square) && on.square !== this.picked; this.choose(on.square); }
    return this.myTurn && (this.own(on.square) || this.ways(this.picked).includes(on.square));
  }
  private plate(i: number, other: boolean): void {
    const falls = (swing: Swing, more: Ask, less: Ask): boolean => other || swing.down(mayAsk(this.match, this.side, more), mayAsk(this.match, this.side, less));
    if (this.into && i === 1) this.act('right');
    else if (this.open || this.into || i === 0 || i >= 3) this.act(PLATED[i]);
    else this.act(i === 1 ? (falls(this.betting, 'more', 'less') ? 'left' : 'right') : falls(this.timing, 'longer', 'shorter') ? 'back' : 'forward');
  }

  private get sight(): Look { return lookFrom(smoothstep(0, 1, this.lowered), this.h.me().character.brow); }
  get zoom(): number { return zoomFor(this.sight, this.h.wide()); }
  shot(from: Vector3, at: Vector3): void {
    const s = this.side === 1 ? 1 : -1, { y, z, at: far } = this.sight;
    from.copy(this.view.world(0, s * z, y)); at.copy(this.view.world(0, s * far));
  }

  sit(): void { this.there = true; this.view.sits(this.side); this.lowered = this.low ? 1 : 0; this.cursor = this.picked = -1; this.view.write(this.line, this.names); this.said = ''; this.show(); }
  leave(): void { this.coins.leave(); this.trying = null; this.gone = ''; this.there = false; this.picked = this.cursor = -1; this.into = null; this.sure = 0; this.thinking = ''; this.view.mark(NOTHING); this.view.say(null, []); }
  takeOver(): void { this.arbiter.load(this.base); }
  arrived(i: number): void { if (this.base.game || this.base.sides.some((s) => s)) this.h.session.showChess(this.base, i); }
  private tell(): void { this.hear(this.arbiter.save()); this.h.session.showChess(this.base); }
  hear(m: Match): void { this.base = m; this.coins.hint(m.look); this.refresh(); }
  private get dealt(): Match {
    const { coins, base, trying: t } = this, s = coins.state;
    if (!both(base) && !(s?.on && this.side >= 0)) return base;
    if (!s) return NOBODY;
    return t && s.on && s.game === t.game && s.moves.length === t.n ? { ...s, offer: -1, moves: [...s.moves, t.move] } : s;
  }

  private get names(): string[] { return [0, 1].map((c) => { const i = chairOf(this.match, c as 0 | 1); return this.match.sides[i] ? this.nameAt(i) : this.warm ? 'The house' : ''; }); }
  private refresh(): void {
    const m = this.dealt, was = this.match, old = this.line, i = this.side, line = lineOf(m), mine = m.sides[i], source = m === this.base ? m : this.coins.state;
    this.match = m; this.line = line;
    if (source !== this.timed) { this.timed = source; this.left = [...m.left]; }
    const left = was.on && both(was) && !m.on && alone(m) && this.warm, ins = m.sides.map((s) => (!s ? 0 : m.on ? s.bet : s.ready ? m.stake : 0)), won = left ? i : m.ends?.won ?? null;
    if (left) { this.gone = was.moves.length < 2 ? 'The bets go back' : `You win ${amount(2 * was.stake)}`; this.told = TELLS; }
    this.wager(was, ins, won); this.view.bet(ins, was.moves.length < 2 && left ? null : won);
    if (m.moves.length !== was.moves.length || m.game !== was.game) { this.picked = -1; this.into = null; }
    if (line.moves.length === old.moves.length + 1) this.reach(m, line);
    this.view.show(line, m.white);
    if (m.ends && was.on) this.h.sounds.noise('bell', { x: CHESS.x, y: CHESS.top, z: CHESS.z }, 0.3);
    if (m.ends && m.ends.won >= 0) this.view.topple(1 - m.ends.won);
    else if (!m.on && line.finish === 'mate') this.view.topple(chairOf(m, now(line).turn));
    if (mine && m.offer === 1 - i && was.offer !== m.offer) this.h.sounds.noise('clink', { x: CHESS.x, y: CHESS.top, z: CHESS.z }, 0.12);
    if (mine && m.knock === 1 && was.knock !== 1) this.h.sounds.noise('clink', { x: CHESS.x, y: CHESS.top, z: CHESS.z }, 0.12);
    this.view.write(line, this.names);
    this.show();
  }
  private wager(was: Match, ins: number[], won: number | null): void {
    for (const p of this.seated) {
      const k = this.chairOf(p), s = was.sides[k], before = s ? (was.on ? s.bet : s.ready ? was.stake : 0) : 0, near = this.view.world(0.3, (k ? 1 : -1) * 0.29);
      if (ins[k] && !before) this.gestures.of(p).do('place', near, this.view.pot(k)); else if (!ins[k] && before && won === k) this.gestures.of(p).do('rake', this.view.pot(k), near);
    }
  }
  private reach(m: Match, l: Line): void {
    const { from, to } = unpack(l.moves[l.moves.length - 1]), colour = (l.moves.length - 1) % 2, i = chairOf(m, colour as 0 | 1), p = this.seated.find((q) => this.chairOf(q) === i);
    if (!p || !m.sides[i]) return;
    const kind = kindOf(now(l).board[to]), hands = this.gestures.of(p);
    hands.do('place', this.view.at(from, kind), this.view.at(to, kind));
    if (m.on) hands.do('tap', this.view.lever(i), this.view.lever(i));
  }

  private get eye(): Eye {
    return { me: this.side, picked: this.picked, cursor: this.myTurn && this.own(this.cursor) ? this.cursor : -1, into: this.into ? INTO[this.into.k] : null, sure: this.sure > 0, partner: this.partner, thinking: !this.match.on && this.warm && !this.myTurn && !this.line.finish, advice: this.tip, left: this.left, other: this.nameAt(1 - this.side), wait: this.match !== this.base && this.coins.waits && !this.trying, warm: this.warm, held: this.coins.held, gone: this.gone };
  }
  private get tip(): number { return !this.match.on && this.warm && this.myTurn && !this.view.folded && this.advice.for === this.line.moves.join() ? this.advice.move : -1; }
  private show(): void {
    if (!this.there) return;
    this.view.mark({ cursor: this.myTurn ? this.cursor : -1, picked: this.picked, can: this.ways(this.picked), free: this.free, advice: this.tip, into: this.into && { from: this.into.from, to: this.into.to, kind: INTO[this.into.k] as Kind } });
    this.say();
  }
  private say(): void {
    if (!this.there || this.side < 0) return;
    const e = this.eye, { key } = this.h, { stuck, coins, match: m } = this, up = { keys: [key('jump')], says: 'Get up', lit: true }, waits = m !== this.base && coins.mine !== this.side;
    const saying = stuck ? tellTrouble(stuck, key) : waits ? coins.waitsFor(this.side) : tellChess(m, this.line, e, key), plates = waits || (stuck && !this.open) || stuck === 'age' ? [stuck === 'age' ? { keys: [key('interact')], says: 'Yes, I am', lit: true } : null, null, null, up] : chessPlates(m, e, key), why = m.ends && !m.on ? coins.trouble(this.side) : null;
    if (why && !stuck && !waits) saying.lines = [saying.lines[0], saying.lines[1], tellTrouble(why, key).lines[0]];
    plates.push({ keys: [key('subtitles')], says: 'Change view', lit: true });
    const all = JSON.stringify([saying, plates]);
    if (all === this.said) return;
    this.said = all; this.view.say(saying, plates);
  }

  private think(dt: number): void {
    const m = this.match, at = `${m.game}/${this.line.moves.join()}`;
    if (m.on || !this.warm || this.line.finish || !m.sides[this.side]) { this.thinking = ''; this.since = 0; return; }
    if (this.myTurn) {
      const key = this.line.moves.join();
      this.since = 0;
      if (this.advice.for !== key && this.thinking !== `?${at}` && !this.view.moving) { this.thinking = `?${at}`; void this.brain.ask(this.line.moves, KNOWS).then((move) => { this.advice = { for: key, move }; this.show(); }); }
      return;
    }
    if (this.thinking === at) return;
    if ((this.since += dt) < REPLIES) return;
    this.thinking = at;
    void this.brain.ask(this.line.moves, this.partner).then((move) => { if (move >= 0 && this.thinking === at && `${this.match.game}/${this.line.moves.join()}` === at) this.ask('move', move); });
  }

  hush(dt: number): void { if (this.side >= 0) this.coins.update(dt, true, this.place, true); }
  hosts(dt: number): void {
    const me = this.h.me(), on = this.chairs.map((c) => this.h.players.some((q) => q.seat === c && (q === me || q.present)));
    if (this.arbiter.seat(on)) this.tell();
    if (this.arbiter.tick(dt)) this.tell();
  }
  update(dt: number, keeper: boolean): void {
    if (keeper) this.hosts(dt);
    const { x, z, floor } = this.h.me();
    this.coins.update(dt, this.base.sides.some((s) => s) && floor < 1 && Math.hypot(x - CHESS.x, z - CHESS.z) < 7, this.place, this.view.moving);
    if (this.told > 0 && (this.told -= dt) <= 0) this.gone = '';
    const m = this.match;
    this.knocked = m.knock === 1 ? this.knocked + dt : 0;
    if (m.on && m !== this.base && alone(this.base) && !this.coins.waits && (this.listens += dt) > LISTENS) { this.listens = 0; void this.coins.ask('look', this.side); }
    if (m.on) { const i = turnOf(m); this.left[i] = Math.max(0, this.left[i] - dt); }
    this.view.time({ left: this.left, turn: m.on ? turnOf(m) : -1, on: m.on, fell: m.ends && (m.ends.how === 'time' || m.ends.how === 'unwinnable') ? turnOf(m) : -1 });
    if (this.there) {
      if (this.lowered !== +this.low) this.lowered = clamp(this.lowered + (this.low ? dt : -dt) / LOWERS, 0, 1);
      const way = (Object.keys(WAYS) as (keyof typeof WAYS)[]).find((a) => this.h.held(a));
      if (!way || this.into || !this.open) this.holding = 0; else if (this.holding > 0 && (this.holding -= dt) <= 0) { this.step(way); this.holding = AGAIN; }
      if (this.sure > 0) this.sure -= dt;
      this.think(dt); this.say();
    }
    this.gestures.update(dt, this.seated);
    this.view.update(dt);
  }
}
