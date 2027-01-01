import { PerspectiveCamera, Scene, Vector3 } from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MOST_EARNED } from '../server/limits.js';
import type { Thrower } from '../src/characters/hands';
import type { Hold } from '../src/characters/holding';
import { SIP } from '../src/characters/holding';
import type { Action } from '../src/core/bindings';
import type { Seat } from '../src/player/seats';
import { BOOKS } from '../src/play/books';
import { Dealer, emptyTable, newSide, type Dealt, type Move, type Table } from '../src/play/cards';
import type { Play, Seen } from '../src/play/cointable';
import { BEFORE_DESK, EARNING, tellAccount } from '../src/play/desk';
import { DRINKS, SIPS } from '../src/play/drinks';
import { STANDS } from '../src/play/giving';
import { NOTE_OF } from '../src/play/piano';
import { SONGS } from '../src/play/songs';
import { TREATS } from '../src/play/snacks';
import { emptySpread, isSpread, lying, PLACES, type Dish, type Spread } from '../src/play/spread';
import { ARCH, COCKTAIL, COFFEE_BAR, COUNTERS, GROUND_FLOOR, POPCORN } from '../src/world/layout';
import { BANDITS, BOOKLET, DARTS_BOOK, STOOLS, WHEEL_BOOK, TANK } from '../src/world/games';
import { ASKS, Croupier, ROLL, SPOTS, staked, type Asked, type Wheel } from '../src/play/wheel';
import { Bandit, emptySlots, KEEPS, PRIZES, PULLS, STRIPS, type Pulls, type Slots } from '../src/play/reels';
import { tellPull } from '../src/play/slots';
import { dartAt, emptyMatch, Marker, ORDERS, type Match, type Order } from '../src/play/legs';
import { WHEEL } from '../src/world/props/wheel-table';
import { BAR_STOOLS, SHELVES, STOOL, WING } from '../src/world/parlour';
import { BAR } from '../src/world/props/bar';
import { COME, courseOf } from '../src/play/service';
import { PINT, TAPS } from '../src/world/props/tap';
import { SHOP } from '../src/world/shop';
import { chairAt, JACK } from '../src/world/props/jack-table';
import { chessChair } from '../src/world/props/chess-table';

vi.mock('../src/play/reader', async () => {
  const { Group } = await import('three');
  return { Reader: class { group = new Group(); at = { page: 1, of: 3 }; open(): void { this.at.page = 1; } turn(by: number): boolean { const to = this.at.page + by; if (to < 1 || to > 3) return false; this.at.page = to; return true; } place(): void {} } };
});
const view = vi.hoisted(() => ({ made: null as unknown as { settling: boolean; folded: number; plate: number; said: { head: string; lines: string[]; foot?: string } | null; plates: ({ keys: string[]; says: string; lit: boolean; best?: boolean } | null)[] } }));
vi.mock('../src/play/table', async () => { const { Group } = await import('three'); return { CardTable: class { group = new Group(); mine = -1; settling = false; folded = 0; plate = -1; plateAt(): number { return this.plate; } said: { head: string; lines: string[] } | null = null; plates: ({ keys: string[]; says: string; lit: boolean } | null)[] = []; constructor() { view.made = this; } tabbed(): boolean { return false; } fold(): void { this.folded++; } say(said: never, plates: never): void { this.said = said; this.plates = plates; } show(): void {} update(): void {} } }; });
const rim = vi.hoisted(() => ({ made: null as unknown as { cursor: number; falling: boolean; folded: number; who: number; said: { head: string; lines: string[] } | null; plate: number } }));
vi.mock('../src/play/wheelview', async () => { const { Group } = await import('three'); return { WheelView: class { group = new Group(); who = -1; cursor = 0; folded = 0; landed = false; falling = false; plate = -1; said: { head: string; lines: string[] } | null = null; constructor() { rim.made = this; } show(): void {} update(): void {} tabbed(): boolean { return false; } fold(): void { this.folded++; } plateAt(): number { return this.plate; } say(s: { head: string; lines: string[] } | null): void { this.said = s; } } }; });
const slip = vi.hoisted(() => ({ made: null as unknown as { plates: ({ says: string; lit: boolean } | null)[] } }));
vi.mock('../src/play/deskview', async () => { const { Group } = await import('three'); return { DeskView: class { group = new Group(); plates: ({ says: string; lit: boolean } | null)[] = []; constructor() { slip.made = this; } say(_: unknown, plates: never): void { this.plates = plates; } } }; });
vi.mock('../src/play/chessview', async () => { const { Group, Vector3 } = await import('three'); return { NOTHING: {}, ChessView: class { group = new Group(); onPiece: unknown = null; world(): unknown { return new Vector3(); } sits(): void {} bet(): void {} topple(): void {} tabbed(): boolean { return false; } fold(): void {} time(): void {} show(): void {} mark(): void {} say(): void {} write(): void {} update(): void {} } }; });
const taps = vi.hoisted(() => ({ shown: {} as Record<number, number | null> }));
vi.mock('../src/world/props/tap', async (real) => { const { Group } = await import('three'); return { ...(await real<typeof import('../src/world/props/tap')>()), BeerTap: class { group = new Group(); constructor(_: unknown, private at: { y: number }) {} show(t: number | null): void { taps.shown[this.at.y > 2 ? 1 : 0] = t; } } }; });
vi.mock('../src/play/laid', async () => { const { Group } = await import('three'); return { Laid: class { group = new Group(); chosen: number | null = null; show(): void {} update(): void {} } }; });
const oche = vi.hoisted(() => ({ made: null as unknown as { busy: boolean; aim: { x: number; y: number; steady: number } | null; target: { n: number; times: number } | null; flew: number[][]; darts: number; held: number }, slate: null as unknown as { head: string; news: string; visit: string; advice: string; keys: { says: string }[] } }));
vi.mock('../src/play/dartsview', async () => { const { Group, Vector3 } = await import('three'); return { chalkUp: (_: unknown, t: typeof oche.slate) => { oche.slate = t; }, DartsView: class { group = new Group(); busy = false; aim = null; target = null; flew: number[][] = []; darts = 0; held = 0; carry(): void {} onStuck: unknown = null; constructor() { oche.made = this; } show(_: number, d: unknown[]): void { this.darts = d.length; } fly(side: number, _: unknown, d: { x: number; y: number }): void { this.flew.push([side, d.x, d.y]); } hold(): void { this.held++; } world(): unknown { return new Vector3(3.5, 1.7, -4.6); } update(): void {} } }; });
const arm = vi.hoisted(() => ({ other: null as unknown as { busy: boolean; said: { head: string } | null; onWhirl(reels: number, since: number): void }, made: null as unknown as { beckons: boolean; tone: string; busy: boolean; on: string | number | null; said: { head: string; lines: string[] } | null; plates: ({ says: string; lit: boolean } | null)[]; shown: [number, boolean][]; stops(prize: number, back: number): void } }));
vi.mock('../src/play/banditview', async () => { const { Group } = await import('three'); return { CHEERS: [10, 7, 5, 3, 3, 2, 2], BanditView: class { group = new Group(); beckons = false; tone = ''; busy = false; on: string | number | null = null; said: { head: string } | null = null; plates: unknown[] = []; pulled = -1; onDone: ((prize: number, back: number) => void) | null = null; constructor(_: unknown, at: { x: number }) { if (at.x < 0) arm.made = this as never; else arm.other = this as never; } came = false; get stuck(): boolean { return this.busy && !this.came; } get gripping(): boolean { return this.busy; } start(): void { this.busy = true; this.came = false; } letGo(): void { this.busy = false; } lists(): void {} hand(v: unknown): unknown { return v; } pick(): unknown { return this.on; } say(said: never, plates: never, tone = ''): void { this.said = said; this.plates = plates; this.tone = tone; } show(m: { pull: number }): void { if (this.pulled >= 0 && m.pull > this.pulled) this.busy = this.came = true; this.pulled = m.pull; } stops(prize: number, back: number): void { this.busy = false; this.onDone?.(prize, back); } update(): void {} } }; });
const grand = vi.hoisted(() => ({ made: null as unknown as Fake, under: null as unknown }));
interface Fake { lit: Set<number>; songs: number[]; book: [boolean, number]; octave: number; shown: boolean; pages: number[] }
vi.mock('../src/play/grand', async () => {
  const { Group } = await import('three');
  return { Grand: class implements Fake {
    group = new Group(); lit = new Set<number>(); songs: number[] = []; book: [boolean, number] = [false, 0]; octave = 0; shown = false; pages: number[] = [];
    constructor() { grand.made = this; }
    light(n: number, on: boolean): void { if (on) this.lit.add(n); else this.lit.delete(n); }
    still(): void { this.lit.clear(); } label(): void {} update(): void {} show(on: boolean): void { this.shown = on; }
    playing(i: number): void { this.songs.push(i); } progress(t: number): void { this.pages.push(t); } open(on: boolean, at: number): void { this.book = [on, at]; } reach(by: number): void { this.octave = by; }
    under(): unknown { return grand.under; }
  } };
});
const { hearHold, MENUS, nameOfHold, Pastimes, tellHold } = await import('../src/play/pastimes');
const { ASIDE, CALM, LINE } = await import('../src/play/darts');
const { PRESSES } = await import('../src/play/blackjack');
const { colourOf } = await import('../src/play/roulette');

class Body {
  hands: { busy: boolean } | null = null; x = 0; z = 0; floor = 0; yaw = 0; seat: Seat | null = null; hold: Hold | null = null; present = true; underWay = false; emoting: { what: string } | null = null; jumping: number | null = null; got = 0; steps: unknown[] = [];
  character: { name: string; radius: number; height: number; group: { position: Vector3 }; brow: number; thrower: Thrower; anchor(v: Vector3): Vector3; clear(v: Vector3): void };
  constructor(name: string) { this.character = { name, radius: 0.3, height: 1.7, group: { position: new Vector3() }, brow: 0.1, thrower: { shoulder: new Vector3(0.17, -0.3, 0), waist: 0.35, half: 0.045, long: 0.44, palm: 0.05, aside: 0, front: () => 0.12 }, anchor: (v) => v.set(0, 1.1, 0), clear() {} }; }
  interact(): void { this.got++; this.seat = null; }
  settle(): void { this.emoting = null; }
  stepTo(to: unknown): void { this.steps.push(to); }
  eyes(v: Vector3): void { v.set(this.x, 1.5, this.z); }
}
const seat = (x: number, z: number): Seat => ({ x, z, yaw: 0 }) as unknown as Seat;
const boardside = [0, 1].map((i) => seat(chessChair(i).x, chessChair(i).z)), stool = seat(STOOL.x, STOOL.z), chairs = [0, 1, 2, 3].map((i) => seat(chairAt(i).x, chairAt(i).z)), stools = STOOLS.map((s) => seat(s.x, s.z)), bench = seat(BANDITS[0].seat.x, BANDITS[0].seat.z), bench2 = seat(BANDITS[1].seat.x, BANDITS[1].seat.z), wing = seat(WING.x, WING.z);

class Cashier {
  signedIn = true; grown = true; away = false; coins = 100; may = 100; v = 1; counted: number[] = []; plays_: Play[] = []; rest: number | null = null;
  dealer = new Dealer(() => 5); croupier = new Croupier(() => 17); bandit = new Bandit(() => [0, 0, 0]); marker = new Marker(); mine = -1;
  laid: number[] = []; twin: Cashier | null = null;
  lays(coins: number): void { this.laid.push(coins); }
  counts(coins: number): void { this.counted.push(coins); }
  async plays(p: Play): Promise<{ coins: number; table: Seen } | null> {
    this.plays_.push(p);
    if (p.nth) return (this.twin ??= new Cashier()).plays({ game: p.game, what: p.what, at: p.at, spot: p.spot });
    if (this.away) return null;
    const { may } = this;
    if (p.game === 'slots') {
      const b = this.bandit, adult = this.grown || p.what === 'grown', was = JSON.stringify(b.state);
      if (p.what === 'grown') this.grown = true;
      if ((p.what === 'join' || p.what === 'grown') && adult && this.mine < 0) { b.ask(p.at, 'join'); this.mine = 0; b.state.sides[0]!.chips = may; }
      else if (p.what === 'leave') { this.mine = -1; b.ask(b.state.sides[0]?.who ?? -1, 'leave'); }
      else if (p.what === 'spin' && this.mine === 0) b.ask(b.state.sides[0]!.who, p.what as Pulls, p.spot);
      if (JSON.stringify(b.state) !== was) this.v++;
      return { coins: this.coins, table: { v: this.v, rest: null, mine: this.mine, grown: adult, may, state: structuredClone(b.state) } };
    }
    if (p.game === 'darts') {
      const k = this.marker, was = JSON.stringify(k.match);
      if (p.what === 'join' && this.mine < 0) { k.order(p.at, 'join'); this.mine = k.match.sides.findIndex((s) => s?.who === p.at); for (const s of k.match.sides) if (s) s.chips = may; }
      else if (p.what === 'leave') { this.mine = -1; k.order(p.at, 'leave'); }
      else if (p.what !== 'look') { const { x, y } = dartAt(p.spot); k.order(p.at, p.what as Order, x, y); }
      if (JSON.stringify(k.match) !== was) this.v++;
      return { coins: this.coins, table: { v: this.v, rest: null, mine: this.mine, grown: this.grown, may, state: structuredClone(k.match) } };
    }
    const { game, what, at, spot } = p, jack = game === 'blackjack', d = this.dealer, c = this.croupier, was = JSON.stringify([d.table, c.wheel]);
    if (what === 'grown') this.grown = true;
    if ((what === 'join' || what === 'grown') && this.grown && this.mine < 0 && at < 6) { if (jack) { d.seat([0, 1, 2, 3].map((i) => i === at)); this.mine = at; d.table.sides[at]!.chips = may; } else { c.ask(at, 'join'); this.mine = 0; c.wheel.sides[0]!.chips = may; } }
    else if (what === 'leave') { this.mine = -1; if (jack) d.seat([false, false, false, false]); else c.ask(at, 'leave'); }
    else if (what !== 'look' && this.mine >= 0) { if (jack) d.move(this.mine, what as Move); else c.ask(at, what as Asked, spot); }
    if (JSON.stringify([d.table, c.wheel]) !== was) this.v++;
    return { coins: this.coins, table: { v: this.v, rest: this.rest, mine: this.mine, grown: this.grown, may, state: structuredClone(jack ? d.table : c.wheel) } };
  }
}

function house(online = false, isHost = true) {
  const players = ['Fox', 'Owl', 'Cat'].map((n) => new Body(n)); players[1].x = 50; players[2].x = -50;
  const it = {
    bank: new Cashier(),
    players, me: players[0], up: false, menu: false, elsewhere: false, tended: true, look: 0, said: [] as string[], chooser: null as { name: string; note?: string; confirm: string; more?: { text: string }[] } | null, holding: [] as unknown[], offer: null as string | null, playing: false, gaming: false,
    noises: [] as string[], heard: [] as unknown[][], struck: [] as number[], late: [] as number[], opened: 0, off: 0, sent: [] as number[][], asked: [] as Dealt[], tables: [] as [Table, number | undefined][], bets: [] as number[][], wheels: [] as [Wheel, number | undefined][], orders: [] as number[][], matches: [] as [Match, number | undefined][], pulls: [] as number[][], slots: [] as [Slots, number | undefined, number][], heldKeys: new Set<string>(), spreads: [] as [Spread, number | undefined][], wants: [] as (Dish | number)[], locks: 0, unlocks: 0, keys: null as unknown as Fake, page: new Map<string, ((e: unknown) => void)[]>(),
    chain: 0, portions: 0, begged: 0, fed: [] as number[],
    session: { online, isHost, askFeed: () => { it.begged++; }, showFed: (by: number) => { it.fed.push(by); }, playNotes: (n: number[][]) => { it.sent.push(...n); }, tellDealt: (d: Dealt) => { it.asked.push(structuredClone(d)); }, showTable: (t: Table, to?: number) => { it.tables.push([structuredClone(t), to]); }, showSpread: (s: Spread, to?: number) => { it.spreads.push([structuredClone(s), to]); }, askBet: (what: number, spot: number) => { it.bets.push([what, spot]); }, showWheel: (w: Wheel, to?: number) => { it.wheels.push([structuredClone(w), to]); }, askDarts: (...o: number[]) => { it.orders.push(o); }, askPull: (...o: number[]) => { it.pulls.push(o); }, showSlots: (nth: number, m: Slots, to?: number) => { it.slots.push([structuredClone(m), to, nth]); }, showDarts: (m: Match, to?: number) => { it.matches.push([structuredClone(m), to]); }, askChess: () => {}, showChess: () => {}, askLay: (d: Dish) => { it.wants.push(d); }, askLift: (id: number) => { it.wants.push(id); } },
    input: { bindings: { primary: (a: string) => ({ interact: 'KeyE', use: 'KeyR', drop: 'KeyX', left: 'KeyA', right: 'KeyD', back: 'KeyS', forward: 'KeyW', jump: 'Space', view: 'KeyV', subtitles: 'KeyC' })[a] }, isHeld: (a: string) => it.heldKeys.has(a), alone: false, locked: true, taken: null as null | ((code: string, down: boolean, again: boolean) => boolean), lock: () => { it.locks++; }, unlock: () => { it.unlocks++; } },
    p: null as unknown as InstanceType<typeof Pastimes>,
    act: (...a: Action[]): boolean[] => a.map((x) => it.p.act(x, null)),
    go: (s: number, dt = 0.05): void => { for (let t = 0; t < s; t += dt) { vi.advanceTimersByTime(dt * 1000); it.p.update(dt); } },
  };
  const listen = (name: string, f: (e: unknown) => void): void => { it.page.set(name, [...(it.page.get(name) ?? []), f]); };
  vi.stubGlobal('addEventListener', listen);
  it.p = new Pastimes({
    bank: it.bank, canvas: { addEventListener: listen, style: {}, getBoundingClientRect: () => ({ left: 0, top: 0, width: 100, height: 100 }) }, scene: new Scene(), mats: {}, session: it.session, input: it.input, players, seats: [bench, bench2, stool, ...chairs, ...stools, wing, ...boardside], me: () => it.me, elsewhere: () => it.elsewhere, tended: () => it.tended, downstairs: () => !it.up && !it.menu, upstairs: () => it.up && !it.menu, paused: () => it.menu, lookYaw: () => it.look, near: () => true, coffee: { tick: () => {} }, games: { tank: { pull: (k: number) => { it.chain = k; }, sprinkle: () => { it.portions++; } }, }, nameOf: (i: number) => ['Fox', 'Owl', 'Cat'][i],
    hud: { currentLayout: 'qwerty', say: (t: string) => { it.said.push(t); }, setChooser: (c: never) => { it.chooser = c; }, setPlaying: (on: boolean) => { it.playing = on; }, setGaming: (on: boolean) => { it.gaming = on; }, setHolding: (...h: unknown[]) => { it.holding = h; }, setOffer: (t: string | null) => { it.offer = t; } },
    sounds: { noise: (n: string, ...how: unknown[]) => { it.noises.push(n); it.heard.push([n, ...how]); }, run: (...how: unknown[]) => { it.heard.push(how); }, openPiano: () => { it.opened++; }, note: (n: number, _hard: number, _at: unknown, late: number) => { it.struck.push(n); it.late.push(late); return { off: () => { it.off++; } }; } },
  } as never);
  it.keys = grand.made;
  return it;
}
type House = ReturnType<typeof house>;
let h: House;
beforeEach(() => { vi.useFakeTimers(); vi.stubGlobal('window', globalThis); h = house(); return () => { vi.useRealTimers(); vi.unstubAllGlobals(); }; });
const soon = async (x: House, s = 0.1): Promise<void> => { for (let t = 0; t < s; t += 0.05) { x.go(0.04); await vi.advanceTimersByTimeAsync(0); } }, does = async (x: House, ...a: Action[]): Promise<void> => { for (const one of a) { x.act(one); await soon(x); } };
const toBar = (x = h): void => { x.me.x = ARCH.x; x.me.z = COUNTERS.below.z + 0.6; };
const toCoffee = (): void => { h.up = true; h.me.x = COFFEE_BAR.x; h.me.z = COFFEE_BAR.z - 0.6; };
const toMiniBar = (): void => { h.up = true; h.me.floor = 3.4; h.me.x = COUNTERS.above.x + 1; h.me.z = COUNTERS.above.z; };
const glass = (more = {}): Hold => ({ what: 'glass', which: 0, left: 1, sip: null, toast: null, ...more });

describe('the bar', () => {
  it('serves only those who are at it, and says so', () => {
    expect(h.p.prompt(null)).toBeNull(); expect(h.act('interact')).toEqual([false]); expect(h.p.busy).toBe(false);
    toBar(); expect(h.p.prompt(null)!.text).toBe('Order a drink'); h.me.seat = stool; expect(h.p.prompt(null)).toBeNull(); expect(h.act('interact')).toEqual([false]);
    h.me.seat = null; h.up = true; expect(h.p.prompt(null)).toBeNull();
  });
  it('shows its drinks one after another, round and round, and never a coffee', () => {
    toBar(); h.act('interact'); expect(h.p.still).toBe(true); expect(h.p.facing).toBe(Math.PI);
    const names = MENUS.order.map(() => { const { name } = h.chooser!; h.act('right'); return name; });
    expect(names).toEqual(DRINKS.filter((d) => !d.hot).map((d) => d.name)); expect(h.chooser!.name).toBe(names[0]); h.act('left'); expect(h.chooser!.name).toBe(names.at(-1));
  });
  it('has nobody behind it at first, and is then mixed by themselves', () => {
    h.tended = false; toBar(); h.act('interact', 'right', 'interact'); expect(h.chooser).toBeNull(); h.go(0.5);
    const { which } = MENUS.order[1]; expect(h.me.hold).toMatchObject({ what: 'mix', which }); expect(h.p.busy).toBe(true);
    expect(h.act('forward', 'interact', 'mic', 'chat', 'pause')).toEqual([true, true, false, false, false]);
    h.go(12); expect(h.me.hold).toMatchObject({ what: 'glass', which, left: 1, sip: null, toast: null }); expect(h.p.busy).toBe(false); expect(h.noises.filter((n) => n === 'pour')).toHaveLength(1); expect(h.said[0]).toMatch(/^R to sip, .*X to put it down$/);
  });
  it('is served by the bartender: ordered, made, put before them and taken', () => {
    toBar(); h.act('interact', 'right', 'interact'); expect(h.chooser).toBeNull(); h.go(0.5);
    const { which } = MENUS.order[1]; expect(h.me.hold).toMatchObject({ what: 'order', which, has: false }); expect(h.p.busy).toBe(true); expect(h.p.still).toBe(true); expect(nameOfHold(h.me.hold)).toBe('');
    expect(h.act('forward', 'interact', 'mic', 'chat', 'pause')).toEqual([true, true, false, false, false]);
    h.go(12); expect(h.me.hold).toMatchObject({ what: 'glass', which, left: 1, sip: null, toast: null }); expect(h.p.busy).toBe(false); expect(h.noises.filter((n) => n === 'pour')).toHaveLength(1); expect(h.said[0]).toMatch(/^R to sip, .*X to put it down$/);
  });
  it('lets them take back an order with Space until the glass is on the counter', () => {
    toBar(); h.act('interact', 'interact'); h.go(2); h.act('jump'); expect([h.me.hold, h.p.busy]).toEqual([null, false]); h.go(9); expect(h.me.hold).toBeNull();
    h.act('interact', 'interact'); h.go(courseOf(MENUS.order[0].which).laid + 0.1); h.act('jump'); expect(h.me.hold).toMatchObject({ what: 'order' }); h.go(3); expect(h.me.hold).toMatchObject({ what: 'glass' });
  });
  it('makes them wait their turn, says so once, and serves them when the other has theirs', () => {
    toBar(); h.players[1].x = ARCH.x; h.players[1].hold = { what: 'order', which: 1, t: 0.5, reach: 0, at: new Vector3(), has: false }; h.act('interact', 'interact'); h.go(4);
    expect(h.me.hold).toMatchObject({ what: 'order', t: 0 }); expect(h.said.filter((s) => s.includes('in a moment'))).toHaveLength(1); expect(h.players[1].hold).toMatchObject({ what: 'order' }); expect((h.players[1].hold as { t: number }).t).toBeGreaterThan(4);
    h.players[1].hold = glass(); h.go(8); expect(h.me.hold).toMatchObject({ what: 'glass' });
  });
  it('does not keep them waiting for ever for somebody whose page has stopped', () => { toBar(); h.act('interact', 'interact'); for (let i = 0; i < 24; i++) { h.players[1].hold = { what: 'order', which: 1, t: 3, reach: 0, at: new Vector3(), has: false }; h.go(1); } expect(h.me.hold).toMatchObject({ what: 'glass' }); });
  it('steps them up to the counter between the stools, and leaves those on a stool where they are', () => {
    toBar(); h.me.x += 0.9; h.act('interact'); const [to] = h.me.steps as { x: number; z: number }[]; for (const s of BAR_STOOLS) expect(Math.abs(to.x - s.x)).toBeGreaterThan(0.17 + 0.3); expect(to.z - 0.3).toBeGreaterThan(COUNTERS.below.z + BAR.d); h.act('jump'); h.me.steps = []; h.me.seat = seat(BAR_STOOLS[0].x, BAR_STOOLS[0].z); h.act('interact'); expect(h.chooser!.confirm).toBe('Order'); expect(h.me.steps).toEqual([]);
  });
  it('is left with the space bar only: S is for walking', () => { toBar(); h.act('interact'); expect(h.act('back')).toEqual([true]); expect(h.p.busy).toBe(true); h.act('jump'); expect(h.p.busy).toBe(false); });
  it('lets them step away with nothing', () => { toBar(); h.act('interact', 'jump'); h.go(1); expect([h.chooser, h.me.hold, h.p.busy]).toEqual([null, null, false]); });
  it('waits to mix until they have walked up to it', () => { toCoffee(); h.act('interact'); h.act('interact'); h.me.underWay = true; h.go(2); expect(h.me.hold).toBeNull(); h.me.underWay = false; h.go(0.2); expect(h.me.hold!.what).toBe('mix'); expect(h.me.steps).toHaveLength(1); });
});

describe('the view over the bar', () => {
  it('has the bartender, the counter and the guest in it, from the middle side, before and while it is served', () => {
    for (const aside of [-0.8, 0, 0.8]) {
      toBar(); h.me.hold = null; h.me.x = ARCH.x + aside; h.me.z = COUNTERS.below.z + 0.8; h.act('interact'); const from = new Vector3(), at = new Vector3(), later = new Vector3(); h.p.shot(from, at);
      expect(from.z).toBeGreaterThan(h.me.z + 0.3); expect(at.z).toBeLessThan(COUNTERS.below.z + BAR.d); expect(Math.abs(from.x - h.me.x)).toBeGreaterThan(0.8); expect(from.x).toBeLessThan(GROUND_FLOOR.x1 - 0.3); expect(from.y).toBeGreaterThan(1.5);
      h.act('interact'); h.go(1); h.p.shot(later, at); expect(later.distanceTo(from)).toBeLessThan(0.01); h.go(12);
    }
  });
});

describe('a draught beer', () => {
  it('is drawn by the otter at the tap of the bar below, where everybody hears it', () => {
    toBar(); h.act('interact'); while (h.chooser!.name !== 'Draught Beer') h.act('right'); h.act('interact'); h.go(COME - 0.2); expect(taps.shown[0]).toBeNull();
    h.go(1.5); expect(taps.shown[0]).toBeGreaterThan(PINT.run); expect(taps.shown[1]).toBeNull(); h.go(7); expect(taps.shown[0]).toBeNull();
    expect(h.me.hold).toMatchObject({ what: 'glass', which: DRINKS.findIndex((d) => d.draught), left: 1 }); const poured = h.heard.filter(([n]) => n === 'pour'); expect(poured).toHaveLength(2); expect((poured[0][1] as { x: number }).x).toBeCloseTo(TAPS.below.x);
  });
});

describe('the mini bar upstairs', () => {
  it('serves those who stand at it, and nobody across the room or below it', () => {
    toMiniBar(); expect(h.p.prompt(null)!.text).toBe('Order a drink'); expect(h.p.prompt(null)!.at.y).toBeGreaterThan(4);
    h.up = false; h.me.floor = 0; expect(h.p.prompt(null)?.text).not.toBe('Order a drink'); toMiniBar(); h.me.x += 1.5; expect(h.p.prompt(null)).toBeNull(); toMiniBar(); h.me.z -= 1.5; expect(h.p.prompt(null)).toBeNull();
  });
  it('has the same drinks as the bar below, mixed the same way', () => {
    toMiniBar(); h.act('interact'); const names = MENUS.order.map(() => { const { name } = h.chooser!; h.act('right'); return name; }); expect(names).toEqual(DRINKS.filter((d) => !d.hot).map((d) => d.name));
    h.act('right', 'interact'); h.go(12); expect(h.me.hold).toMatchObject({ what: 'glass', which: MENUS.order[1].which, left: 1 }); expect(h.noises.filter((n) => n === 'pour')).toHaveLength(1);
  });
  it('pours a beer at its tap: the guest steps up to it, pulls it, and has a full mug', () => {
    toMiniBar(); h.act('interact'); while (h.chooser!.name !== 'Draught Beer') h.act('right'); h.me.steps = []; h.act('interact');
    const [to] = h.me.steps as { x: number; z: number; yaw: number }[]; expect(to.z).toBeCloseTo(TAPS.above.z); expect(to.x).toBeGreaterThan(COUNTERS.above.x + 0.5 + h.me.character.radius); expect(Math.sin(to.yaw)).toBeCloseTo(-1);
    h.go(1.5); expect(taps.shown[1]).toBeGreaterThan(PINT.run); expect(taps.shown[0]).toBeNull(); h.go(PINT.done); expect(taps.shown[1]).toBeNull();
    expect(h.me.hold).toMatchObject({ what: 'glass', which: DRINKS.findIndex((d) => d.draught), left: 1 }); expect(h.noises.filter((n) => n === 'pour')).toHaveLength(2);
  });
  it('turns them to its wall and shows them from behind it', () => {
    toMiniBar(); h.act('interact'); expect(Math.sin(h.p.facing!)).toBeCloseTo(-1); const [to] = h.me.steps as { x: number; z: number; yaw: number }[]; expect(to.x).toBeCloseTo(COUNTERS.above.x + 1.02); expect(to.z).toBeCloseTo(COUNTERS.above.z); expect(Math.sin(to.yaw)).toBeCloseTo(-1);
    const from = new Vector3(), at = new Vector3(); expect(h.p.shot(from, at)).toBe(true); expect(from.x).toBeLessThan(h.me.x - 0.15); expect(from.x).toBeGreaterThan(COUNTERS.above.x + 0.2); expect(from.y).toBeGreaterThan(4); expect(from.distanceTo(at)).toBeLessThan(1.5);
  });
  it('takes them where they stand along the counter, but no further than its ends', () => {
    const { x, z, half } = COUNTERS.above;
    for (const [off, to] of [[0.2, 0.2], [-0.2, -0.2], [0.6, half], [-0.6, -half]]) { toMiniBar(); h.me.z = z + off; h.me.steps = []; const { at } = h.p.prompt(null)!; expect(at.x).toBeCloseTo(x + 0.42); expect(at.z).toBeCloseTo(z + to); h.act('interact'); expect((h.me.steps[0] as { z: number }).z).toBeCloseTo(z + to); h.act('jump'); }
  });
  it('is seen from the side and near', () => {
    const from = new Vector3(), at = new Vector3(), side = Math.sqrt(1.2 - 0.65 ** 2);
    toMiniBar(); h.me.z += 0.2; h.act('interact'); h.p.shot(from, at);
    expect(from.x).toBeCloseTo(h.me.x - 0.65); expect(from.y).toBeCloseTo(4.744); expect(from.z).toBeCloseTo(h.me.z + side); expect(at.x).toBeCloseTo(h.me.x - 0.12); expect(at.y).toBeCloseTo(4.488); expect(at.z).toBeCloseTo(h.me.z + 0.04); h.act('jump');
  });
});

describe('a glass in the hand', () => {
  it('is drunk in so many sips, one at a time, and then empty', () => {
    h.me.hold = glass();
    for (let i = 1; i <= SIPS; i++) { h.act('use'); h.go(0.1); h.act('use', 'toast'); expect(h.me.hold).toMatchObject({ toast: null }); expect((h.me.hold as { sip: number }).sip).toBeGreaterThan(0.05); h.go(SIP + 0.2); expect(h.me.hold).toMatchObject({ sip: null }); expect((h.me.hold as { left: number }).left).toBeCloseTo(1 - i / SIPS, 5); }
    h.act('use'); expect(h.said.at(-1)).toContain('empty'); expect(h.me.hold).toMatchObject({ sip: null });
  });
  it('is raised, and rings against another raised beside it, once', () => {
    h.act('toast'); expect(h.said.at(-1)).toContain('Get a drink'); h.me.hold = glass(); h.players[1].hold = glass({ toast: 0 }); h.act('toast'); h.go(4);
    expect(h.noises.filter((n) => n === 'clink')).toHaveLength(1); expect(h.me.hold).toMatchObject({ toast: null });
    h.noises.length = 0; h.players[1].hold = null; h.act('toast'); h.go(4); expect(h.noises).toEqual([]);
  });
  it('is put down, and not twice', () => { h.me.hold = glass(); expect(h.act('drop', 'drop')).toEqual([true, false]); expect(h.me.hold).toBeNull(); });
  it('goes along when they become another guest', () => { h.me.hold = glass(); h.go(0.05); h.me = h.players[1]; h.go(0.05); expect(h.players[1].hold!.what).toBe('glass'); expect(h.players[0].hold).toBeNull(); });
});

describe('food', () => {
  it('is taken from the cart, eaten bite by bite, and then gone', () => {
    h.up = true; h.me.x = POPCORN.x; h.me.z = POPCORN.z - 0.6; expect(h.p.prompt(null)!.text).toContain('Popcorn'); h.act('interact', 'interact');
    const { which } = MENUS.cart[0]; expect(h.me.hold).toEqual({ what: 'snack', which, left: 1, bite: null }); let bites = 0;
    while (h.me.hold && bites < 99) { h.act('use'); h.go(5); bites++; } expect(bites).toBe(TREATS[which].bites); expect(h.said.at(-1)).toBe('That was the last of it'); expect(h.noises.filter((n) => n === 'crunch')).toHaveLength(bites);
  });
  it('and coffee are made at the coffee bar, which has no wine', () => { toCoffee(); expect(h.p.prompt(null)!.text).toBe('Coffee and cakes'); h.act('interact'); expect(h.chooser!.confirm).toBe('Make it'); expect(MENUS.coffee.every((d) => (d.what === 'drink' ? DRINKS[d.which].hot : TREATS[d.which].from === 'coffee'))).toBe(true); h.act('interact'); h.go(12); expect(h.me.hold).toMatchObject({ what: 'glass' }); expect(h.holding[1]).toBe('cup'); });
});

describe('a book', () => {
  it('is taken, read page by page, shut, opened again and put back', () => {
    h.me.x = SHELVES.x + 0.5; h.me.z = SHELVES.z; expect(h.p.prompt(null)!.text).toBe('Take a book'); h.act('interact', 'right', 'interact');
    expect(h.me.hold).toEqual({ what: 'book', which: 1 % BOOKS.length }); expect(h.p.eyes).toBe(true); expect(h.chooser!.name).toBe('1 of 3');
    h.act('left'); expect(h.chooser!.name).toBe('1 of 3'); h.act('right', 'right', 'right'); expect(h.chooser!.name).toBe('3 of 3'); expect(h.noises.filter((n) => n === 'page')).toHaveLength(2);
    h.act('jump'); expect(h.p.eyes).toBe(false); expect(h.me.hold!.what).toBe('book'); h.act('use'); expect(h.p.eyes).toBe(true); h.act('drop'); expect([h.me.hold, h.p.busy]).toEqual([null, false]);
  });
  const book: Hold = { what: 'book', which: 0 }, kept = (x = h): boolean => { x.go(0.1); return x.me.hold?.what === 'book'; };
  it('stays in the hands of whoever reads, walks, sits or gives it', () => {
    h.me.hold = book; expect(kept()).toBe(true); h.me.x = 3; expect(kept()).toBe(true); h.me.seat = wing; expect(kept()).toBe(true); h.act('use'); expect(h.p.eyes).toBe(true); expect(kept()).toBe(true); h.act('jump'); expect(kept()).toBe(true);
    h.me.seat = null; h.players[1].x = h.me.x; h.players[1].z = -1; h.p.give(); expect(h.p.saying.o).toBeDefined(); expect(kept()).toBe(true);
  });
  it('is put away at every game, the desk and the piano', () => {
    for (const at of [chairs[2], stools[0], bench, boardside[0], stool]) { h = house(); h.me.hold = book; h.me.seat = at; h.me.x = at.x; h.me.z = at.z; expect(kept()).toBe(false); }
    for (const at of [LINE, BEFORE_DESK]) { h = house(); h.me.hold = book; h.me.x = at.x; h.me.z = at.z; h.act('interact'); expect([kept(), h.p.atCards]).toEqual([false, true]); }
  });
  it('is put away for a drink, a snack, a dance, a jump, and whatever the house has them do outside of this', () => {
    h.me.hold = book; toBar(); h.act('interact'); expect(kept()).toBe(false); h = house(); h.me.hold = book; toCoffee(); h.act('interact'); expect(kept()).toBe(false);
    h = house(); h.me.hold = book; h.me.emoting = { what: 'dance' }; expect(kept()).toBe(false); h = house(); h.me.hold = book; h.me.jumping = 0; expect(kept()).toBe(false); h = house(); h.me.hold = book; h.elsewhere = true; expect(kept()).toBe(false);
  });
  it('leaves E to the spider for whoever stands at her counter, though the shelf is in reach', () => {
    h.me.x = SHOP.stand.x; h.me.z = SHOP.stand.z; expect(h.p.prompt(null)).toBeNull(); expect(h.act('interact')).toEqual([false]); expect(h.p.busy).toBe(false);
    h.me.z = SHOP.near - 0.05; expect(h.p.prompt(null)!.text).toBe('Take a book');
  });
  it('ends the dance of whoever takes one', () => { h.me.emoting = { what: 'dance' }; h.me.x = SHELVES.x + 0.5; h.me.z = SHELVES.z; h.act('interact', 'interact'); expect(kept()).toBe(true); expect(h.me.emoting).toBeNull(); });
  it('is not offered to somebody whose hands are wanted, though a glass is, and a glass stays through all of it', () => {
    h.players[1].x = 0; h.players[1].z = -1; h.me.emoting = { what: 'dance' }; h.players[1].hold = book; h.p.hearGiving(1, [0, 7]); h.p.give(); expect(h.me.hold).toBeNull(); h.players[1].hold = glass(); h.p.give(); expect(h.me.hold!.what).toBe('glass'); h.go(0.2); expect(h.me.hold!.what).toBe('glass');
  });
});

describe('giving', () => {
  const beside = (i: number, x: number, z: number): void => { h.players[i].x = x; h.players[i].z = z; };
  it('needs something to give and somebody near to take it', () => {
    h.p.give(); expect(h.said.at(-1)).toContain('nothing to give'); h.me.hold = glass(); h.p.give(); expect(h.said.at(-1)).toContain('Stand next to somebody'); expect(h.p.saying).toEqual({});
    beside(1, 0, 1); h.players[1].present = false; h.p.give(); expect(h.p.saying).toEqual({}); h.players[1].present = true; h.players[1].floor = 3; h.p.give(); expect(h.p.saying).toEqual({});
  });
  it('is to the one they look at, not the one behind', () => { h.me.hold = glass(); beside(1, 0, 1); beside(2, 0, -1); h.p.give(); expect(h.p.saying.o![0]).toBe(2); h.p.give(); h.look = Math.PI; h.p.give(); expect(h.p.saying.o![0]).toBe(1); });
  it('takes the thing out of their hand only when it is accepted', () => {
    for (const yes of [0, 1]) { h.me.hold = glass(); beside(1, 0, -1); h.p.give(); h.go(0.05); expect(h.me.hold).toMatchObject({ out: true }); const [, n] = h.p.saying.o!; h.p.hearGiving(1, undefined, [0, n, yes]); expect(h.said.at(-1)).toContain(yes ? 'took it' : 'said no'); if (yes) expect(h.me.hold).toBeNull(); else expect(h.me.hold).not.toBeNull(); h.go(0.05); }
  });
  it('ends when they walk away or nobody takes it', () => {
    h.me.hold = glass(); beside(1, 0, -1); h.p.give(); beside(1, 0, -9); h.go(0.05); expect(h.p.saying.o).toBeUndefined(); expect(h.me.hold).not.toMatchObject({ out: true });
    beside(1, 0, -1); h.p.give(); h.go(STANDS + 0.5); expect(h.said.at(-1)).toBe('Nobody took it'); expect(h.p.saying.o).toBeUndefined();
  });
  it('is taken with the same key, as full as it was, or turned down', () => {
    beside(1, 0, -1); h.players[1].hold = glass({ left: 0.5 }); h.p.hearGiving(1, [0, 7]); h.go(0.05); expect(h.said.at(-1)).toMatch(/^Owl is holding out/); h.p.give();
    expect(h.me.hold).toMatchObject({ what: 'glass', left: 0.5, sip: null, out: false }); expect(h.p.saying.k).toEqual([1, 7, 1]);
    h.me.hold = null; h.p.hearGiving(1, [0, 8]); expect(h.act('drop')).toEqual([true]); expect(h.me.hold).toBeNull(); expect(h.p.saying.k).toEqual([1, 8, 0]);
    h.p.hearGiving(1, [2, 9]); h.said.length = 0; h.go(0.1); expect(h.said).toEqual([]);
  });
});

describe('the piano', () => {
  const [key, n] = [...NOTE_OF][0];
  beforeEach(() => { h.me.seat = stool; h.go(0.05); });
  it('is played by whoever sits at it, with the mouse free, until they get up', () => {
    expect(h.p.mouse).toBe(true); expect(h.playing).toBe(true); expect(h.unlocks).toBe(1); expect(h.me.hold!.what).toBe('piano'); expect(h.act('drop')).toEqual([false]);
    h.input.taken!('Escape', true, false); expect([h.me.seat, h.me.hold, h.playing, h.p.busy, h.locks]).toEqual([null, null, false, false, 1]);
  });
  it('sounds a note from press to release, once however long it is held, and lets the others hear it', () => {
    const { taken } = h.input; expect([taken!(key, true, false), taken!(key, true, true)]).toEqual([true, true]); expect(h.struck).toEqual([n]); expect([...h.keys.lit]).toEqual([n]);
    taken!(key, false, false); expect(h.off).toBe(1); expect(h.keys.lit.size).toBe(0); h.go(0.1); expect(h.sent.map(([a, hard]) => [a, hard > 0])).toEqual([[n, true], [n, false]]); h.go(0.2); expect(h.sent).toHaveLength(2);
  });
  it('is silent once they have left, and gives the keys back', () => { h.input.taken!(key, true, false); h.me.seat = null; h.go(0.05); expect(h.off).toBe(1); expect(h.input.taken!(key, true, false)).toBe(false); });
  const taps = (...codes: string[]): void => { for (const c of codes) { h.input.taken!(c, true, false); h.input.taken!(c, false, false); } };
  const arrives = async (i: number): Promise<void> => { h.p['playTune'](i); vi.useRealTimers(); await vi.dynamicImportSettled(); await new Promise((r) => setTimeout(r, 20)); vi.useFakeTimers(); };
  it('takes every key for itself but the browser\'s own F keys, and gives them back', () => {
    expect(h.input.alone).toBe(true); expect(h.keys.shown).toBe(true); for (const c of ['Enter', 'KeyF', 'KeyA', 'Space', 'Tab', 'Backquote']) expect(h.input.taken!(c, true, false), c).toBe(true);
    expect(h.input.taken!('F5', true, false)).toBe(false); taps('Escape', 'Escape'); expect(h.input.alone).toBe(false); expect(h.keys.shown).toBe(false);
  });
  it('is only sat at in the house, not in the menu', () => { h.up = true; h.go(0.05); expect([h.p.mouse, h.input.alone]).toEqual([false, false]); h.up = false; h.go(0.05); expect(h.p.mouse).toBe(true); });
  it('moves its keys an octave down or up, two at the most, and lets go of what was held', () => {
    h.input.taken!(key, true, false); taps('ArrowRight'); expect(h.keys.lit.size).toBe(0); taps(key); expect(h.struck.at(-1)).toBe(n + 12); taps('ArrowRight', 'ArrowRight', key); expect([h.struck.at(-1), h.keys.octave]).toEqual([n + 24, 2]);
    taps('ArrowLeft', 'ArrowLeft', 'ArrowLeft', 'ArrowLeft', 'ArrowLeft', key); expect([h.struck.at(-1), h.keys.octave]).toEqual([n - 24, -2]);
  });
  it('lets notes ring for as long as the pedal is down', () => {
    h.input.taken!('Space', true, false); taps(key); expect([h.off, h.keys.lit.size]).toEqual([0, 0]); h.input.taken!('Space', false, false); expect(h.off).toBe(1);
    h.input.taken!('Space', true, false); taps(key); h.input.taken!(key, true, false); const off = h.off; h.input.taken!('Space', false, false); expect(h.off).toBe(off); h.input.taken!(key, false, false); expect(h.off).toBe(off + 1);
  });
  it('goes quiet when the window loses the keyboard', () => { h.input.taken!('Space', true, false); h.input.taken!(key, true, false); for (const f of h.page.get('blur')!) f({}); expect([h.off, h.keys.lit.size]).toEqual([1, 0]); });
  it('opens its songbook, turns through it round and round, and plays what is chosen', () => {
    taps('Tab'); expect(h.keys.book).toEqual([true, 0]); taps('ArrowUp'); expect(h.keys.book).toEqual([true, SONGS.length - 1]); taps('ArrowDown', 'ArrowDown'); expect(h.keys.book).toEqual([true, 1]);
    taps('Escape'); expect(h.keys.book[0]).toBe(false); expect(h.me.seat).toBe(stool); taps('Tab', 'Enter'); expect(h.keys.book[0]).toBe(false); expect(h.keys.songs.at(-1)).toBe(1); taps('Enter'); expect(h.keys.songs.at(-1)).toBe(-1); taps('Escape'); expect(h.me.seat).toBeNull();
  });
  it('plays a song until a key is touched, or it is chosen again, and to its end', async () => {
    const short = SONGS.findIndex((s) => s.id === 'ode-to-joy'), other = SONGS.findIndex((s) => s.id === 'minuet-in-g');
    await arrives(short); h.go(3); expect(h.struck.length).toBeGreaterThan(2); h.p['playTune'](short); expect(h.keys.lit.size).toBe(0); const had = h.struck.length; h.go(3); expect(h.struck).toHaveLength(had);
    await arrives(other); h.go(2); h.input.taken!(key, true, false); const then = h.struck.length; expect([...h.keys.lit]).toEqual([n]); h.go(3); expect(h.struck).toHaveLength(then); h.input.taken!(key, false, false);
    await arrives(short); h.go(SONGS[short].seconds + 2); expect(h.keys.songs.at(-1)).toBe(-1); expect(h.keys.lit.size).toBe(0);
  });
  it('strikes a song\'s notes on the beat, not on the frame, and tells the others all of them', async () => {
    const i = SONGS.findIndex((s) => s.id === 'ode-to-joy'); await arrives(i); h.sent.length = 0; h.struck.length = 0; h.late.length = 0; h.go(8);
    expect(h.late.every((l) => l >= 0 && l < 0.051)).toBe(true); expect(h.late.some((l) => l > 0)).toBe(true); expect(h.sent.filter(([, hard]) => hard > 0)).toHaveLength(h.struck.length);
  });
  it('is played with the mouse too, sliding from key to key, and its book is turned by a click', () => {
    const mouse = (name: string, on: unknown): void => { grand.under = on; for (const f of h.page.get(name)!) f({ target: null, clientX: 5, clientY: 5 }); };
    h.p.place3d(new PerspectiveCamera(), 0.05);
    const click = (on: unknown): void => { grand.under = on; for (const f of h.page.get('pointerdown')!) f({ target: (h.p as unknown as { h: { canvas: unknown } }).h.canvas, clientX: 5, clientY: 5 }); };
    click({ note: 64 }); expect([...h.keys.lit]).toEqual([64]); mouse('pointermove', { note: 65 }); expect([...h.keys.lit]).toEqual([65]); mouse('pointerup', null); expect(h.keys.lit.size).toBe(0);
    mouse('pointermove', { note: 65 }); expect(h.keys.lit.size).toBe(0); click({ key: 'Tab' }); expect(h.keys.book[0]).toBe(true); click({ song: 3 }); expect(h.keys.songs.at(-1)).toBe(3); grand.under = null;
  });
  it('shows their own hands on the keys, or all of them from beside it, and a song starts with the second', async () => {
    const from = new Vector3(), at = new Vector3(), close = (): boolean => { h.p.shot(from, at); expect(h.p.eyes).toBe(from.z < STOOL.z); return h.p.eyes; };
    expect(close()).toBe(true); taps('ArrowDown'); expect(close()).toBe(false); expect(from.distanceTo(new Vector3(STOOL.x, 1, STOOL.z))).toBeGreaterThan(1.2); taps(key); expect(close()).toBe(false); taps('ArrowUp'); expect(close()).toBe(true);
    await arrives(1); expect(close()).toBe(false); expect(h.p.step(-1)).toBe(true); expect(close()).toBe(true); expect(h.p.step(0)).toBe(true); expect(close()).toBe(true); h.p.step(1); expect(close()).toBe(false);
    taps('Tab'); expect(close()).toBe(true); taps('Tab', 'Enter'); expect(close()).toBe(true); h.me.seat = null; h.go(0.05); expect(h.p.step(1)).toBe(false);
  });
  it('is seen from above the collar of a tall guest', () => { const from = new Vector3(), at = new Vector3(); h.p.shot(from, at); const { y, z } = from; h.me.character.anchor = (v) => v.set(0, 1.5, 0); h.me.character.brow = 0.24; h.p.shot(from, at); expect(from.y).toBeGreaterThan(y); expect(from.z).toBeLessThan(z); });
  it('is got ready as they come near', () => { const x = house(); x.me.x = STOOL.x + 9; x.go(0.05); expect(x.opened).toBe(0); x.me.x = STOOL.x + 1; x.me.z = STOOL.z; x.go(0.05); expect(x.opened).toBe(1); });
  it('is heard from the others too, a little late and in order', () => { h.p.hearNotes(1, [[60, 1, 0], [64, 1, 200], [60, 0, 300]]); expect(h.struck).toEqual([]); vi.advanceTimersByTime(100); expect(h.struck).toEqual([60]); vi.advanceTimersByTime(400); expect(h.struck).toEqual([60, 64]); expect(h.off).toBe(1); h.p.hearNotes(9, [[60, 1, 0]]); });
});

describe('the blackjack table', () => {
  const sit = (x: House, i = 2): void => { x.me.seat = chairs[i]; x.go(0.05); };
  const last = (x: House): Table => x.tables.at(-1)![0];
  const dealt = (x: House): Table => x.bank.dealer.table, sat = async (x: House): Promise<void> => { sit(x); await soon(x); };
  it('deals to whoever sits down alone, and is played by the keys on its plates', async () => {
    await sat(h); expect([h.p.eyes, h.p.atCards, h.gaming, h.chooser]).toEqual([true, true, true, null]);
    expect(view.made.said!.head).toBe('Press E to play'); expect(view.made.plates.map((p) => [p!.keys.join(), p!.says, p!.lit])).toEqual([['E', 'Play', true], ['A,D', 'Bet 1', true], ['Space', 'Get up', true]]);
    await does(h, 'interact'); expect(dealt(h).hand).toBe(1); expect(dealt(h).sides[2]!.cards).toHaveLength(2); expect(last(h).hand).toBe(0);
    for (let i = 0; i < 9 && dealt(h).turn === 2; i++) { expect(view.made.said!.lines[0]).toMatch(/^Press [ERC]$/); expect(view.made.plates[1]).toMatchObject({ keys: ['R'], says: 'Stop', lit: true }); expect(view.made.plates.filter((p) => p?.best).map((p) => `Press ${p!.keys[0]}`)).toEqual([view.made.said!.lines[0]]); await does(h, 'use'); }
    expect(dealt(h).sides[2]!.won).not.toBeNull(); h.act('jump'); expect(h.me.got).toBe(1); h.go(0.05); expect([h.p.busy, h.gaming, view.made.said]).toEqual([false, false, null]);
  });
  it('changes the bet with left and right, but not below one or above what they have', async () => {
    await sat(h); await does(h, 'left'); expect(dealt(h).sides[2]!.stake).toBe(1); await does(h, 'right', 'right', 'right', 'right', 'right'); expect(dealt(h).sides[2]!.stake).toBe(50); expect(view.made.plates[1]!.says).toBe('Bet 50'); await does(h, 'interact'); expect(dealt(h).sides[2]!.bet).toBe(50);
  });
  it('puts the help card away with the key every table uses, and does nothing while the cards are still flying', async () => {
    await sat(h); h.act('view'); expect(view.made.folded).toBe(1); view.made.settling = true; await does(h, 'interact'); expect(dealt(h).hand).toBe(0); view.made.settling = false; await does(h, 'interact'); expect(dealt(h).hand).toBe(1);
  });
  it('does with a click what the plate says, and frees the mouse for it', async () => {
    const click = async (plate: number, button = 0): Promise<void> => { view.made.plate = plate; const c = (h.p as unknown as { h: { canvas: unknown } }).h.canvas; h.p.place3d(new PerspectiveCamera(), 0.05); for (const f of h.page.get('pointerdown')!) f({ target: c, pointerType: 'mouse', button, clientX: 0, clientY: 0 }); await soon(h); }, stake = (): number => dealt(h).sides[2]!.stake;
    await sat(h); expect(h.p.mouse).toBe(true); await click(-1); expect(dealt(h).hand).toBe(0); await click(1); expect(stake()).toBe(5); await click(1, 2); expect(stake()).toBe(1); const seen: number[] = []; for (let i = 0; i < 9; i++) { await click(1); seen.push(stake()); } expect(seen).toEqual([5, 10, 20, 50, 20, 10, 5, 1, 5]); await click(0); expect(dealt(h).hand).toBe(1);
    while (dealt(h).turn === 2) await click(PRESSES[0].indexOf('use')); expect(dealt(h).sides[2]!.won).not.toBeNull(); await click(PRESSES[1].indexOf('jump')); expect(h.me.got).toBe(1);
  });
  it('is never dealt by the host, who only knows who sits there', () => {
    h = house(true, true); h.players[1].seat = chairs[3]; h.go(0.05); h.tables.length = 0; h.p.hearDealt({ v: 9, rest: null, table: { ...emptyTable(), hand: 3 } }); h.go(0.05); expect(h.tables).toEqual([]);
    h.p.arrived(2); expect(h.tables.at(-1)![1]).toBe(2); h.players[1].present = false; h.go(0.05); expect(last(h).sides).toEqual([null, null, null, null]);
  });
  it('keeps its chairs when the host changes', () => {
    h = house(true, false); h.players[1].seat = chairs[0]; h.p.hearTable({ ...emptyTable(), look: 7, sides: [newSide(), null, null, null] }); h.go(0.05); h.session.isHost = true; h.players[2].seat = chairs[1]; h.go(0.05); expect(last(h)).toMatchObject({ look: 7, sides: [{ bet: 0 }, { bet: 0 }, null, null] });
  });
  it('shows their hands on it, moving when they play', async () => {
    h = house(true, true); h.players[1].seat = chairs[0]; expect(h.p.bodiless).toBe(false); await sat(h); expect([h.me.hands!.busy, h.players[1].hands!.busy, h.players[2].hands]).toEqual([false, false, null]);
    h.act('interact'); await vi.advanceTimersByTimeAsync(0); h.go(0.05); expect(h.me.hands!.busy).toBe(true); h.go(2); expect(h.me.hands!.busy).toBe(false);
    h.me.seat = null; h.go(0.05); expect(h.me.hands).toBeNull();
  });
  it('has its rules lying on it, for whoever stands by', () => {
    h.me.x = BOOKLET.x; h.me.z = BOOKLET.z + 0.6; expect(h.p.prompt(null)!.text).toBe('Read how to play'); h.act('interact'); expect(h.me.hold).toEqual({ what: 'book', which: BOOKS.findIndex((b) => b.title === 'How to Play Blackjack') }); expect(h.p.still).toBe(true);
  });
});

describe('the roulette table', () => {
  const sit = (x: House, i = 0): void => { x.me.x = STOOLS[i].x; x.me.z = STOOLS[i].z; x.me.seat = stools[i]; x.go(0.05); };
  const last = (x: House): Wheel => x.wheels.at(-1)![0];
  const spun = (x: House): Wheel => x.bank.croupier.wheel, sat = async (x: House): Promise<void> => { sit(x); await soon(x); };
  it('takes its place at the wheel by itself, frees the mouse, and bets with the keys', async () => {
    await sat(h); expect([h.p.atCards, h.p.mouse, h.p.still, h.unlocks]).toEqual([true, true, false, 1]); expect(last(h).sides[0]!.who).toBe(0); expect(SPOTS[rim.made.cursor].says).toBe('Red'); rim.made.cursor = SPOTS.findIndex((s) => s.kind === 'number' && s.covers[0] === 17);
    await does(h, 'interact', 'interact'); expect(rim.made.said!.lines[0]).toBe('You bet 5 to win 180'); await does(h, 'right', 'interact'); expect(staked(spun(h).sides[0]!.bets)).toBe(6); await does(h, 'drop'); expect(staked(spun(h).sides[0]!.bets)).toBe(5); expect(last(h).sides[0]!.bets).toEqual([]); expect(SPOTS[rim.made.cursor].covers).toEqual([17, 20]); expect(rim.made.said!.head).toBe('17 or 20'); h.act('view'); expect(rim.made.folded).toBe(1);
    await does(h, 'use'); expect(spun(h).rolling).toBe(true); expect(rim.made.said!.head).toBe('Watch the ball'); h.bank.croupier.tick(ROLL); h.bank.v++; await soon(h, 21); expect(spun(h).sides[0]!.won).not.toBeNull(); expect(rim.made.said!.lines[0]).toMatch(/red|black|Zero/);
    await does(h, 'left'); expect(rim.made.said!.head).toBe('17, black'); await does(h, 'use'); expect(staked(spun(h).sides[0]!.bets)).toBe(5); h.act('jump'); h.go(0.05); expect([h.me.seat, h.p.busy, h.p.mouse, h.locks]).toEqual([null, false, false, 1]); expect(last(h).sides[0]).toBeNull();
  });
  it('lets go of the cards for whoever goes from one table to the other', () => { h.me.seat = chairs[1]; h.go(0.05); expect(view.made.said).not.toBeNull(); sit(h); expect(view.made.said).toBeNull(); expect(rim.made.said).not.toBeNull(); expect(h.p.mouse).toBe(true); });
  it('turns the wheel for whoever puts a chip down and presses R before the server has answered', async () => { await sat(h); h.act('interact'); h.act('use'); await soon(h); expect(spun(h)).toMatchObject({ rolling: true, sides: [{ bets: [[rim.made.cursor, 1]] }, null, null, null, null, null] }); });
  it('has a hand put each chip down and take it back', async () => { await sat(h); expect(h.me.hands!.busy).toBe(false); await does(h, 'interact'); expect(h.me.hands!.busy).toBe(true); h.go(2); expect(h.me.hands!.busy).toBe(false); await does(h, 'drop'); expect(h.me.hands!.busy).toBe(true); h.act('jump'); h.go(2); expect(h.me.hands).toBeNull(); });
  it('moves on while a key is held', () => { sit(h); h.act('right'); const once = rim.made.cursor; h.heldKeys.add('right'); h.go(0.2); expect(rim.made.cursor).toBe(once); h.go(0.6); expect(rim.made.cursor).not.toBe(once); h.heldKeys.clear(); });
  it('asks the host, once a moment, until it has a place', () => {
    h = house(true, false); sit(h); expect(h.bets).toEqual([[ASKS.indexOf('join'), 0]]); h.go(1); expect(h.bets).toHaveLength(1); h.go(1); expect(h.bets).toHaveLength(2); expect(h.wheels).toEqual([]);
    h.p.hearWheel({ spin: 0, look: 0, number: null, rolling: false, last: [], sides: [{ who: 0, chips: 0, bets: [], before: [], ready: false, won: null }, null, null, null, null, null] }); h.go(3); expect(h.bets).toHaveLength(2);
  });
  it('is kept by the host, who listens only to those beside it and lets go of those who walk off', () => {
    h = house(true, true); h.p.askedBet(1, 0, 0); expect(h.wheels).toEqual([]); h.players[1].x = WHEEL.x; h.players[1].z = WHEEL.z - 1.4; h.p.askedBet(1, 0, 0); expect(last(h).sides[0]!.who).toBe(1); h.p.askedBet(1, ASKS.indexOf('put'), 5); expect(last(h).sides[0]!.bets).toEqual([]);
    h.wheels.length = 0; h.p.arrived(2); expect(h.wheels.map(([, to]) => to)).toEqual([2]); h.players[1].x = 40; h.go(0.05); expect(last(h).sides[0]).toBeNull();
  });
  it('has room for three more behind the stools once those are taken', () => {
    h = house(true, true); h.me.x = WHEEL.x; h.me.z = WHEEL.z - 1.3; expect(h.p.prompt(null)).toBeNull(); stools.forEach((s, i) => { s.occupant = `${i}`; }); expect(h.p.prompt(null)!.text).toBe('Bet standing up');
    h.act('interact'); h.go(0.05); expect([h.p.atCards, h.p.still]).toEqual([true, true]); expect(h.me.steps).toHaveLength(1); expect(last(h).sides[0]!.who).toBe(0); h.act('jump'); expect(h.p.still).toBe(false); expect(h.me.got).toBe(0); stools.forEach((s) => { s.occupant = null; });
  });
  it('keeps the number, the win and the purse back until the ball is down on the screen, however early the cashier pays', async () => {
    await sat(h); await does(h, 'interact', 'use'); rim.made.falling = true; const wheel = (): Wheel => (h.p as unknown as { roulette: { wheel: Wheel } }).roulette.wheel, asked = (): string[] => h.bank.plays_.map((p) => p.what);
    h.bank.croupier.tick(ROLL); h.bank.coins = 77; h.bank.v++; await soon(h, 21); expect(spun(h).rolling).toBe(false); expect(wheel().rolling).toBe(true); expect(rim.made.said!.head).toBe('Watch the ball'); expect(h.bank.counted).not.toContain(77); await does(h, 'use'); expect(asked().filter((w) => w === 'ready' || w === 'again')).toEqual(['ready']);
    rim.made.falling = false; await soon(h); expect(wheel().rolling).toBe(false); expect(rim.made.said!.lines[0]).toBe(`The ball fell on ${colourOf(wheel().last[0])}`); expect(h.bank.counted.at(-1)).toBe(77);
  });
  it('runs by the real clock, so a slow computer does not lose its time to bet', () => {
    const ran: number[] = []; (rim.made as unknown as { update(dt: number): void }).update = (dt) => { ran.push(dt); }; h.go(0.05); vi.advanceTimersByTime(2000); h.p.update(0.05); expect(ran.at(-1)).toBeCloseTo(2, 2); h.go(0.05); expect(ran.at(-1)).toBeCloseTo(0.05, 2);
  });
  it('is heard where the ball is: rolling as loud as it is quick until it stops, and each knock from the bowl', () => {
    const ball = rim.made as unknown as { onRun(pace: number, at: { x: number; z: number }, since: number): void; onHit(what: string, hard: number): void }, y = WHEEL.top, at = { x: expect.closeTo(WHEEL.x - 0.4, 9), y, z: expect.closeTo(WHEEL.z + 0.3, 9) }, bowl = { x: expect.closeTo(WHEEL.x + WHEEL.bowl.x, 9), y, z: WHEEL.z }, near = (n: number): unknown => expect.closeTo(n, 9);
    h.heard.length = 0; for (const pace of [9, 1.4, 0]) ball.onRun(pace, { x: -0.4, z: 0.3 }, 5); expect(h.heard).toEqual([['rim', at, near(0.75), 5, true], ['rim', at, near(0.375), 5, true], ['rim', at, 0, 5, false]]);
    h.heard.length = 0; ball.onHit('diamond', 2); ball.onHit('settle', 0.5); ball.onHit('wood', 0.5); expect(h.heard).toEqual([['diamond', bowl, near(0.8)], ['settle', bowl, near(0.42)], ['fret', bowl, near(0.245)]]);
  });
  it('is played by a guest even when the host never answers, because their game is in a tab behind another one', async () => {
    h = house(true, false); h.me.x = STOOLS[0].x; h.me.z = STOOLS[0].z; h.me.seat = stools[0]; h.go(0.05); await soon(h); expect(h.bank.plays_.map((p) => p.what)).toEqual(['join']); await does(h, 'interact'); expect(h.bank.croupier.wheel.sides[0]!.bets).toHaveLength(1);
  });
  it('has its own rules lying on it', () => { h.me.x = WHEEL_BOOK.x - 0.3; h.me.z = WHEEL_BOOK.z + 0.4; expect(h.p.prompt(null)!.text).toBe('Read how to play'); h.act('interact'); expect(h.me.hold).toEqual({ what: 'book', which: BOOKS.findIndex((b) => b.title === 'How to Play Roulette') }); });
});

describe('the slot machine', () => {
  const stand = (x: House): void => { x.me.x = bench.x; x.me.z = bench.z; x.me.seat = bench; x.go(0.05); }, last = (x: House): Slots => x.slots.at(-1)![0];
  it('is played from its seat, which says so, frees the mouse, and is left with the space bar', async () => {
    expect([h.p.sitting(bench), h.p.sitting(wing)]).toEqual(['Sit down and play', 'Sit down']); stand(h); await soon(h); expect([h.p.atCards, h.p.mouse]).toEqual([true, true]); expect(last(h).sides[0]!.who).toBe(0); expect(arm.made.plates.map((p) => p?.says)).toEqual(['Pull', 'Bet 1', 'Get up']);
    expect(arm.made.said).toEqual({ head: 'Pull the lever', lines: ['You have 100 coins to bet'] }); expect(arm.made.beckons).toBe(true); h.act('jump'); h.go(0.05); expect([h.p.atCards, h.p.mouse, h.locks, h.me.got]).toEqual([false, false, 1, 1]); expect(arm.made.beckons).toBe(false); expect(last(h).sides[0]).toBeNull(); expect(arm.made.said).toBeNull();
  });
  it.each(['back', 'drop'] as const)('is not left by any other key (%s)', async (key) => { stand(h); await soon(h); h.act(key); h.go(0.05); expect([h.p.atCards, h.me.got]).toEqual([true, 0]); });
  it('has no help to hide, and keeps V to itself instead of turning to the big screen upstairs', async () => { stand(h); await soon(h); expect(h.act('view')).toEqual([true]); h.act('jump'); h.go(0.05); expect(h.p.atCards).toBe(false); });
  it('has its own rules beside it, with the odds that are true', () => { const { book } = BANDITS[0]; h.me.x = book.x + 0.2; h.me.z = book.z - 0.5; expect(h.p.prompt(null)!.text).toBe('Read how to play'); h.act('interact'); const which = BOOKS.findIndex((b) => b.title === 'How to Play the Midnight Bell'), all = BOOKS[which].text.join(' '); expect(h.me.hold).toEqual({ what: 'book', which }); expect(all).toContain(`gives back ${Math.round(100 - KEEPS * 100)} and keeps ${Math.round(KEEPS * 100)}`); for (const p of PRIZES) expect(all).toContain(String(p.times)); });
  it('takes the bet that is chosen, and says nothing of the prize until the reels have stopped', async () => {
    h.bank.may = 1000; stand(h); await soon(h); expect(h.bank.plays_).toEqual([{ game: 'slots', what: 'join', at: 0, spot: 0 }]); h.act('right', 'right', 'right'); expect(arm.made.plates[1]!.says).toBe('Bet 20'); await does(h, 'interact'); expect(h.bank.bandit.state).toMatchObject({ pull: 1, sides: [{ bet: 20, back: 2000 }] }); expect(last(h).pull).toBe(0); expect(arm.made.said).toEqual({ head: 'Good luck!', lines: ['20 coins in'] }); expect(JSON.stringify(arm.made.said)).not.toContain('2,'); expect([arm.made.plates[0]!.lit, arm.made.beckons]).toEqual([false, false]);
    await does(h, 'interact', 'right', 'left'); expect(h.bank.bandit.state.pull).toBe(1); arm.made.stops(0, 2000); expect(arm.made.said).toEqual({ head: 'You win 2,000!', lines: ['You have 2,980 coins to bet'], tone: 'win' }); expect(arm.made.tone).toBe('win'); expect(arm.made.plates[0]!.says).toBe('Pull again'); h.go(9); expect(arm.made.said!.head).toBe('You win 2,000!'); h.go(2); expect(arm.made.said!.head).toBe('Pull the lever'); h.act('left'); expect(arm.made.plates[1]!.says).toBe('Bet 10');
  });
  it('sounds like a real machine: a recording for the coin, the arm, the reels, each stop and the win', () => {
    const v = arm.made as unknown as Record<'onPull' | 'onFeed' | 'onStop' | 'onCoins', () => void> & Record<'onWhirl' | 'onJackpot', (a: unknown, b: number) => void>; h.noises.length = h.heard.length = 0; v.onFeed(); v.onPull(); v.onStop(); v.onCoins(); expect(h.noises).toEqual(['coin', 'pull', 'stop', 'pay']); h.heard.length = 0;
    v.onWhirl(3, 0.5); v.onWhirl(1, 2.4); v.onWhirl(0, 9); v.onJackpot(true, 1); v.onJackpot(false, 4); const [full, last, still, bell, quiet] = h.heard; expect([full, last, still, bell, quiet].map((x) => [x[0], x[3], x[4]])).toEqual([['whirr', 0.5, true], ['whirr', 2.4, true], ['whirr', 9, false], ['jackpot', 1, true], ['jackpot', 4, false]]); expect(full[2] as number).toBeGreaterThan(last[2] as number);
    expect(BOOKS.find((b) => b.title === 'How to Play the Midnight Bell')!.text.join(' ')).toContain('YleArkisto');
  });
  it('takes the bet off the counter as the arm is pulled, and adds the whole prize once the reels stand', async () => {
    stand(h); await soon(h); h.bank.counted.length = 0; h.act('right'); h.bank.coins = 595; h.act('interact'); expect(h.bank.laid).toEqual([5]); await soon(h, 1); expect(h.bank.counted).toEqual([]); arm.made.stops(0, 500); await soon(h); expect(h.bank.counted).toEqual([595]); expect(h.bank.laid).toEqual([5]);
  });
  it('gives the bet back on the counter when the pull did not happen', async () => { stand(h); await soon(h); h.bank.away = true; h.act('interact'); expect(h.bank.laid).toEqual([1]); await soon(h, 1); expect(h.bank.laid).toEqual([1, -1]); });
  it('says why a cherry that is not on the left wins nothing, and gives no reason when there is none to give', () => {
    const [left, middle, right] = STRIPS, lost = (stops: [number, number, number]): string[] => [...tellPull({ ...emptySlots(), pull: 1, stops, sides: [{ who: 0, chips: 9, ready: false, bet: 1, back: 0 }] }, -1).lines], why = ['A cherry must be on the left to win'];
    const orange = left.indexOf('orange'), moon = right.indexOf('moon'), bell = middle.indexOf('bell'); expect(lost([orange, middle.indexOf('cherry'), moon])).toEqual(why); expect(lost([orange, bell, right.indexOf('cherry')])).toEqual(why); expect(lost([orange, bell, moon])).toEqual(['You have 9 coins to bet']);
  });
  it('does with a click what the plate or the lever says', async () => {
    stand(h); await soon(h); (h.p as unknown as { camera: unknown }).camera = new PerspectiveCamera(); const click = async (on: string | number | null): Promise<void> => { arm.made.on = on; h.page.get('pointerdown')!.forEach((f) => f({ target: (h.p as unknown as { h: { canvas: unknown } }).h.canvas, clientX: 5, clientY: 5, button: 0 })); await soon(h); };
    await click(null); expect(h.bank.bandit.state.pull).toBe(0); await click(1); expect(arm.made.plates[1]!.says).toBe('Bet 5'); await click('lever'); expect(h.bank.bandit.state.sides[0]!.bet).toBe(5); arm.made.stops(0, 500); await click(2); expect(last(h).sides[0]).toBeNull();
  });
  it('has the hands of whoever sits there on its table, and one on the lever while it goes down', () => { h = house(true, true); const p = h.players[1]; p.x = bench.x; p.z = bench.z; h.p.askedPull(1, 0, PULLS.indexOf('join'), 0); h.go(0.2); expect((p.hands as unknown as { busy: boolean }).busy).toBe(false); arm.made.busy = true; h.go(0.3); expect((p.hands as unknown as { busy: boolean }).busy).toBe(true); p.x = 40; h.go(0.05); expect(p.hands).toBeNull(); expect(last(h).sides[0]).toBeNull(); });
  it('lowers the bet by itself to what is left, so nobody has to work it out', async () => { h.bank.may = 60; h.bank.bandit = new Bandit(() => [1, 2, 3]); stand(h); await soon(h); h.act('left'); expect(arm.made.plates[1]!.says).toBe('Bet 50'); h.act('interact'); await soon(h); arm.made.stops(-1, 0); expect(arm.made.said).toEqual({ head: 'No win', lines: ['You have 10 coins to bet'], tone: 'lose' }); h.act('interact'); await soon(h); expect(h.bank.bandit.state.pull).toBe(1); expect(arm.made.said!.head).toBe('Pull the lever'); expect(arm.made.plates[1]!.says).toBe('Bet 10'); h.act('interact'); await soon(h); expect(h.bank.bandit.state.pull).toBe(2); });
  it('is for one at a time, kept by the host, who listens only to those before it', () => {
    h = house(true, true); h.p.askedPull(1, 0, 0, 0); expect(h.slots).toEqual([]); h.players[1].x = bench.x; h.players[1].z = bench.z; h.p.askedPull(1, 0, 0, 0); expect(last(h).sides[0]!.who).toBe(1); h.slots.length = 0; h.p.arrived(2); expect(h.slots.map(([, to]) => to)).toEqual([2]);
  });
  it('asks the host for the machine once a moment, and for nothing more', () => { h = house(true, false); stand(h); expect(h.pulls).toEqual([[0, PULLS.indexOf('join'), 0]]); h.go(1); expect(h.pulls).toHaveLength(1); h.go(1); expect(h.pulls).toHaveLength(2); h.act('interact'); expect(h.pulls).toHaveLength(2); expect(h.slots).toEqual([]); });
  it('does not let the counter tell the prize before the reels do', async () => { h = house(); stand(h); await soon(h); h.bank.coins = 1090; h.act('interact'); await soon(h, 1); expect(h.bank.counted).not.toContain(1090); arm.made.stops(0, 1000); await soon(h); expect(h.bank.counted.at(-1)).toBe(1090); });
  it('has a twin with its own seat, reels, table and rules, which leaves the first one alone', async () => {
    expect(h.p.sitting(bench2)).toBe('Sit down and play'); h.me.x = bench2.x; h.me.z = bench2.z; h.me.seat = bench2; h.go(0.05); await soon(h); expect(h.bank.plays_).toEqual([{ game: 'slots', what: 'join', at: 0, spot: 0, nth: 1 }]); expect(h.slots.at(-1)![2]).toBe(1); expect(arm.other.said!.head).toBe('Pull the lever'); expect(arm.made.said).toBeNull();
    await does(h, 'interact'); expect(h.bank.twin!.bandit.state.pull).toBe(1); expect(h.bank.bandit.state.pull).toBe(0); expect([arm.other.busy, arm.made.busy]).toEqual([true, false]);
    h.me.seat = null; h.go(0.05); const { book } = BANDITS[1]; h.me.x = book.x + 0.1; h.me.z = book.z - 0.5; expect(h.p.prompt(null)!.text).toBe('Read how to play');
  });
  it('lets two play side by side, each at their own, and neither is heard over the other', () => {
    h = house(true, true); [bench, bench2].forEach((b, i) => { h.players[i + 1].x = b.x; h.players[i + 1].z = b.z; h.p.askedPull(i + 1, i, 0, 0); h.p.askedPull(i + 1, 1 - i, 0, 0); }); expect(h.slots.map(([m, , nth]) => [nth, m.sides[0]!.who])).toEqual([[0, 1], [1, 2]]);
    h.heard.length = 0; (arm.made as unknown as typeof arm.other).onWhirl(3, 0.5); arm.other.onWhirl(0, 9); const [a, b] = h.heard; expect([a[0], b[0]]).toEqual(['whirr', 'whirr']); expect(a[5]).not.toBe(b[5]);
  });
  it('does not tell the prize early because somebody pulls at the other one', async () => {
    h = house(true, false); h.players[1].x = bench2.x; h.players[1].z = bench2.z; const at = (who: number, look: number): Slots => ({ ...emptySlots(), look, sides: [{ who, chips: 0, ready: false, bet: null, back: 0 }] });
    stand(h); h.p.hearSlots(0, at(0, 0)); await soon(h); h.bank.coins = 1090; h.act('interact'); await soon(h); h.bank.counted.length = 0; h.bank.twin = new Cashier(); h.bank.twin.coins = 1090; h.p.hearSlots(1, at(1, 7)); await soon(h, 1); expect(h.bank.plays_.at(-1)).toMatchObject({ what: 'look', nth: 1 }); expect(h.bank.counted).toEqual([]);
  });
  it('is played by a guest even when the host never answers, because their game is in a tab behind another one', async () => {
    h = house(true, false); stand(h); await soon(h); expect(h.bank.plays_.map((p) => p.what)).toEqual(['join']); expect(arm.made.said!.head).toBe('Pull the lever'); expect(arm.made.beckons).toBe(true); h.act('interact'); await soon(h); expect(h.bank.bandit.state.pull).toBe(1);
  });
  it('is given by a host whose game stands still to whoever sits there now, not to whoever left', () => {
    h = house(true, true); const [, a, b] = h.players as unknown as { x: number; z: number; remote: unknown }[], tells = (p: typeof a, x: number, y = 0): void => { p.remote = { x, z: bench.z, y }; };
    tells(a, bench.x); h.p.askedPull(1, 0, PULLS.indexOf('join'), 0); expect(last(h).sides[0]!.who).toBe(1); tells(a, 40); tells(b, bench.x); h.p.askedPull(2, 0, PULLS.indexOf('join'), 0); expect(last(h).sides[0]!.who).toBe(2);
    tells(a, bench.x, 3); h.slots.length = 0; h.p.askedPull(1, 0, PULLS.indexOf('stir'), 0); expect(h.slots).toEqual([]);
  });
  it('has its table, and every other one, kept by a host whose tab is behind another one', () => {
    h = house(true, true); const p = h.players[1] as unknown as { seat: Seat | null; remote: unknown }, base = (g: string): Match => (h.p as unknown as Record<string, { base: Match }>)[g].base; p.seat = chairs[1]; h.p.hush(1); expect(h.tables.at(-1)![0].sides[1]).not.toBeNull();
    p.seat = boardside[0]; h.p.hush(1); expect(h.tables.at(-1)![0].sides[1]).toBeNull(); expect(base('chess').sides[0]).not.toBeNull();
    p.seat = null; p.remote = { x: LINE.x, z: LINE.z, y: 0 }; h.p.askedDart(1, 0, 0, 0); expect(base('darts').sides[0]!.who).toBe(1); p.remote = { x: 40, z: 40, y: 0 }; h.p.hush(1); expect(base('darts').sides[0]).toBeNull();
  });
  it('asks for the age first, and stays still when nobody answers', async () => {
    h.bank.grown = false; stand(h); await soon(h); expect(arm.made.said!.head).toBe('Are you 18 or older?'); await does(h, 'interact'); expect(h.bank.bandit.state.pull).toBe(0); expect(arm.made.said!.head).toBe('Pull the lever');
    h = house(); h.bank.away = true; stand(h); await soon(h, 0.4); h.act('interact'); expect(arm.made.busy).toBe(false); expect(arm.made.said!.head).toBe('One moment');
  });
  it('lets the lever up again when the pull did not happen', async () => { h = house(); stand(h); await soon(h); h.bank.bandit.ask = () => false; h.act('interact'); expect(arm.made.busy).toBe(true); await soon(h, 0.8); expect(arm.made.busy).toBe(false); });
});

describe('playing for coins', () => {
  const sit = async (x: House, i = 2): Promise<void> => { x.me.seat = chairs[i]; x.go(0.05); await soon(x); }, stool0 = async (x: House): Promise<void> => { x.me.x = STOOLS[0].x; x.me.z = STOOLS[0].z; x.me.seat = stools[0]; x.go(0.05); await soon(x); };
  const asked = (x: House): string[] => x.bank.plays_.map((p) => p.what), base = (x: House): Table => x.tables.at(-1)![0];
  it('is all there is: the server deals, and the purse shows it at once', async () => {
    await sit(h); expect(h.bank.plays_).toEqual([{ game: 'blackjack', what: 'join', at: 2, spot: 0 }]); expect(view.made.said!.lines.at(-1)).toBe('You have 100 coins.'); h.act('subtitles'); await soon(h); expect(asked(h)).toEqual(['join']);
    h.bank.coins = 90; await does(h, 'interact'); expect(asked(h)).toEqual(['join', 'deal']); expect(base(h).sides[2]!.cards).toEqual([]); expect(h.bank.dealer.table.sides[2]!.cards).toHaveLength(2); expect(h.bank.counted.at(-1)).toBe(90);
  });
  it('takes the bet off the counter first when a hand is over as soon as it is dealt', async () => {
    await sit(h); h.bank.laid.length = 0; const d = h.bank.dealer, move = d.move.bind(d); d.move = (i, w) => { const done = move(i, w); if (w === 'deal') { const s = d.table.sides[2]!; s.won = Math.ceil(s.bet * 1.5); s.done = true; d.table.turn = -1; d.table.hidden = false; } return done; };
    await does(h, 'interact'); const bet = d.table.sides[2]!.bet; expect(bet).toBeGreaterThan(0); expect(h.bank.laid).toEqual([bet]);
  });
  it('asks once whether they are grown up, and lets nobody play before', async () => {
    h.bank.grown = false; await sit(h); expect(view.made.said!.head).toBe('Are you 18 or older?'); expect(view.made.plates[0]).toEqual({ keys: ['E'], says: 'Yes, I am', lit: true }); await does(h, 'use', 'right'); expect(asked(h)).toEqual(['join']); await does(h, 'interact'); expect(asked(h).at(1)).toBe('grown'); expect(view.made.said!.head).toBe('Press E to play');
  });
  it('says what is in the way: no name, no coins, or nobody at the desk', async () => {
    const says = async (change: Partial<Cashier>): Promise<string> => { h = house(); Object.assign(h.bank, change); await sit(h); await does(h, 'interact'); expect(h.bank.dealer.table.sides[2]?.cards ?? []).toEqual([]); return view.made.said!.head; };
    expect(await says({ signedIn: false })).toBe('Sign in to play'); expect(asked(h)).not.toContain('join'); expect(await says({ coins: 0, may: 0 })).toBe('The purse is empty'); expect(await says({ away: true })).toBe('One moment');
  });
  it('deals nothing while the cashier is out, asks ever less often, and goes on by itself', async () => {
    h.bank.away = true; await sit(h); await soon(h, 60); const n = asked(h).length; expect(n).toBeGreaterThan(3); expect(n).toBeLessThan(8); expect(base(h).sides[2]!.cards).toEqual([]); expect(view.made.said!.head).toBe('One moment'); h.bank.away = false; await soon(h, 25); expect(view.made.said!.head).toBe('Press E to play'); await does(h, 'interact'); expect(h.bank.dealer.table.sides[2]!.cards).toHaveLength(2);
  });
  it('looks again when the sand has run out, and now and then while they sit, but not from across the house', async () => {
    h.bank.rest = 5000; await sit(h); const n = asked(h).length; await soon(h, 4); expect(asked(h)).toHaveLength(n); h.bank.rest = null; await soon(h, 3); expect(asked(h).slice(n)).toEqual(['look']); await soon(h, 26); expect(asked(h).slice(n)).toEqual(['look', 'look']);
    h = house(true, false); h.me.x = JACK.x; h.p.hearTable({ ...emptyTable(), look: 3 }); await soon(h, 1); expect(asked(h)).toEqual([]); h.me.x = 60; const sides = [newSide(), null, null, null]; h.p.hearTable({ ...emptyTable(), sides, look: 3 }); await soon(h, 6); expect(asked(h)).toEqual([]); h.me.x = JACK.x; h.me.z = JACK.z + 2; await soon(h, 1); expect(asked(h)).toEqual(['look']); h.p.hearTable({ ...emptyTable(), sides, look: 4 }); await soon(h, 1); expect(asked(h)).toEqual(['look', 'look']);
  });
  it('tells the others what the server answered when something was played or somebody got up, and only when others are there', async () => {
    h = house(true, false); await sit(h, 1); await does(h, 'right'); expect(h.asked.at(-1)!.table.sides[1]!.stake).toBe(5); const n = h.asked.length; await does(h, 'interact'); expect(h.asked.length).toBe(n + 1); expect(h.asked.at(-1)!.table.hand).toBe(1); h.act('jump'); await soon(h); expect(h.asked.at(-1)!.table.sides).toEqual([null, null, null, null]);
    h = house(true, false); h.players[1].present = h.players[2].present = false; await sit(h); await does(h, 'right'); expect(h.asked).toEqual([]);
  });
  it('believes nothing odd', async () => { h.bank.plays = async () => ({ coins: 5, table: { v: 1, rest: null, mine: 2, grown: true, may: 9, state: { hand: 'x' } } }); await sit(h); await soon(h, 0.3); expect(view.made.said!.head).toBe('One moment'); expect(h.bank.counted).toEqual([]); });
  it('is dealt one card for one press, however fast they press', async () => { await sit(h); h.act('interact', 'interact', 'interact'); await soon(h); expect(asked(h).filter((w) => w === 'deal')).toHaveLength(1); expect(asked(h)).not.toContain('hit'); });
  it('gets up from the wheel without a word more than that', async () => { await stool0(h); await does(h, 'interact', 'use'); expect(h.bank.croupier.wheel.rolling).toBe(true); h.act('jump'); await soon(h); expect(asked(h).at(-1)).toBe('leave'); });
  it('asks for the age at the wheel too', async () => { h.bank.grown = false; await stool0(h); expect(rim.made.said!.head).toBe('Are you 18 or older?'); await does(h, 'interact'); expect(h.bank.grown).toBe(true); expect(staked(h.bank.croupier.wheel.sides[0]!.bets)).toBe(0); });
});

describe('the cashier', () => {
  const walk = async (): Promise<void> => { h.me.x = BEFORE_DESK.x; h.me.z = BEFORE_DESK.z; h.act('interact'); await soon(h); }, asked = (): string[] => h.bank.plays_.map((p) => p.what);
  it('opens their account at the window, and takes no chair at any table for it', async () => {
    h.me.x = BEFORE_DESK.x; h.me.z = BEFORE_DESK.z; expect(h.p.prompt(null)!.text).toBe('See your account'); await walk(); expect([h.p.atCards, h.p.still, h.p.facing, h.me.steps.length]).toEqual([true, true, -Math.PI / 2, 1]);
    expect(h.bank.plays_).toEqual([{ game: 'blackjack', what: 'look', at: 63, spot: 0 }]); expect(h.bank.counted).toEqual([100]); expect(h.me.hands).not.toBeNull(); expect(h.act('interact')).toEqual([true]); await soon(h); expect(asked()).toEqual(['look']); await soon(h, 26); expect(asked()).toEqual(['look', 'look']);
    h.act('jump'); await soon(h, 30); expect([h.p.atCards, h.me.hands, asked().length]).toEqual([false, null, 2]);
  });
  it('keeps V to itself, and the space bar still steps away after it', async () => { await walk(); expect(h.act('view')).toEqual([true]); h.act('jump'); await soon(h); expect(h.p.atCards).toBe(false); });
  it('writes down there that they are 18, once', async () => { h.bank.grown = false; await walk(); expect(slip.made.plates.map((p) => [p?.says, p?.lit])).toEqual([['I am 18', true], ['Step away', true]]); h.act('interact'); await soon(h); h.act('interact'); await soon(h); expect(asked()).toEqual(['look', 'grown']); });
  it('asks nothing for whoever has no name', async () => { h.bank.signedIn = false; await walk(); await soon(h, 30); expect(asked()).toEqual([]); expect(h.bank.counted).toEqual([]); });
  it('says what they have, whatever there is to say', () => {
    const key = (): string => 'E', coins = (n: number, grown = true): string[] => { const { big, lines } = tellAccount({ coins: n, grown }, 'Fox', key); return [big, lines[0]]; };
    expect(coins(1480)).toEqual(['1,480 coins', 'All of them are yours to bet.']); expect(coins(1)[0]).toBe('1 coin'); expect(coins(0)).toEqual(['0 coins', 'Nothing to bet.']); expect(coins(480, false)).toEqual(['480 coins', 'To bet them you must be 18.']);
    expect((['closed', 'sign', 'asking', 'away'] as const).map((x) => tellAccount(x, '', key).big)).toEqual(['', 'No name yet', '...', 'One moment']); expect(EARNING.big).toBe('1 to 3 a minute');
  });
  it('gives the same most for one day as The House Book and the server that pays', () => {
    expect(EARNING.lines).toContain(`${MOST_EARNED} a day at most.`); expect(BOOKS.flatMap((b) => b.text).join('\n')).toContain(`At ${MOST_EARNED} coins`);
  });
});

describe('the menu', () => {
  const menu = (x: House, open: boolean): void => { x.menu = open; if (open) x.p.pause(); x.go(0.2); };
  const games = [['blackjack', chairs[2]], ['roulette', stools[0]], ['the slot machine', bench], ['chess', boardside[0]]] as const;
  it.each(games)('keeps their place at %s while it is open, and after', (_, at) => {
    h.me.seat = at; h.me.x = at.x; h.me.z = at.z; h.go(0.3); expect([h.p.atCards, h.p.mouse, h.gaming]).toEqual([true, true, true]);
    const { game } = h.p as unknown as { game: { leave(): void; sit(): void } }, left = vi.spyOn(game, 'leave'), sat = vi.spyOn(game, 'sit');
    menu(h, true); expect([h.p.atCards, h.p.mouse, h.gaming]).toEqual([true, true, true]); menu(h, false); expect([h.p.atCards, h.p.mouse, h.gaming]).toEqual([true, true, true]);
    expect(left).not.toHaveBeenCalled(); expect(sat).not.toHaveBeenCalled(); h.p.close(); expect(left).toHaveBeenCalledOnce();
  });
  it('keeps their place at the darts, and throws no dart that was only being steadied', () => {
    h.me.x = LINE.x; h.me.z = LINE.z; h.act('interact'); h.go(0.1); h.heldKeys.add('interact'); h.act('interact'); h.go(0.5); expect(oche.made.aim!.steady).toBe(1);
    h.heldKeys.clear(); menu(h, true); menu(h, false); const m = h.matches.at(-1)![0]; expect(m.sides[0]!.who).toBe(0); expect(m.darts).toHaveLength(0); expect(h.p.atCards).toBe(true); expect(oche.made.aim!.steady).toBe(0);
  });
  it('still shuts a list they were choosing from', () => { toBar(); h.act('interact'); expect(h.p.still).toBe(true); menu(h, true); expect(h.chooser).toBeNull(); expect(h.p.busy).toBe(false); });
});

describe('the dartboard', () => {
  const step = (x: House): void => { x.me.x = LINE.x; x.me.z = LINE.z; x.act('interact'); x.go(0.1); };
  const last = (x: House): Match => x.matches.at(-1)![0];
  const throwIt = (x: House, held = 0.8): void => { x.heldKeys.add('interact'); x.act('interact'); x.go(held); x.heldKeys.delete('interact'); x.go(0.1); };
  const beds = (x: House): number => last(x).darts.length;
  it('is played from the brass line: hold to steady, let go to throw, and the dart lands where the ring was', () => {
    h.me.x = LINE.x; h.me.z = LINE.z; expect(h.p.prompt(null)!.text).toBe('Play darts'); expect(oche.slate.head).toBe('Darts'); step(h); expect([h.p.atCards, h.p.still, h.p.mouse, h.p.eyes, h.p.facing, h.gaming]).toEqual([true, true, false, true, 0, true]); expect(last(h).sides[0]!.who).toBe(0); expect(h.me.steps).toHaveLength(1);
    expect(oche.made.target).toEqual({ n: 20, times: 3 }); expect(oche.slate.head).toBe('501'); expect(h.p.look(0, -60)).toBe(true); h.go(0.05); expect(oche.made.aim!.steady).toBe(0);
    h.heldKeys.add('interact'); h.act('interact'); h.go(0.6); expect(oche.made.aim!.steady).toBe(1); expect(beds(h)).toBe(0); expect(h.p.zoom).toBeGreaterThan(CALM.far + 0.5); const { x, y } = oche.made.aim!; h.heldKeys.clear(); h.go(0.05); expect(beds(h)).toBe(1);
    const [d] = last(h).darts; expect(Math.hypot(d.x / 1e4 - x, d.y / 1e4 - y)).toBeLessThan(0.004); expect(d.y / 1e4).toBeGreaterThan(0.05); expect(oche.made.flew).toEqual([[0, d.x, d.y]]); expect(h.noises).toContain('whoosh');
  });
  it('carries the dart along with a hand that has not stopped moving', () => {
    const at = (move: number): number => { const x = house(); step(x); x.heldKeys.add('interact'); x.act('interact'); x.go(1); x.p.look(move, 0); x.go(0.05); x.heldKeys.clear(); x.go(0.05); return last(x).darts[0].x / 1e4; };
    const still = at(0), moved = at(60) - still, far = (60 * 0.0011) / (CALM.near / CALM.far); expect(moved).toBeGreaterThan(far * 1.1);
  });
  it('aims with the keys as well, and throws with the mouse button too', () => {
    step(h); h.heldKeys.add('left'); h.go(1); h.heldKeys.clear(); h.go(0.05); expect(oche.made.aim!.x).toBeLessThan(-0.1); const c = (h.p as unknown as { h: { canvas: unknown } }).h.canvas; h.p.place3d(new PerspectiveCamera(), 0.05);
    for (const f of h.page.get('pointerdown')!) f({ target: c, pointerType: 'mouse' }); h.go(0.5); expect(beds(h)).toBe(0); for (const f of h.page.get('pointerup')!) f({}); h.go(0.1); expect(beds(h)).toBe(1); for (const f of h.page.get('pointerdown')!) f({ target: c, pointerType: 'touch' }); h.go(0.5); expect(oche.made.aim!.steady).toBe(0);
  });
  it('starts to steady by itself for whoever was too early, but only if they still hold', () => { step(h); oche.made.busy = true; h.heldKeys.add('interact'); h.act('interact'); h.go(0.2); oche.made.busy = false; h.go(0.2); expect(oche.made.aim!.steady).toBe(1); h.heldKeys.clear(); h.go(0.1); expect(beds(h)).toBe(1); oche.made.busy = true; h.act('interact'); h.go(0.2); oche.made.busy = false; h.go(0.2); expect(oche.made.aim!.steady).toBe(0); expect(beds(h)).toBe(1); });
  it('leaves the spare darts out of a hand that holds a glass', () => { step(h); h.go(0.2); const three = oche.made.held; h.me.hold = glass(); oche.made.held = 0; h.go(0.05); expect(oche.made.held).toBe(1); expect(three).toBeGreaterThan(1); });
  it('keeps three darts until they walk up and fetch them', () => {
    step(h); for (let i = 0; i < 3; i++) throwIt(h); expect(beds(h)).toBe(3); h.act('interact'); h.go(0.2); expect(beds(h)).toBe(3); expect(oche.made.aim).toBeNull(); const walked = h.me.steps.length; expect((h.me.steps.at(-1) as { z: number }).z).toBeGreaterThan(LINE.z + 1); h.go(1); expect(beds(h)).toBe(0); expect(h.me.steps.length).toBe(walked + 1); expect((h.me.steps.at(-1) as { z: number }).z).toBeCloseTo(LINE.z);
  });
  it('lets them choose the game, hide the advice and leave, with a hand of their own all the while', () => {
    step(h); expect(h.me.hands).not.toBeNull(); expect(oche.made.held).toBeGreaterThan(0); h.act('use'); expect(last(h).from).toBe(301); expect(oche.slate.head).toBe('301'); h.act('view'); h.go(0.05); expect([oche.made.target, oche.slate.advice]).toEqual([null, '']); h.act('jump'); h.go(0.05); expect([h.p.busy, h.p.still, h.p.zoom, h.me.hands, h.gaming]).toEqual([false, false, 1, null, false]); expect(last(h).sides).toEqual([null, null]); expect(oche.made.aim).toBeNull(); expect(oche.slate.head).toBe('Darts');
  });
  it('is for two, who take turns at the line, and has no place for a third', async () => {
    h = house(true, true); const { marker } = h.bank, owl = async (what: Order, x = 0, y = 0): Promise<void> => { if (what === 'join') { h.p.askedDart(1, 0, 0, 0); expect(last(h).sides[1]).toBeNull(); h.act('use'); } marker.order(1, what, x, y); for (const s of marker.match.sides) if (what === 'join' && s) s.chips = 100; h.bank.v++; h.p.askedDart(1, ORDERS.indexOf('stir'), 0, 0); await soon(h); };
    h.players[1].x = LINE.x - 1; h.players[1].z = LINE.z; step(h); await soon(h); throwIt(h); expect(beds(h)).toBe(1); await owl('join'); expect(last(h).sides.map((s) => s!.who)).toEqual([0, 1]); await does(h, 'right', 'interact'); expect([marker.match.stake, marker.match.bet]).toEqual([5, null]); expect(last(h).stake).toBe(1); expect(h.p.playsForCoins(1)).toBe(false); await owl('ready'); expect(marker.match.bet).toMatchObject({ staked: 5 }); expect([0, 1, 2].map((i) => h.p.playsForCoins(i))).toEqual([false, true, false]);
    for (let i = 0; i < 4; i++) { throwIt(h); await soon(h); } await soon(h, 1.5); expect(marker.match.turn).toBe(1); expect(h.me.steps.at(-1)).toMatchObject({ x: ASIDE.x, z: ASIDE.z }); throwIt(h); await soon(h); expect(marker.match.darts).toEqual([]); h.go(2); expect(h.p.zoom).toBeLessThan(CALM.far);
    oche.made.flew = []; await owl('throw', 0, 1030); expect(marker.match.sides[1]!.left).toBe(441); expect(oche.made.flew).toEqual([[1, 0, 1030]]); expect(h.players[1].hands).not.toBeNull(); expect(oche.slate.news).toBe('Owl throws');
    marker.order(1, 'leave'); h.bank.v++; h.players[1].x = 50; h.go(0.05); await soon(h, 21); expect(marker.match.bet).toMatchObject({ winner: 0 }); expect(oche.slate).toMatchObject({ news: 'The other one got up. You win 10 coins' }); throwIt(h); expect(beds(h)).toBe(1); h.players[1].x = LINE.x - 1; h.p.askedDart(1, 0, 0, 0);
    const g = house(true, false); g.p.hearDarts(last(h)); g.players[1].x = g.players[0].x = LINE.x; g.players[1].z = g.players[0].z = LINE.z; expect(g.p.prompt(null)).toBeNull();
  });
  it('is kept by the host, who listens only to those beside it and lets go of those who walk off', () => {
    h = house(true, true); h.p.askedDart(1, 0, 0, 0); expect(h.matches).toEqual([]); h.players[1].x = LINE.x; h.players[1].z = LINE.z; h.p.askedDart(1, 0, 0, 0); expect(last(h).sides[0]!.who).toBe(1); h.p.arrived(2); expect(h.matches.at(-1)![1]).toBe(2); h.players[1].x = 50; h.go(0.05); expect(last(h).sides).toEqual([null, null]);
  });
  it('asks whoever is throwing alone before somebody else joins, and a no keeps their darts', () => {
    h = house(true, true); h.players[1].x = LINE.x - 1; h.players[1].z = LINE.z; step(h); throwIt(h); h.noises.length = 0; h.p.askedDart(1, 0, 0, 0); expect(h.noises).toContain('clink'); expect(oche.slate.news).toBe('Owl wants to play you'); h.act('drop'); expect(last(h).knock).toEqual({ who: 1, no: true }); expect(beds(h)).toBe(1); throwIt(h); expect(beds(h)).toBe(2);
  });
  it('lets the one who asked wait aside, asking once, until the answer comes', () => {
    h = house(true, false); step(h); const m: Match = { ...emptyMatch(), sides: [{ who: 1, left: 441, legs: 0, last: null, chips: 0, ready: false }, null], thrown: 1, knock: { who: 0, no: false } }; h.p.hearDarts(m); h.go(0.1); const asked = h.orders.length; h.go(4); expect(h.orders).toHaveLength(asked); expect(h.me.steps.at(-1)).toMatchObject({ x: ASIDE.x, z: ASIDE.z }); expect(oche.slate.news).toBe('Owl was asked to play you'); h.act('jump'); expect(ORDERS[h.orders.at(-1)![0]]).toBe('leave');
  });
  it('is asked of the host by a guest, whose dart flies once and at once', () => {
    h = house(true, false); step(h); expect(h.orders).toEqual([[0, 0, 0]]); expect(h.matches).toEqual([]); const m: Match = { ...emptyMatch(), sides: [{ who: 0, left: 501, legs: 0, last: null, chips: 100, ready: false }, null] }; h.p.hearDarts(m); h.go(0.1); throwIt(h); const [what, x, y] = h.orders.at(-1)!; expect(ORDERS[what]).toBe('throw'); expect(oche.made.flew).toHaveLength(1);
    h.p.hearDarts({ ...m, serial: 1, thrown: 1, darts: [{ x, y }] }); expect(oche.made.flew).toHaveLength(1);
  });
  it('goes on when the host changes', () => { h = house(true, false); h.players[1].x = LINE.x; h.players[1].z = LINE.z; h.go(0.05); h.p.hearDarts({ ...emptyMatch(), sides: [{ who: 1, left: 200, legs: 2, last: 60, chips: 100, ready: false }, null], start: 200, thrown: 9 }); h.session.isHost = true; h.go(0.05); h.p.askedDart(1, ORDERS.indexOf('throw'), 0, 0); expect(last(h).sides[0]).toMatchObject({ left: 150, legs: 2 }); });
  it('is watched from beside the line with the thrower in the picture', () => { const from = new Vector3(), at = new Vector3(); step(h); h.p.shot(from, at); expect(at.z).toBeCloseTo(-4.5); expect(Math.abs(at.x - 3.2)).toBeLessThan(0.2); });
  it('has its own rules under the slate', () => { h.me.x = DARTS_BOOK.x; h.me.z = DARTS_BOOK.z - 0.7; expect(h.p.prompt(null)!.text).toBe('Read how to play'); h.act('interact'); expect(h.me.hold).toEqual({ what: 'book', which: BOOKS.findIndex((b) => b.title === 'How to Play Darts') }); });
});

describe('the table before the screen', () => {
  const toTable = (x: House, p = x.me): void => { x.up = true; p.floor = 3.4; p.x = COCKTAIL.x; p.z = COCKTAIL.z + COCKTAIL.d / 2 + 0.35; };
  const popcorn = (left = 1): Hold => ({ what: 'snack', which: 0, left, bite: null });
  const now = (x: House): Spread => x.spreads.at(-1)![0];
  it('offers nothing while it is bare and their hands are empty', () => { toTable(h); expect(h.p.prompt(null)).toBeNull(); expect(h.act('interact')).toEqual([false]); });
  it('keeps what is put on it, as much as was left, for whoever takes it', () => {
    toTable(h); h.me.hold = glass({ which: 3, left: 0.6 }); expect(h.p.prompt(null)!.text).toBe('Put it on the table'); h.act('interact'); expect(h.me.hold).toBeNull();
    h.me.hold = popcorn(0.5); h.act('drop'); expect(h.me.hold).toBeNull(); expect(lying(now(h)).map((t) => [t.what, t.which, t.left])).toEqual([['glass', 3, 0.6], ['snack', 0, 0.5]]);
    expect(h.p.prompt(null)!.text).toBe('Take something from the table'); h.act('interact'); expect([h.p.still, h.p.eyes]).toEqual([true, true]); expect(h.chooser!.name).toBe(DRINKS[3].name); h.act('right'); expect(h.chooser!.name).toBe(TREATS[0].name); h.act('right'); expect(h.chooser!.name).toBe(DRINKS[3].name); h.act('left', 'interact');
    expect(h.me.hold).toEqual(popcorn(0.5)); expect([h.p.busy, h.chooser]).toEqual([false, null]); expect(lying(now(h))).toHaveLength(1);
  });
  it('takes nothing that is empty, being drunk or a book, and X away from it puts things down as ever', () => {
    toTable(h); for (const x of [glass({ left: 0 }), glass({ sip: 0.2 }), { what: 'book', which: 0 } as Hold]) { h.me.hold = x; expect(h.p.prompt(null)).toBeNull(); }
    h.me.z = COCKTAIL.z + 3; h.me.hold = glass(); h.act('drop'); expect(h.me.hold).toBeNull(); expect(h.spreads).toEqual([]);
    h.up = false; h.me.floor = 0; toTable(h); h.up = false; h.me.hold = glass(); expect(h.p.prompt(null)).toBeNull();
  });
  it('lets them step away with nothing', () => { toTable(h); h.me.hold = glass(); h.act('interact', 'interact', 'jump'); expect([h.p.busy, h.me.hold]).toEqual([false, null]); expect(lying(now(h))).toHaveLength(1); });
  it('says so when it is full, and leaves the glass in their hand', () => { toTable(h); for (let i = 0; i < PLACES; i++) { h.me.hold = glass(); h.act('interact'); } h.me.hold = glass(); h.act('interact'); expect(h.me.hold).toEqual(glass()); expect(h.said.at(-1)).toContain('full'); });
  it('is asked of the host by a guest, who lets go only when the host has it', () => {
    const g = house(true, false); toTable(g); g.me.hold = glass(); g.act('interact', 'interact'); expect(g.wants).toEqual([{ what: 'glass', which: 0, left: 1 }]); expect(g.me.hold).toEqual(glass());
    const s: Spread = { ...emptySpread(), by: 0, did: 'laid', id: 1, last: 1 }; s.things[0] = { id: 1, what: 'glass', which: 0, left: 1 }; g.p.hearSpread(s); expect(g.me.hold).toBeNull();
    g.act('interact', 'interact'); expect(g.wants.at(-1)).toBe(1); expect(g.me.hold).toBeNull(); g.p.hearSpread({ ...emptySpread(), by: 0, did: 'took', id: 1, last: 1 }); expect(g.me.hold).toEqual(glass());
  });
  it('can be asked again when the host never answers', () => { const g = house(true, false); toTable(g); g.me.hold = glass(); g.act('interact'); g.go(4); g.act('interact'); expect(g.wants).toHaveLength(2); });
  it('gives one thing to one guest only, and tells the other', () => {
    h = house(true, true); toTable(h); h.me.hold = glass(); h.act('interact'); const { id } = lying(now(h))[0]; for (const q of h.players.slice(1)) toTable(h, q);
    h.p.askedLift(1, id); expect(now(h)).toMatchObject({ by: 1, did: 'took', id }); h.p.askedLift(2, id); expect(h.spreads.at(-1)).toEqual([expect.objectContaining({ by: 2, did: 'refused' }), 2]);
    const g = house(true, false); g.p.hearSpread({ ...emptySpread(), by: 0, did: 'refused' }); expect(g.me.hold).toBeNull(); expect(g.said.at(-1)).toContain('quicker');
  });
  it('never gives a new thing the number of one that is gone', () => { toTable(h); h.me.hold = glass(); h.act('interact'); const { id } = lying(now(h))[0]; h.act('interact', 'interact', 'interact'); expect(lying(now(h))[0].id).toBeGreaterThan(id); });
  it('serves nobody who is not there, and nothing that does not exist', () => {
    h = house(true, true); h.p.askedLay(1, { what: 'glass', which: 0, left: 1 }); expect(now(h).did).toBe('refused'); toTable(h, h.players[1]); h.p.askedLay(1, { what: 'glass', which: 99, left: 1 }); expect(now(h).did).toBe('refused');
    h.p.askedLay(1, { what: 'glass', which: 0, left: 1 }); expect(now(h).did).toBe('laid'); h.players[1].floor = 0; h.p.askedLift(1, now(h).id); expect(now(h).did).toBe('refused');
  });
  it('is shown to whoever comes later, and stays as it is when the host changes', () => {
    h = house(true, true); toTable(h); h.me.hold = glass(); h.act('interact'); h.p.arrived(2); expect(h.spreads.at(-1)).toEqual([expect.objectContaining({ by: -1, did: null }), 2]); expect(lying(now(h))).toHaveLength(1);
    const g = house(true, false); g.go(0.05); g.p.hearSpread(now(h)); g.session.isHost = true; toTable(g, g.players[1]); g.p.askedLay(1, { what: 'snack', which: 1, left: 1 }); expect(lying(now(g)).map((t) => t.what)).toEqual(['glass', 'snack']);
  });
  it('believes only a table that can be', () => {
    const one = { id: 1, what: 'glass', which: 0, left: 1 }, s = (things: unknown[], more = {}): unknown => ({ ...emptySpread(), last: 5, things: [...things, ...Array.from({ length: PLACES - things.length }, () => null)], ...more });
    expect(isSpread(JSON.parse(JSON.stringify(s([one, { ...one, id: 2, what: 'snack' }]))))).toBe(true);
    for (const bad of [null, {}, s([one, one]), s([{ ...one, left: 2 }]), s([{ ...one, what: 'book' }]), s([{ ...one, which: -1 }]), s([{ ...one, id: 6 }]), s([], { did: 'stole' }), s([], { by: 1.5 }), s([], { things: [] })]) expect(isSpread(bad)).toBe(false);
  });
});

describe('the aquarium', () => {
  const toTank = (x: House, p = x.me): void => { p.x = TANK.x + 0.8; p.z = TANK.z; };
  it('is fed with E, once at a time, and the book goes back first', () => {
    toTank(h); h.me.hold = { what: 'book', which: 0 }; expect(h.p.prompt(null)!.text).toBe('Feed the fish'); expect(h.act('interact')).toEqual([true]);
    expect([h.p.busy, h.p.still]).toEqual([true, true]); expect(h.p.prompt(null)).toBeNull(); expect(h.act('interact', 'forward')).toEqual([true, true]); expect(h.me.steps).toHaveLength(1);
    h.go(5); expect(h.portions).toBe(1); expect(h.me.hold).toBeNull(); expect(h.chain).toBe(0); expect(h.p.busy).toBe(false); expect(h.p.prompt(null)!.text).toBe('Feed the fish');
  });
  it('gives four portions, then says that the fish are full', () => {
    toTank(h); for (let i = 0; i < 6; i++) { h.act('interact'); h.go(4); }
    expect(h.portions).toBe(4); expect(h.said.at(-1)).toContain('had enough'); h.go(45, 0.1); h.act('interact'); h.go(4); expect(h.portions).toBe(5);
  });
  it('is asked of the host by a guest, and everybody sees the one who was heard first', () => {
    const g = house(true, false); toTank(g); g.act('interact'); expect(g.begged).toBe(1); expect(g.p.busy).toBe(true); g.p.hearFed(0); g.go(4); expect(g.portions).toBe(1); expect(g.p.busy).toBe(false);
    const k = house(true, true); k.p.askedFeed(1); expect(k.fed).toEqual([]); for (const q of k.players.slice(1)) toTank(k, q);
    k.p.askedFeed(1); k.p.askedFeed(2); expect(k.fed).toEqual([1]); expect(k.p.busy).toBe(false); k.go(4); expect(k.portions).toBe(1); k.p.askedFeed(2); expect(k.fed).toEqual([1, 2]);
  });
});

describe('leaving the room', () => {
  it('empties their hands and forgets what was held out', () => { h.me.hold = glass(); h.players[1].x = 0; h.players[1].z = -1; h.p.give(); toBar(); h.p.empty(); expect([h.me.hold, h.p.busy, h.p.saying]).toEqual([null, false, {}]); });
});
describe('what is held, told to the others', () => {
  it('comes out as it went in', () => { for (const x of [glass({ left: 0.5, sip: 0.4 }), { what: 'book', which: 1 }, { what: 'mix', which: 1, t: 1.5 }, { what: 'order', which: 1, t: 1.5, reach: 0, at: new Vector3(), has: false }, { what: 'snack', which: 0, left: 0.25, bite: 0.5 }] as Hold[]) expect(hearHold(tellHold(x), null)).toEqual(x); expect(hearHold(tellHold(null), glass())).toBeNull(); });
  it('is nothing when it makes no sense, and goes on smoothly when it is only a little off', () => { for (const bad of [[6, 99, 1], [6, 8, 1], [1, 99, 1], [2, 99], [5, 99, 1], [9], []]) expect(hearHold(bad, null)).toBeNull(); expect(hearHold([1, 0, 5, 0.6, -1], glass({ sip: 0.5 }))).toMatchObject({ left: 1, sip: 0.5 }); expect(hearHold([1, 0, 1, 0.9, -1], glass({ sip: 0.5 }))).toMatchObject({ sip: 0.9 }); });
});

describe('served where they sit', () => {
  it('a drink on the bar\'s own stools and a book in the wing chair, and nothing anywhere else', () => {
    for (const at of BAR_STOOLS) {
      h.me.x = at.x; h.me.z = at.z; h.me.seat = seat(at.x, at.z); const sign = h.p.prompt(null)!; expect(sign.text).toBe('Order a drink'); expect(Math.abs(sign.at.x - at.x)).toBeLessThan(0.6); expect(sign.at.z).toBeLessThan(at.z);
      h.act('interact'); expect(h.chooser!.confirm).toBe('Order'); expect(h.p.prompt(null)).toBeNull(); h.act('interact'); h.go(12); expect(h.me.hold).toMatchObject({ what: 'glass', left: 1 }); expect(h.me.seat).toMatchObject({ x: at.x }); expect(h.me.steps).toEqual([]);
      h.me.hold = glass({ left: 0 }); h.act('use'); expect(h.said.at(-1)).toContain('empty'); h.act('interact', 'interact'); h.go(12); expect(h.me.hold).toMatchObject({ what: 'glass', left: 1 }); h.me.hold = null;
    }
    h.me.x = wing.x; h.me.z = wing.z; h.me.seat = wing; expect(h.p.prompt(null)!.text).toBe('Take a book'); h.act('interact'); expect(h.chooser!.name).toBe(BOOKS[0].title); h.act('jump');
    h.me.seat = seat(ARCH.x + 5, 0); expect(h.p.prompt(null)).toBeNull(); expect(h.act('interact', 'use')).toEqual([false, false]); h.up = true; h.me.seat = seat(BAR_STOOLS[0].x, BAR_STOOLS[0].z); expect(h.p.prompt(null)).toBeNull(); expect(h.p.busy).toBe(false);
  });
  it('and somebody by the shelf who looks at a chair is offered the chair', () => { h.me.x = SHELVES.x + 1; h.me.z = SHELVES.z; const chair = seat(SHELVES.x + 2, SHELVES.z), shelf = Math.atan2(h.me.x - SHELVES.x, 0); h.look = shelf; expect(h.p.prompt(chair)!.text).toBe('Take a book'); h.look = shelf + Math.PI; expect(h.p.prompt(chair)).toBeNull(); });
  it('with the last thing they had already chosen', () => { toBar(); h.me.hold = glass({ which: MENUS.order[2].which }); h.act('interact'); expect(h.chooser!.name).toBe(DRINKS[MENUS.order[2].which].name); });
});
describe('the view of it', () => {
  const from = new Vector3(), at = new Vector3();
  it('is their own eyes for a book and the cards, close up at the counters, and otherwise left alone', () => {
    expect(h.p.shot(from, at)).toBe(false); toBar(); h.act('interact'); expect(h.p.shot(from, at)).toBe(true); expect(from.distanceTo(at)).toBeLessThan(1.9); expect(at.y).toBeGreaterThan(0.9); h.act('jump');
    h.up = true; for (const [spot, text] of [[COFFEE_BAR, 'coffee'], [POPCORN, 'cart']] as const) { h.me.x = spot.x; h.me.z = spot.z - 0.6; h.me.floor = 4; h.act('interact'); expect(h.p.shot(from, at), text).toBe(true); expect(from.y).toBeGreaterThan(5); expect(from.y).toBeLessThan(6.2); expect(at.y).toBeLessThan(from.y); expect(from.distanceTo(at)).toBeLessThan(2.5); expect(h.p.facing).toBe(0); h.act('jump'); } h.me.floor = 0;
    h.up = false; for (const s of chairs) { h.me.seat = s; h.go(0.05); expect(h.p.shot(from, at)).toBe(true); expect(Math.hypot(from.x - s.x, from.z - s.z)).toBeLessThan(0.2); expect(Math.hypot(at.x - JACK.x, at.z - JACK.z)).toBeLessThan(0.7); expect(from.y).toBeGreaterThan(at.y); }
    h.me.seat = null; h.go(0.05); h.me.hold = { what: 'book', which: 0 }; h.me.yaw = 0; h.act('use'); h.p.shot(from, at); expect(at.z).toBeCloseTo(from.z + 1); expect(at.x).toBeCloseTo(from.x);
  });
});
describe('what is held out to them', () => {
  it('is shown while it lasts, and not to somebody whose hands are busy', () => {
    const show = (): string | null => { h.p.place3d(null as never, 0.05); return h.offer; }; h.players[1].x = 0; h.players[1].z = -1; h.players[1].hold = glass(); expect(show()).toBeNull(); h.p.hearGiving(1, [0, 3]); expect(show()).toMatch(/^Take the /); toBar(); h.players[1].x = h.me.x; h.players[1].z = h.me.z + 1; h.act('interact'); expect(show()).toBeNull(); h.act('jump'); expect(show()).not.toBeNull(); h.p.hearGiving(1); expect(show()).toBeNull(); h.p.hearGiving(1, [0, 4]); h.p.gone(1); expect(show()).toBeNull();
  });
  it('is told on the screen as something they can give', () => { h.me.hold = glass(); h.go(0.05); expect(h.holding).toEqual(['Sip', 'glass', 'Put it down', '']); h.players[2].x = 0; h.players[2].z = -1; h.go(0.05); expect(h.holding[3]).toBe('Give to Cat'); h.p.give(); h.go(0.05); expect(h.holding[3]).toBe('Keep it'); h.act('drop'); h.go(0.05); expect(h.holding[0]).toBeNull(); });
});
