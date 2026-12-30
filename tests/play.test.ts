import { PerspectiveCamera, Scene, Vector3 } from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Hold } from '../src/characters/holding';
import { SIP } from '../src/characters/holding';
import type { Action } from '../src/core/bindings';
import type { Seat } from '../src/player/seats';
import { BOOKS } from '../src/play/books';
import { Dealer, emptyTable, MOVES, newSide, type Move, type Table } from '../src/play/cards';
import type { Pays } from '../src/play/pays';
import type { Play, Seen } from '../src/play/cointable';
import { BEFORE_DESK, tellChips, tellCoins } from '../src/play/desk';
import { DRINKS, SIPS } from '../src/play/drinks';
import { STANDS } from '../src/play/giving';
import { NOTE_OF } from '../src/play/piano';
import { SONGS } from '../src/play/songs';
import { TREATS } from '../src/play/snacks';
import { emptySpread, isSpread, lying, PLACES, type Dish, type Spread } from '../src/play/spread';
import { ARCH, COCKTAIL, COFFEE_BAR, COUNTERS, GROUND_FLOOR, POPCORN } from '../src/world/layout';
import { BANDIT_BOOK, BOOKLET, DARTS_BOOK, STOOLS, WHEEL_BOOK } from '../src/world/games';
import type { Game } from '../src/play/game';
import { ASKS, Croupier, emptyWheel, SPOTS, staked, type Asked, type Wheel } from '../src/play/wheel';
import { Bandit, emptySlots, KEEPS, PRIZES, PULLS, type Pulls, type Slots, type Stops } from '../src/play/reels';
import { emptyMatch, ORDERS, type Match } from '../src/play/legs';
import { WHEEL } from '../src/world/props/wheel-table';
import { NOOK, SHELVES, STOOL, WING } from '../src/world/parlour';
import { chairAt, JACK } from '../src/world/props/jack-table';
import { chessChair } from '../src/world/props/chess-table';

vi.mock('../src/play/reader', async () => {
  const { Group } = await import('three');
  return { Reader: class { group = new Group(); at = { page: 1, of: 3 }; open(): void { this.at.page = 1; } turn(by: number): boolean { const to = this.at.page + by; if (to < 1 || to > 3) return false; this.at.page = to; return true; } place(): void {} } };
});
const view = vi.hoisted(() => ({ made: null as unknown as { settling: boolean; folded: number; minted: boolean; plate: number; said: { head: string; lines: string[]; foot?: string } | null; plates: ({ keys: string[]; says: string; lit: boolean; best?: boolean } | null)[] } }));
vi.mock('../src/play/table', async () => { const { Group } = await import('three'); return { CardTable: class { group = new Group(); mine = -1; settling = false; folded = 0; plate = -1; plateAt(): number { return this.plate; } said: { head: string; lines: string[] } | null = null; plates: ({ keys: string[]; says: string; lit: boolean } | null)[] = []; constructor() { view.made = this; } minted = false; mint(on: boolean): void { this.minted = on; } fold(): void { this.folded++; } say(said: never, plates: never): void { this.said = said; this.plates = plates; } show(): void {} update(): void {} } }; });
const rim = vi.hoisted(() => ({ made: null as unknown as { cursor: number; falling: boolean; folded: number; minted: boolean; who: number; said: { head: string; lines: string[] } | null; plate: number } }));
vi.mock('../src/play/wheelview', async () => { const { Group } = await import('three'); return { WheelView: class { group = new Group(); who = -1; cursor = 0; folded = 0; landed = false; falling = false; plate = -1; said: { head: string; lines: string[] } | null = null; constructor() { rim.made = this; } show(): void {} update(): void {} minted = false; mint(on: boolean): void { this.minted = on; } fold(): void { this.folded++; } plateAt(): number { return this.plate; } say(s: { head: string; lines: string[] } | null): void { this.said = s; } } }; });
const slip = vi.hoisted(() => ({ made: null as unknown as { plates: ({ says: string } | null)[] } }));
vi.mock('../src/play/deskview', async () => { const { Group } = await import('three'); return { DeskView: class { group = new Group(); plates: ({ says: string } | null)[] = []; constructor() { slip.made = this; } say(_: unknown, plates: never): void { this.plates = plates; } } }; });
vi.mock('../src/play/chessview', async () => { const { Group, Vector3 } = await import('three'); return { NOTHING: {}, ChessView: class { group = new Group(); onPiece: unknown = null; world(): unknown { return new Vector3(); } time(): void {} show(): void {} mark(): void {} say(): void {} write(): void {} update(): void {} } }; });
vi.mock('../src/play/laid', async () => { const { Group } = await import('three'); return { Laid: class { group = new Group(); chosen: number | null = null; show(): void {} update(): void {} } }; });
const oche = vi.hoisted(() => ({ made: null as unknown as { busy: boolean; aim: { x: number; y: number; steady: number } | null; target: { n: number; times: number } | null; flew: number[][]; darts: number; held: number }, slate: null as unknown as { head: string; news: string; visit: string; advice: string; keys: { says: string }[] } }));
vi.mock('../src/play/dartsview', async () => { const { Group, Vector3 } = await import('three'); return { chalkUp: (_: unknown, t: typeof oche.slate) => { oche.slate = t; }, DartsView: class { group = new Group(); busy = false; aim = null; target = null; flew: number[][] = []; darts = 0; held = 0; onStuck: unknown = null; constructor() { oche.made = this; } show(_: number, d: unknown[]): void { this.darts = d.length; } fly(side: number, _: unknown, d: { x: number; y: number }): void { this.flew.push([side, d.x, d.y]); } hold(): void { this.held++; } world(): unknown { return new Vector3(3.5, 1.7, -4.6); } update(): void {} } }; });
const arm = vi.hoisted(() => ({ made: null as unknown as { busy: boolean; on: string | number | null; said: { head: string; lines: string[] } | null; plates: ({ says: string; lit: boolean } | null)[]; shown: [number, boolean][]; stops(prize: number, back: number): void } }));
vi.mock('../src/play/banditview', async () => { const { Group } = await import('three'); return { BanditView: class { group = new Group(); busy = false; on: string | number | null = null; said: { head: string } | null = null; plates: unknown[] = []; shown: [number, boolean][] = []; pulled = -1; onDone: ((prize: number, back: number) => void) | null = null; constructor() { arm.made = this as never; } came = false; get stuck(): boolean { return this.busy && !this.came; } get gripping(): boolean { return this.busy; } start(): void { this.busy = true; this.came = false; } letGo(): void { this.busy = false; } forget(): void { this.pulled = -1; } lists(): void {} hand(v: unknown): unknown { return v; } pick(): unknown { return this.on; } say(said: never, plates: never): void { this.said = said; this.plates = plates; } show(m: { pull: number }, coins: boolean): void { this.shown.push([m.pull, coins]); if (this.pulled >= 0 && m.pull > this.pulled) this.busy = this.came = true; this.pulled = m.pull; } stops(prize: number, back: number): void { this.busy = false; this.onDone?.(prize, back); } update(): void {} } }; });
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
const { hearHold, MENUS, Pastimes, tellHold } = await import('../src/play/pastimes');
const { AT_BANDIT } = await import('../src/play/slots');
const { ASIDE, CALM, LINE } = await import('../src/play/darts');

class Body {
  hands: { busy: boolean } | null = null; x = 0; z = 0; floor = 0; yaw = 0; seat: Seat | null = null; hold: Hold | null = null; present = true; underWay = false; got = 0; steps: unknown[] = [];
  character: { name: string; radius: number; height: number; group: { position: Vector3 }; brow: number; anchor(v: Vector3): Vector3; clear(v: Vector3): void };
  constructor(name: string) { this.character = { name, radius: 0.3, height: 1.7, group: { position: new Vector3() }, brow: 0.1, anchor: (v) => v.set(0, 1.1, 0), clear() {} }; }
  interact(): void { this.got++; this.seat = null; }
  stepTo(to: unknown): void { this.steps.push(to); }
  eyes(v: Vector3): void { v.set(this.x, 1.5, this.z); }
}
const seat = (x: number, z: number): Seat => ({ x, z, yaw: 0 }) as unknown as Seat;
const boardside = [0, 1].map((i) => seat(chessChair(i).x, chessChair(i).z)), stool = seat(STOOL.x, STOOL.z), chairs = [0, 1, 2, 3].map((i) => seat(chairAt(i).x, chairAt(i).z)), stools = STOOLS.map((s) => seat(s.x, s.z)), wing = seat(WING.x, WING.z), nook = seat(NOOK.x, NOOK.z);

class Cashier {
  signedIn = true; grown = true; away = false; coins = 100; may = 100; chips = 1000; pays = 'chips'; v = 1; counted: number[] = []; plays_: Play[] = []; rest: number | null = null;
  dealer = new Dealer(() => 5, undefined, false); croupier = new Croupier(() => 17, false); bandit = new Bandit(() => [0, 0, 0], false); mine = -1;
  counts(coins: number): void { this.counted.push(coins); }
  async plays(p: Play): Promise<{ coins: number; table: Seen } | null> {
    this.plays_.push(p);
    if (this.away) return null;
    if (p.pays !== this.pays) { this.pays = p.pays; this.dealer = new Dealer(() => 5, undefined, false); this.croupier = new Croupier(() => 17, false); this.mine = -1; }
    const free = p.pays === 'chips', may = free ? this.chips : this.may;
    if (p.game === 'slots') {
      const b = this.bandit, n = p.pays === 'chips' ? this.chips : this.may, adult = p.pays === 'chips' || this.grown || p.what === 'grown', was = JSON.stringify(b.state);
      if (p.what === 'grown') this.grown = true;
      if ((p.what === 'join' || p.what === 'grown') && adult && this.mine < 0) { b.ask(p.at, 'join'); this.mine = 0; b.state.sides[0]!.chips = n; }
      else if (p.what === 'leave') { this.mine = -1; b.ask(b.state.sides[0]?.who ?? -1, 'leave'); }
      else if (p.what === 'pull' && this.mine === 0) b.ask(b.state.sides[0]!.who, p.what as Pulls, p.spot);
      if (JSON.stringify(b.state) !== was) this.v++;
      return { coins: p.pays === 'chips' ? this.chips : this.coins, table: { v: this.v, rest: null, mine: this.mine, grown: adult, may: n, state: structuredClone(b.state) } };
    }
    const { game, what, at, spot } = p, jack = game === 'blackjack', d = this.dealer, c = this.croupier, was = JSON.stringify([d.table, c.wheel]);
    if (what === 'grown') this.grown = true;
    if ((what === 'join' || what === 'grown') && (free || this.grown) && this.mine < 0 && at < 6) { if (jack) { d.seat([0, 1, 2, 3].map((i) => i === at)); this.mine = at; d.table.sides[at]!.chips = may; } else { c.ask(at, 'join'); this.mine = 0; c.wheel.sides[0]!.chips = may; } }
    else if (what === 'leave') { this.mine = -1; if (jack) d.seat([false, false, false, false]); else c.ask(at, 'leave'); }
    else if (what !== 'look' && this.mine >= 0) { if (jack) d.move(this.mine, what as Move); else c.ask(at, what as Asked, spot); }
    if (JSON.stringify([d.table, c.wheel]) !== was) this.v++;
    return { coins: free ? this.chips : this.coins, table: { v: this.v, rest: this.rest, mine: this.mine, grown: free || this.grown, may, state: structuredClone(jack ? d.table : c.wheel) } };
  }
}

function house(online = false, isHost = true, pays: Pays = 'house') {
  const players = ['Fox', 'Owl', 'Cat'].map((n) => new Body(n)); players[1].x = 50; players[2].x = -50;
  const it = {
    bank: new Cashier(),
    players, me: players[0], up: false, look: 0, said: [] as string[], chooser: null as { name: string; note?: string; confirm: string; more?: { text: string }[] } | null, holding: [] as unknown[], offer: null as string | null, playing: false, gaming: false,
    noises: [] as string[], struck: [] as number[], late: [] as number[], opened: 0, off: 0, sent: [] as number[][], asked: [] as number[], tables: [] as [Table, number | undefined][], bets: [] as number[][], wheels: [] as [Wheel, number | undefined][], orders: [] as number[][], matches: [] as [Match, number | undefined][], pulls: [] as number[][], slots: [] as [Slots, number | undefined][], heldKeys: new Set<string>(), spreads: [] as [Spread, number | undefined][], wants: [] as (Dish | number)[], locks: 0, unlocks: 0, keys: null as unknown as Fake, page: new Map<string, ((e: unknown) => void)[]>(),
    session: { online, isHost, playNotes: (n: number[][]) => { it.sent.push(...n); }, askPlay: (m: number) => { it.asked.push(m); }, showTable: (t: Table, to?: number) => { it.tables.push([structuredClone(t), to]); }, showSpread: (s: Spread, to?: number) => { it.spreads.push([structuredClone(s), to]); }, askBet: (what: number, spot: number) => { it.bets.push([what, spot]); }, showWheel: (w: Wheel, to?: number) => { it.wheels.push([structuredClone(w), to]); }, askDarts: (...o: number[]) => { it.orders.push(o); }, askPull: (...o: number[]) => { it.pulls.push(o); }, showSlots: (m: Slots, to?: number) => { it.slots.push([structuredClone(m), to]); }, showDarts: (m: Match, to?: number) => { it.matches.push([structuredClone(m), to]); }, askLay: (d: Dish) => { it.wants.push(d); }, askLift: (id: number) => { it.wants.push(id); } },
    input: { bindings: { primary: (a: string) => ({ interact: 'KeyE', use: 'KeyR', drop: 'KeyX', left: 'KeyA', right: 'KeyD', back: 'KeyS', forward: 'KeyW', jump: 'Space', view: 'KeyV', subtitles: 'KeyC' })[a] }, isHeld: (a: string) => it.heldKeys.has(a), alone: false, locked: true, taken: null as null | ((code: string, down: boolean, again: boolean) => boolean), lock: () => { it.locks++; }, unlock: () => { it.unlocks++; } },
    p: null as unknown as InstanceType<typeof Pastimes>,
    act: (...a: Action[]): boolean[] => a.map((x) => it.p.act(x, null)),
    go: (s: number, dt = 0.05): void => { for (let t = 0; t < s; t += dt) { vi.advanceTimersByTime(dt * 1000); it.p.update(dt); } },
  };
  const listen = (name: string, f: (e: unknown) => void): void => { it.page.set(name, [...(it.page.get(name) ?? []), f]); };
  vi.stubGlobal('addEventListener', listen);
  it.p = new Pastimes({
    bank: it.bank, canvas: { addEventListener: listen, style: {}, getBoundingClientRect: () => ({ left: 0, top: 0, width: 100, height: 100 }) }, scene: new Scene(), mats: {}, session: it.session, input: it.input, players, seats: [stool, ...chairs, ...stools, wing, nook, ...boardside], me: () => it.me, downstairs: () => !it.up, upstairs: () => it.up, lookYaw: () => it.look, near: () => true, coffee: { tick: () => {} }, games: {}, nameOf: (i: number) => ['Fox', 'Owl', 'Cat'][i],
    hud: { currentLayout: 'qwerty', say: (t: string) => { it.said.push(t); }, setChooser: (c: never) => { it.chooser = c; }, setPlaying: (on: boolean) => { it.playing = on; }, setGaming: (on: boolean) => { it.gaming = on; }, setHolding: (...h: unknown[]) => { it.holding = h; }, setOffer: (t: string | null) => { it.offer = t; } },
    sounds: { noise: (n: string) => { it.noises.push(n); }, run: () => {}, openPiano: () => { it.opened++; }, note: (n: number, _hard: number, _at: unknown, late: number) => { it.struck.push(n); it.late.push(late); return { off: () => { it.off++; } }; } },
  } as never);
  if (pays === 'house') { const { jack, roulette, darts, slots } = it.p as unknown as Record<string, Game>; it.p.hearSlots(emptySlots('house')); it.p.hearTable(emptyTable('house')); it.p.hearWheel(emptyWheel('house')); it.p.hearDarts(emptyMatch('house')); jack.takeOver(); roulette.takeOver(); darts.takeOver(); slots.takeOver(); }
  it.keys = grand.made;
  return it;
}
type House = ReturnType<typeof house>;
let h: House;
beforeEach(() => { vi.useFakeTimers(); vi.stubGlobal('window', globalThis); h = house(); return () => { vi.useRealTimers(); vi.unstubAllGlobals(); }; });
const toBar = (x = h): void => { x.me.x = ARCH.x; x.me.z = GROUND_FLOOR.z0 + 0.6; };
const toCoffee = (): void => { h.up = true; h.me.x = COFFEE_BAR.x; h.me.z = COFFEE_BAR.z - 0.6; };
const toMiniBar = (): void => { h.up = true; h.me.floor = 3.4; h.me.x = COUNTERS.above.x + 1; h.me.z = COUNTERS.above.z; };
const glass = (more = {}): Hold => ({ what: 'glass', which: 0, left: 1, sip: null, toast: null, ...more });

describe('the bar', () => {
  it('serves only those who stand at it', () => {
    expect(h.p.prompt(null)).toBeNull(); expect(h.act('interact')).toEqual([false]); expect(h.p.busy).toBe(false);
    toBar(); expect(h.p.prompt(null)!.text).toBe('Order a drink'); h.me.seat = wing; expect(h.p.prompt(null)).toBeNull();
    h.me.seat = null; h.up = true; expect(h.p.prompt(null)).toBeNull();
  });
  it('shows its drinks one after another, round and round, and never a coffee', () => {
    toBar(); h.act('interact'); expect(h.p.still).toBe(true); expect(h.p.facing).toBe(Math.PI);
    const names = MENUS.order.map(() => { const { name } = h.chooser!; h.act('right'); return name; });
    expect(names).toEqual(DRINKS.filter((d) => !d.hot).map((d) => d.name)); expect(h.chooser!.name).toBe(names[0]); h.act('left'); expect(h.chooser!.name).toBe(names.at(-1));
  });
  it('mixes the one that was chosen and puts it, full, in their hand', () => {
    toBar(); h.act('interact', 'right', 'interact'); expect(h.chooser).toBeNull(); h.go(0.5);
    const { which } = MENUS.order[1]; expect(h.me.hold).toMatchObject({ what: 'mix', which }); expect(h.p.busy).toBe(true);
    expect(h.act('forward', 'interact', 'mic', 'chat', 'pause')).toEqual([true, true, false, false, false]);
    h.go(12); expect(h.me.hold).toMatchObject({ what: 'glass', which, left: 1, sip: null, toast: null }); expect(h.p.busy).toBe(false); expect(h.noises.filter((n) => n === 'pour')).toHaveLength(1); expect(h.said[0]).toMatch(/^R to sip, .*X to put it down$/);
  });
  it('lets them step away with nothing', () => { toBar(); h.act('interact', 'back'); h.go(1); expect([h.chooser, h.me.hold, h.p.busy]).toEqual([null, null, false]); });
  it('waits to mix until they have walked up to it', () => { toCoffee(); h.act('interact'); h.act('interact'); h.me.underWay = true; h.go(2); expect(h.me.hold).toBeNull(); h.me.underWay = false; h.go(0.2); expect(h.me.hold!.what).toBe('mix'); expect(h.me.steps).toHaveLength(1); });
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
  it('turns them to its wall and shows them from behind it', () => {
    toMiniBar(); h.act('interact'); expect(Math.sin(h.p.facing!)).toBeCloseTo(-1); const [to] = h.me.steps as { x: number; z: number; yaw: number }[]; expect(to.x).toBeCloseTo(COUNTERS.above.x + 1.02); expect(to.z).toBeCloseTo(COUNTERS.above.z); expect(Math.sin(to.yaw)).toBeCloseTo(-1);
    const from = new Vector3(), at = new Vector3(); expect(h.p.shot(from, at)).toBe(true); expect(from.x).toBeLessThan(h.me.x - 0.15); expect(from.x).toBeGreaterThan(COUNTERS.above.x + 0.2); expect(from.y).toBeGreaterThan(4); expect(from.distanceTo(at)).toBeLessThan(1.5);
  });
  it('takes them where they stand along the counter, but no further than its ends', () => {
    const { x, z, half } = COUNTERS.above;
    for (const [off, to] of [[0.2, 0.2], [-0.2, -0.2], [0.6, half], [-0.6, -half]]) { toMiniBar(); h.me.z = z + off; h.me.steps = []; const { at } = h.p.prompt(null)!; expect(at.x).toBeCloseTo(x + 0.42); expect(at.z).toBeCloseTo(z + to); h.act('interact'); expect((h.me.steps[0] as { z: number }).z).toBeCloseTo(z + to); h.act('back'); }
  });
  it('is seen from the same side and as near as the bar below', () => {
    const from = new Vector3(), at = new Vector3(), side = Math.sqrt(1.2 - 0.65 ** 2);
    toMiniBar(); h.me.z += 0.2; h.act('interact'); h.p.shot(from, at);
    expect(from.x).toBeCloseTo(h.me.x - 0.65); expect(from.y).toBeCloseTo(4.744); expect(from.z).toBeCloseTo(h.me.z + side); expect(at.x).toBeCloseTo(h.me.x - 0.12); expect(at.y).toBeCloseTo(4.488); expect(at.z).toBeCloseTo(h.me.z + 0.04); h.act('back');
    h.up = false; h.me.floor = 0; toBar(); h.me.x += 0.3; h.me.z = GROUND_FLOOR.z0 + 1; h.act('interact'); h.p.shot(from, at);
    expect(from.x).toBeCloseTo(h.me.x - side); expect(from.y).toBeCloseTo(1.344); expect(from.z).toBeCloseTo(h.me.z - 0.65); expect(at.x).toBeCloseTo(h.me.x - 0.04); expect(at.z).toBeCloseTo(h.me.z - 0.12);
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
    h.act('back'); expect(h.p.eyes).toBe(false); expect(h.me.hold!.what).toBe('book'); h.act('use'); expect(h.p.eyes).toBe(true); h.act('drop'); expect([h.me.hold, h.p.busy]).toEqual([null, false]);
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
  it('deals to whoever sits down alone, and is played by the keys on its plates', () => {
    sit(h); expect([h.p.eyes, h.p.atCards, h.gaming, h.chooser]).toEqual([true, true, true, null]);
    expect(view.made.said!.head).toBe('Press E to play'); expect(view.made.plates.map((p) => [p!.keys.join(), p!.says, p!.lit])).toEqual([['E', 'Play', true], ['A,D', 'Bet 10', true], ['S', 'Get up', true]]);
    h.act('interact'); expect(last(h).hand).toBe(1); expect(last(h).sides[2]!.cards).toHaveLength(2); expect(last(h).sides.filter(Boolean)).toHaveLength(1);
    for (let i = 0; i < 9 && last(h).turn === 2; i++) { expect(view.made.said!.lines[0]).toMatch(/^Press [ERX]$/); expect(view.made.plates[1]).toMatchObject({ keys: ['R'], says: 'Stop', lit: true }); expect(view.made.plates.filter((p) => p?.best).map((p) => `Press ${p!.keys[0]}`)).toEqual([view.made.said!.lines[0]]); h.act('use'); }
    expect(last(h).sides[2]!.won).not.toBeNull(); h.act('back'); expect(h.me.got).toBe(1); h.go(0.05); expect([h.p.busy, h.gaming, view.made.said]).toEqual([false, false, null]);
  });
  it('changes the bet with left and right, but not below ten or above what they have', () => {
    sit(h); h.act('left'); expect(last(h).sides[2]!.stake).toBe(10); h.act('right', 'right', 'right'); expect(last(h).sides[2]!.stake).toBe(50); expect(view.made.plates[1]!.says).toBe('Bet 50'); h.act('interact'); expect(last(h).sides[2]!.bet).toBe(50);
  });
  it('turns the hint card over with the way forward, and does nothing while the cards are still flying', () => {
    sit(h); h.act('forward'); expect(view.made.folded).toBe(1); view.made.settling = true; h.act('interact'); expect(last(h).hand).toBe(0); view.made.settling = false; h.act('interact'); expect(last(h).hand).toBe(1);
  });
  it('does with a click what the plate says, and frees the mouse for it', () => {
    const click = (plate: number, button = 0): void => { view.made.plate = plate; const c = (h.p as unknown as { h: { canvas: unknown } }).h.canvas; h.p.place3d(new PerspectiveCamera(), 0.05); for (const f of h.page.get('pointerdown')!) f({ target: c, pointerType: 'mouse', button, clientX: 0, clientY: 0 }); };
    sit(h); expect(h.p.mouse).toBe(true); click(-1); expect(last(h).hand).toBe(0); click(1); expect(last(h).sides[2]!.stake).toBe(20); click(1, 2); expect(last(h).sides[2]!.stake).toBe(10); click(1); click(1); expect(last(h).sides[2]!.stake).toBe(50); click(1); expect(last(h).sides[2]!.stake).toBe(20); click(0); expect(last(h).hand).toBe(1);
    while (last(h).turn === 2) click(1); expect(last(h).sides[2]!.won).not.toBeNull(); click(2); expect(h.me.got).toBe(1);
  });
  it('is asked of the host by a guest, and only what may be played', () => {
    const g = house(true, false); g.me.seat = chairs[1]; g.go(0.05); g.p.hearTable({ ...emptyTable('house'), sides: [null, newSide(), null, null] });
    g.act('use', 'drop', 'left'); expect(g.asked).toEqual([]); g.act('interact', 'right'); expect(g.asked).toEqual([MOVES.indexOf('deal'), MOVES.indexOf('more')]); expect(g.tables).toEqual([]);
  });
  it('is dealt by the host for a guest who sits there, and for nobody who does not', () => {
    h = house(true, true); h.players[1].seat = chairs[3]; h.go(0.05); h.tables.length = 0; h.p.asked(2, MOVES.indexOf('deal')); expect(h.tables).toEqual([]); h.p.asked(1, MOVES.indexOf('deal')); expect(last(h).sides[3]!.cards).toHaveLength(2);
    h.p.arrived(2); expect(h.tables.at(-1)![1]).toBe(2); h.players[1].present = false; h.go(0.05); expect(last(h).sides).toEqual([null, null, null, null]);
  });
  it('waits for everybody to bet, but no longer than the sand, and stays for whoever does not answer', () => {
    h = house(true, true); h.players[1].seat = chairs[0]; sit(h); h.act('interact'); expect(last(h).hand).toBe(0); expect(view.made.said!.head).toBe('You are in');
    h.go(14); expect(last(h).hand).toBe(0); h.go(2); expect(last(h).hand).toBe(1); expect(last(h).sides[0]!.cards).toEqual([]); expect(last(h).sides[2]!.cards).toHaveLength(2);
    if (last(h).turn === 2) { h.go(28); expect(last(h).turn).toBe(2); h.go(3); expect(last(h).turn).toBe(-1); expect(last(h).sides[2]!.cards).toHaveLength(2); }
  });
  it('stays as it lies when the host changes', () => {
    h = house(true, false); h.players[1].seat = chairs[0];
    const t: Table = { hand: 5, pays: 'house', look: 0, sides: [{ ...newSide(), cards: [3, 4], done: false, chips: 70, bet: 10 }, null, null, null], house: [20, 30], hidden: true, turn: 0 };
    h.p.hearTable(t); h.go(0.05); h.session.isHost = true; h.go(0.05); h.p.asked(1, MOVES.indexOf('hit')); const now = last(h);
    expect(now.hand).toBe(5); expect(now.sides[0]!.cards.slice(0, 2)).toEqual([3, 4]); expect(now.sides[0]!.cards).toHaveLength(3); expect(new Set([...now.sides[0]!.cards, ...now.house]).size).toBe(3 + now.house.length);
  });
  it('shows their hands on it, theirs and everybody else\u2019s, moving when they play', () => {
    h = house(true, true); h.players[1].seat = chairs[0]; expect(h.p.bodiless).toBe(false); sit(h); expect([h.me.hands!.busy, h.players[1].hands!.busy, h.players[2].hands]).toEqual([false, false, null]);
    h.p.asked(1, MOVES.indexOf('deal')); h.go(0.05); expect([h.me.hands!.busy, h.players[1].hands!.busy]).toEqual([false, true]); h.go(2); expect(h.players[1].hands!.busy).toBe(false); h.act('interact'); h.go(0.05); expect(h.me.hands!.busy).toBe(true); h.go(2);
    if (last(h).turn >= 0) { const by = last(h).turn, who = by === 0 ? h.players[1] : h.me; if (by === 0) h.p.asked(1, MOVES.indexOf('stand')); else h.act('use'); h.go(0.05); expect(who.hands!.busy).toBe(true); }
    h.me.seat = null; h.go(0.05); expect(h.me.hands).toBeNull();
  });
  it('has its rules lying on it, for whoever stands by', () => {
    h.me.x = BOOKLET.x; h.me.z = BOOKLET.z + 0.6; expect(h.p.prompt(null)!.text).toBe('Read how to play'); h.act('interact'); expect(h.me.hold).toEqual({ what: 'book', which: BOOKS.findIndex((b) => b.title === 'How to Play Blackjack') }); expect(h.p.still).toBe(true);
  });
});

describe('the roulette table', () => {
  const sit = (x: House, i = 0): void => { x.me.x = STOOLS[i].x; x.me.z = STOOLS[i].z; x.me.seat = stools[i]; x.go(0.05); };
  const last = (x: House): Wheel => x.wheels.at(-1)![0];
  it('takes its place at the wheel by itself, frees the mouse, and bets with the keys', () => {
    sit(h); expect([h.p.atCards, h.p.mouse, h.p.still, h.unlocks]).toEqual([true, true, false, 1]); expect(last(h).sides[0]!.who).toBe(0); expect(SPOTS[rim.made.cursor].says).toBe('Red'); rim.made.cursor = SPOTS.findIndex((s) => s.kind === 'number' && s.covers[0] === 17);
    h.act('interact', 'right', 'interact', 'drop'); expect(staked(last(h).sides[0]!.bets)).toBe(10); expect(SPOTS[rim.made.cursor].covers).toEqual([17, 20]); expect(rim.made.said!.head).toBe('17 or 20'); h.act('view'); expect(rim.made.folded).toBe(1);
    h.act('use'); expect(last(h).rolling).toBe(true); expect(rim.made.said!.head).toBe('Watch the ball'); h.go(10); expect(last(h).rolling).toBe(false); expect(last(h).sides[0]!.won).not.toBeNull(); expect(rim.made.said!.lines[0]).toMatch(/red|black|Zero/);
    h.act('left'); expect(rim.made.said!.head).toBe('17, black'); h.act('use'); expect(staked(last(h).sides[0]!.bets)).toBe(10); h.act('jump'); h.go(0.05); expect([h.me.seat, h.p.busy, h.p.mouse, h.locks]).toEqual([null, false, false, 1]); expect(last(h).sides[0]).toBeNull();
  });
  it('lets go of the cards for whoever goes from one table to the other', () => { h.me.seat = chairs[1]; h.go(0.05); expect(view.made.said).not.toBeNull(); sit(h); expect(view.made.said).toBeNull(); expect(rim.made.said).not.toBeNull(); expect(h.p.mouse).toBe(true); });
  it('has a hand put each chip down and take it back', () => { sit(h); expect(h.me.hands!.busy).toBe(false); h.act('interact'); expect(h.me.hands!.busy).toBe(true); h.go(2); expect(h.me.hands!.busy).toBe(false); h.act('drop'); expect(h.me.hands!.busy).toBe(true); h.act('jump'); h.go(0.05); expect(h.me.hands).toBeNull(); });
  it('moves on while a key is held', () => { sit(h); h.act('right'); const once = rim.made.cursor; h.heldKeys.add('right'); h.go(0.2); expect(rim.made.cursor).toBe(once); h.go(0.6); expect(rim.made.cursor).not.toBe(once); h.heldKeys.clear(); });
  it('asks the host, once a moment, until it has a place', () => {
    h = house(true, false); sit(h); expect(h.bets).toEqual([[ASKS.indexOf('join'), 0]]); h.go(1); expect(h.bets).toHaveLength(1); h.go(1); expect(h.bets).toHaveLength(2); expect(h.wheels).toEqual([]);
    h.p.hearWheel({ spin: 0, pays: 'house', look: 0, number: null, rolling: false, last: [], sides: [{ who: 0, chips: 100, bets: [], before: [], ready: false, won: null }, null, null, null, null, null] }); h.go(3); expect(h.bets).toHaveLength(2); h.act('interact'); expect(h.bets.at(-1)).toEqual([ASKS.indexOf('put'), rim.made.cursor]);
  });
  it('is kept by the host, who listens only to those beside it and lets go of those who walk off', () => {
    h = house(true, true); h.p.askedBet(1, 0, 0); expect(h.wheels).toEqual([]); h.players[1].x = WHEEL.x; h.players[1].z = WHEEL.z - 1.4; h.p.askedBet(1, 0, 0); expect(last(h).sides[0]!.who).toBe(1); h.p.askedBet(1, 1, 5); expect(last(h).sides[0]!.bets).toEqual([[5, 10]]);
    h.wheels.length = 0; h.p.arrived(2); expect(h.wheels.map(([, to]) => to)).toEqual([2]); h.players[1].x = 40; h.go(0.05); expect(last(h).sides[0]).toBeNull();
  });
  it('has room for three more behind the stools once those are taken', () => {
    h = house(true, true); h.me.x = WHEEL.x; h.me.z = WHEEL.z - 1.3; expect(h.p.prompt(null)).toBeNull(); stools.forEach((s, i) => { s.occupant = `${i}`; }); expect(h.p.prompt(null)!.text).toBe('Bet standing up');
    h.act('interact'); h.go(0.05); expect([h.p.atCards, h.p.still]).toEqual([true, true]); expect(h.me.steps).toHaveLength(1); expect(last(h).sides[0]!.who).toBe(0); h.act('jump'); expect(h.p.still).toBe(false); expect(h.me.got).toBe(0); stools.forEach((s) => { s.occupant = null; });
  });
  it('keeps the number, the win and the purse back until the ball is down on the screen, however early the cashier pays', () => {
    h = house(); sit(h); h.act('interact', 'use'); rim.made.falling = true; const wheel = (): Wheel => (h.p as unknown as { roulette: { wheel: Wheel } }).roulette.wheel;
    h.go(12); expect(last(h).rolling).toBe(false); expect(wheel().rolling).toBe(true); expect(rim.made.said!.head).toBe('Watch the ball'); const asked = h.wheels.length; h.act('use'); h.go(1); expect(h.wheels).toHaveLength(asked);
    rim.made.falling = false; h.go(0.1); expect(wheel().rolling).toBe(false); expect(rim.made.said!.lines[0]).toMatch(/red|black|Zero/);
  });
  it('has its own rules lying on it', () => { h.me.x = WHEEL_BOOK.x - 0.3; h.me.z = WHEEL_BOOK.z + 0.4; expect(h.p.prompt(null)!.text).toBe('Read how to play'); h.act('interact'); expect(h.me.hold).toEqual({ what: 'book', which: BOOKS.findIndex((b) => b.title === 'How to Play Roulette') }); });
});

describe('the slot machine', () => {
  const stand = (x: House): void => { x.me.x = AT_BANDIT.x; x.me.z = AT_BANDIT.z; x.act('interact'); x.go(0.05); }, last = (x: House): Slots => x.slots.at(-1)![0];
  const draws = (x: House, ...all: Stops[]): void => { (x.p as unknown as { slots: { bandit: { draw: () => Stops } } }).slots.bandit.draw = () => all.shift()!; };
  const soon = async (x: House, s = 0.1): Promise<void> => { for (let t = 0; t < s; t += 0.05) { x.go(0.04); await vi.advanceTimersByTimeAsync(0); } };
  it('is offered to whoever stands before it, frees the mouse, and is left with the space bar', () => {
    h.me.x = AT_BANDIT.x; h.me.z = AT_BANDIT.z; expect(h.p.prompt(null)!.text).toBe('Play the slot machine'); stand(h); expect([h.p.atCards, h.p.mouse, h.p.still, h.me.steps.length]).toEqual([true, true, true, 1]); expect(last(h).sides[0]!.who).toBe(0); expect(arm.made.plates.map((p) => p?.says)).toEqual(['Pull the lever', 'Bet 10', undefined, 'Leave']);
    h.act('jump'); h.go(0.05); expect([h.p.atCards, h.p.mouse, h.locks]).toEqual([false, false, 1]); expect(last(h).sides[0]).toBeNull(); expect(arm.made.said).toBeNull();
  });
  it('has its own rules on the wall beside it, with the odds that are true', () => { h.me.x = BANDIT_BOOK.x - 0.6; h.me.z = BANDIT_BOOK.z - 0.1; expect(h.p.prompt(null)!.text).toBe('Read how to play'); h.act('interact'); const which = BOOKS.findIndex((b) => b.title === 'How to Play the Midnight Bell'), all = BOOKS[which].text.join(' '); expect(h.me.hold).toEqual({ what: 'book', which }); expect(all).toContain(`gives back ${Math.round(100 - KEEPS * 100)} and keeps ${Math.round(KEEPS * 100)}`); for (const p of PRIZES) expect(all).toContain((p.times * 10).toLocaleString('en')); });
  it('takes the bet that is chosen, and says nothing of the prize until the reels have stopped', () => {
    stand(h); draws(h, [0, 0, 0]); h.act('right'); expect(arm.made.plates[1]!.says).toBe('Bet 20'); h.act('interact'); expect(last(h)).toMatchObject({ pull: 1, sides: [{ bet: 20, back: 2000 }] }); expect(arm.made.said!.head).toBe('20 chips in'); expect(JSON.stringify(arm.made.said)).not.toContain('2,'); expect(arm.made.plates[0]!.lit).toBe(false);
    h.act('interact', 'right', 'left'); expect(last(h).pull).toBe(1); arm.made.stops(0, 2000); expect(arm.made.said).toEqual({ head: 'Three moons: 2,000 chips', lines: ['You have 2,980 chips'] }); expect(h.noises).toContain('bell'); h.act('left'); expect(arm.made.said!.head).toBe('10 chips a pull'); expect(arm.made.plates[1]!.says).toBe('Bet 10');
  });
  it('does with a click what the plate or the lever says', () => {
    stand(h); draws(h, [0, 0, 0]); (h.p as unknown as { camera: unknown }).camera = new PerspectiveCamera(); const click = (on: string | number | null): void => { arm.made.on = on; h.page.get('pointerdown')!.forEach((f) => f({ target: (h.p as unknown as { h: { canvas: unknown } }).h.canvas, clientX: 5, clientY: 5, button: 0 })); };
    click(null); expect(last(h).pull).toBe(0); click(1); expect(arm.made.plates[1]!.says).toBe('Bet 20'); click('lever'); expect(last(h).sides[0]!.bet).toBe(20); arm.made.stops(0, 2000); click(3); expect(last(h).sides[0]).toBeNull();
  });
  it('has a hand on the lever while it goes down, of whoever pulls it', () => { h = house(true, true); const p = h.players[1]; p.x = AT_BANDIT.x; p.z = AT_BANDIT.z; h.p.askedPull(1, PULLS.indexOf('join'), 0); h.go(0.2); expect(p.hands).toBeNull(); arm.made.busy = true; h.go(0.3); expect(p.hands).not.toBeNull(); p.x = 40; h.go(0.05); expect(p.hands).toBeNull(); expect(last(h).sides[0]).toBeNull(); });
  it('says why the lever stays up when the bet is more than what is left', async () => { h = house(false, true, 'chips'); h.bank.chips = 60; h.bank.bandit = new Bandit(() => [1, 1, 1], false); stand(h); await soon(h); h.act('left'); h.act('interact'); await soon(h); arm.made.stops(-1, 0); expect(arm.made.said).toEqual({ head: 'Nothing this time', lines: ['You have 10 chips'] }); h.act('interact'); await soon(h); expect(h.bank.bandit.state.pull).toBe(1); expect(arm.made.said).toEqual({ head: 'Not enough for that', lines: ['You have 10 chips', 'A smaller bet will do'] }); });
  it('is for one at a time, kept by the host, who listens only to those before it', () => {
    h = house(true, true); h.p.askedPull(1, 0, 0); expect(h.slots).toEqual([]); h.players[1].x = AT_BANDIT.x; h.players[1].z = AT_BANDIT.z; h.p.askedPull(1, 0, 0); expect(last(h).sides[0]!.who).toBe(1); h.me.x = AT_BANDIT.x - 0.2; h.me.z = AT_BANDIT.z; expect(h.p.prompt(null)?.text).not.toBe('Play the slot machine'); h.slots.length = 0; h.p.arrived(2); expect(h.slots.map(([, to]) => to)).toEqual([2]);
  });
  it('asks the host for the machine once a moment, and for nothing more', () => { h = house(true, false); stand(h); expect(h.pulls).toEqual([[PULLS.indexOf('join'), 0]]); h.go(1); expect(h.pulls).toHaveLength(1); h.go(1); expect(h.pulls).toHaveLength(2); h.act('interact'); expect(h.pulls).toHaveLength(2); expect(h.slots).toEqual([]); });
  it('plays for the chips of the day, then for coins, and the server draws the reels', async () => {
    h = house(false, true, 'chips'); stand(h); await soon(h); expect(h.bank.plays_).toEqual([{ game: 'slots', pays: 'chips', what: 'join', at: 0, spot: 0 }]); expect(arm.made.said!.lines[0]).toBe('You have 1,000 chips'); h.act('interact'); await soon(h); expect(h.bank.plays_.at(-1)).toMatchObject({ what: 'pull', spot: 0 }); expect(h.bank.bandit.state.pull).toBe(1); expect(last(h).pull).toBe(0); expect(arm.made.shown.at(-1)).toEqual([1, false]);
    h.act('subtitles'); expect(last(h).pays).toBe('chips'); arm.made.stops(0, 1000); h.act('subtitles'); await soon(h); expect(last(h).pays).toBe('coins'); expect(arm.made.said!.head).toBe('10 coins a pull'); expect(arm.made.plates[2]!.says).toBe('Play for chips');
  });
  it('does not let the counter tell the prize before the reels do', async () => { h = house(false, true, 'chips'); stand(h); await soon(h); h.act('subtitles'); await soon(h); h.bank.coins = 1090; h.act('interact'); await soon(h, 1); expect(h.bank.counted).not.toContain(1090); arm.made.stops(0, 1000); await soon(h); expect(h.bank.counted.at(-1)).toBe(1090); });
  it('asks for the age before coins, and lends chips when nobody answers', async () => {
    h = house(false, true, 'chips'); h.bank.grown = false; stand(h); await soon(h); h.act('subtitles'); await soon(h); expect(arm.made.said!.head).toBe('Are you 18 or older?'); h.act('interact'); await soon(h); expect(h.bank.bandit.state.pull).toBe(0); expect(arm.made.said!.head).toBe('10 coins a pull');
    h = house(false, true, 'chips'); h.bank.away = true; stand(h); await soon(h, 0.4); expect(last(h).pays).toBe('house'); draws(h, [1, 1, 1]); h.act('interact'); expect(last(h).pull).toBe(1);
  });
  it('lets the lever up again when the pull did not happen', async () => { h = house(false, true, 'chips'); stand(h); await soon(h); h.bank.bandit.ask = () => false; h.act('interact'); expect(arm.made.busy).toBe(true); await soon(h, 0.8); expect(arm.made.busy).toBe(false); });
});

describe('playing for coins', () => {
  beforeEach(() => { h = house(false, true, 'chips'); });
  const sit = async (x: House, i = 2): Promise<void> => { x.me.seat = chairs[i]; x.go(0.05); await soon(x); }, stool0 = async (x: House): Promise<void> => { x.me.x = STOOLS[0].x; x.me.z = STOOLS[0].z; x.me.seat = stools[0]; x.go(0.05); await soon(x); };
  const soon = async (x: House, s = 0.1): Promise<void> => { for (let t = 0; t < s; t += 0.05) { x.go(0.04); await vi.advanceTimersByTimeAsync(0); } }, does = async (x: House, ...a: Action[]): Promise<void> => { for (const one of a) { x.act(one); await soon(x); } };
  const asked = (x: House): string[] => x.bank.plays_.map((p) => p.what), base = (x: House): Table => x.tables.at(-1)![0];
  it('is for the chips of the day until they choose their coins, and the cards come from the server', async () => {
    await sit(h); expect(h.bank.plays_).toEqual([{ game: 'blackjack', pays: 'chips', what: 'join', at: 2, spot: 0 }]); expect(view.made.said!.foot).toBe('C plays for coins'); expect(view.made.said!.lines.at(-1)).toBe('You have 1000 chips left today.'); await does(h, 'interact'); expect(h.bank.dealer.table.sides[2]!.cards).toHaveLength(2); expect(base(h).hand).toBe(0); expect(h.bank.counted).toEqual([]);
    h = house(false, true, 'chips'); await sit(h); await does(h, 'subtitles'); expect(base(h).pays).toBe('coins'); expect(view.made.minted).toBe(true); expect(h.bank.plays_.slice(1).map((p) => [p.pays, p.what])).toEqual([['chips', 'leave'], ['coins', 'join']]);
    expect(view.made.said!.lines.at(-1)).toBe('You play for your own 100 coins.'); h.bank.coins = 90; await does(h, 'interact'); expect(asked(h)).toContain('deal'); expect(base(h).hand).toBe(1); expect(base(h).sides[2]!.cards).toEqual([]); expect(h.bank.dealer.table.sides[2]!.cards).toHaveLength(2); expect(h.bank.counted.at(-1)).toBe(90);
  });
  it('goes back to chips, and gets up from the coins, but not in the middle of a hand', async () => {
    await sit(h); await does(h, 'subtitles', 'interact'); if (h.bank.dealer.table.turn >= 0) { await does(h, 'subtitles'); expect(base(h).pays).toBe('coins'); await does(h, 'use'); }
    await does(h, 'subtitles'); expect(base(h).pays).toBe('chips'); expect(asked(h).slice(-2)).toEqual(['leave', 'join']); expect(view.made.minted).toBe(false); await does(h, 'interact'); expect(h.bank.dealer.table.sides[2]!.cards).toHaveLength(2);
  });
  it('asks once whether they are grown up, and lets nobody play before', async () => {
    h.bank.grown = false; await sit(h); await does(h, 'subtitles'); expect(view.made.said!.head).toBe('Are you 18 or older?'); expect(view.made.plates[0]).toEqual({ keys: ['E'], says: 'Yes, I am', lit: true }); await does(h, 'use', 'right'); expect(asked(h)).toEqual(['join', 'leave', 'join']); await does(h, 'interact'); expect(asked(h).at(3)).toBe('grown'); expect(view.made.said!.head).toBe('Press E to play');
  });
  it('says what is in the way: no name, no coins, enough lost, or nobody at the desk', async () => {
    const says = async (change: Partial<Cashier>): Promise<string> => { h = house(false, true, 'chips'); Object.assign(h.bank, change); await sit(h); await does(h, 'subtitles'); await does(h, 'interact'); expect(h.bank.dealer.table.sides[2]?.cards ?? []).toEqual([]); return view.made.said!.head; };
    expect(await says({ signedIn: false })).toBe('Whose coins are these?'); expect(h.bank.plays_.filter((p) => p.pays === 'coins' && p.what === 'join')).toEqual([]);  expect(await says({ coins: 5, may: 5 })).toBe('The purse is empty'); expect(await says({ may: 0 })).toBe('Enough for today');
  });
  it('comes back by itself once the cashier answers again, without asking all the time', async () => { await sit(h); await does(h, 'subtitles'); h.bank.away = true; const n = asked(h).length; await does(h, 'right'); expect(view.made.said!.head).toBe('One moment'); await soon(h, 3); expect(asked(h)).toHaveLength(n + 1); h.bank.away = false; await soon(h, 3); expect(view.made.said!.head).toBe('Press E to play'); expect(base(h).pays).toBe('coins'); });
  it('goes on with chips lent by the house when the cashier stays away, and back to their own when there is an answer', async () => {
    h.bank.away = true; await sit(h); await soon(h, 0.3); expect(base(h).pays).toBe('house'); expect(view.made.said!.lines.at(-1)).toBe('The house lends you 100 chips.'); await does(h, 'interact'); expect(base(h).sides[2]!.cards).toHaveLength(2); while (base(h).turn >= 0) await does(h, 'use');
    await soon(h, 70); expect(base(h).pays).toBe('house'); h.bank.away = false; await soon(h, 80); expect(base(h).pays).toBe('chips'); await soon(h, 1); expect(view.made.said!.lines.at(-1)).toBe('You have 1000 chips left today.');
  });
  it('stays at the table where their cards are, whatever the others say', async () => {
    h = house(true, false, 'chips'); await sit(h, 1); h.p.hearTable({ ...emptyTable(), sides: [null, newSide(), null, null] }); await soon(h, 0.3); await does(h, 'interact'); if (h.bank.dealer.table.turn >= 0) { h.p.hearTable({ ...emptyTable('coins'), sides: [null, newSide(), null, null] }); await soon(h, 1); expect(asked(h)).not.toContain('leave'); await does(h, 'use'); await soon(h, 1); expect(asked(h)).toContain('leave'); expect(h.bank.pays).toBe('coins'); }
    h.p.hearTable({ ...emptyTable('house'), sides: [null, newSide(), null, null] }); await soon(h, 1); expect(asked(h).filter((w) => w === 'leave').length).toBeLessThan(2);
  });
  it('says so when the chips of the day are gone', async () => { h.bank.chips = 0; await sit(h); expect(view.made.said!.head).toBe('No chips left today'); });
  it('looks again when the sand has run out, and now and then while they sit, but not from across the house', async () => {
    h.bank.rest = 5000; await sit(h); await does(h, 'subtitles'); const n = asked(h).length; await soon(h, 4); expect(asked(h)).toHaveLength(n); h.bank.rest = null; await soon(h, 3); expect(asked(h).slice(n)).toEqual(['look']); await soon(h, 26); expect(asked(h).slice(n)).toEqual(['look', 'look']);
    h = house(true, false, 'chips'); h.me.x = 60; h.p.hearTable({ ...emptyTable('coins'), look: 3 }); h.me.x = JACK.x; await soon(h, 1); expect(asked(h)).toEqual([]); h.me.x = 60; const sides = [newSide(), null, null, null]; h.p.hearTable({ ...emptyTable('coins'), sides, look: 3 }); await soon(h, 6); expect(asked(h)).toEqual([]); h.me.x = JACK.x; h.me.z = JACK.z + 2; await soon(h, 1); expect(asked(h)).toEqual(['look']); h.p.hearTable({ ...emptyTable('coins'), sides, look: 4 }); await soon(h, 1); expect(asked(h)).toEqual(['look', 'look']);
  });
  it('tells the others to look when something was played, and only when others are there', async () => {
    h = house(true, false, 'chips'); await sit(h, 1); h.p.hearTable({ ...emptyTable('coins'), look: 1, sides: [null, newSide(), null, null] }); await soon(h, 0.3); await does(h, 'right'); expect(h.asked).toContain(MOVES.indexOf('stir')); const n = h.asked.length; await does(h, 'interact'); expect(h.asked.length).toBe(n + 1);
    h = house(false, true, 'chips'); await sit(h); await does(h, 'subtitles', 'right'); expect(base(h).look).toBe(0);
  });
  it('believes nothing odd', async () => { h.bank.plays = async () => ({ coins: 5, table: { v: 1, rest: null, mine: 2, grown: true, may: 9, state: { hand: 'x' } } }); await sit(h); await soon(h, 0.3); expect(base(h).pays).toBe('house'); expect(view.made.said!.lines.at(-1)).toBe('The house lends you 100 chips.'); expect(h.bank.counted).toEqual([]); });
  it('is dealt one card for one press, however fast they press', async () => { await sit(h); await does(h, 'subtitles'); h.act('interact', 'interact', 'interact'); await soon(h); expect(asked(h).filter((w) => w === 'deal')).toHaveLength(1); expect(asked(h)).not.toContain('hit'); });
  it('works the same way at the wheel', async () => {
    await stool0(h); await does(h, 'interact', 'subtitles'); expect(h.wheels.at(-1)![0].pays).toBe('chips'); await does(h, 'drop', 'subtitles'); expect(h.wheels.at(-1)![0].pays).toBe('coins'); expect(rim.made.minted).toBe(true); await does(h, 'interact', 'interact'); expect(staked(h.bank.croupier.wheel.sides[0]!.bets)).toBe(20); expect(h.wheels.at(-1)![0].sides[0]!.bets).toEqual([]);
    await does(h, 'subtitles'); expect(h.wheels.at(-1)![0].pays).toBe('coins'); await does(h, 'use'); expect(h.bank.croupier.wheel.rolling).toBe(true); expect(rim.made.said!.head).toBe('Watch the ball'); h.act('jump'); await soon(h); expect(asked(h).at(-1)).toBe('leave'); expect(h.wheels.at(-1)![0].pays).toBe('chips');
  });
  it('asks for the age at the wheel too', async () => { h.bank.grown = false; await stool0(h); await does(h, 'subtitles'); expect(rim.made.said!.head).toBe('Are you 18 or older?'); await does(h, 'interact'); expect(h.bank.grown).toBe(true); expect(staked(h.bank.croupier.wheel.sides[0]!.bets)).toBe(0); });
});

describe('the cashier', () => {
  const soon = async (s = 0.1): Promise<void> => { for (let t = 0; t < s; t += 0.05) { h.go(0.04); await vi.advanceTimersByTimeAsync(0); } }, walk = async (): Promise<void> => { h.me.x = BEFORE_DESK.x; h.me.z = BEFORE_DESK.z; h.act('interact'); await soon(); }, asked = (of = 'coins'): string[] => h.bank.plays_.filter((p) => p.pays === of).map((p) => p.what);
  it('opens their account at the window, and takes no chair at any table for it', async () => {
    h.me.x = BEFORE_DESK.x; h.me.z = BEFORE_DESK.z; expect(h.p.prompt(null)!.text).toBe('See your account'); await walk(); expect([h.p.atCards, h.p.still, h.p.facing, h.me.steps.length]).toEqual([true, true, -Math.PI / 2, 1]);
    expect(h.bank.plays_).toEqual((['chips', 'coins'] as const).map((pays) => ({ game: 'blackjack', pays, what: 'look', at: 63, spot: 0 }))); expect(h.bank.counted).toEqual([100]); expect(h.me.hands).not.toBeNull(); expect(h.act('interact')).toEqual([true]); await soon(); expect(asked()).toEqual(['look']); await soon(26); expect(asked()).toEqual(['look', 'look']);
    h.act('back'); await soon(30); expect([h.p.atCards, h.me.hands, asked().length]).toEqual([false, null, 2]);
  });
  it('writes down there that they are 18, once', async () => { h.bank.grown = false; await walk(); expect(slip.made.plates.map((p) => p?.says)).toEqual(['I am 18', 'Step away']); h.act('interact'); await soon(); h.act('interact'); await soon(); expect(asked()).toEqual(['look', 'grown']); });
  it('counts the chips of whoever has no name, and asks for no coins of theirs', async () => { h.bank.signedIn = false; await walk(); await soon(30); expect([asked(), asked('chips')]).toEqual([[], ['look', 'look']]); expect(h.bank.counted).toEqual([]); });
  it('says what they have and what may be lost, whatever there is to say', () => {
    const key = (): string => 'E', coins = (n: number, may: number, grown = true): string[] => { const { big, lines } = tellCoins({ coins: n, may, grown }, key); return [big, lines[0]]; };
    expect(coins(480, 180)).toEqual(['480 coins', 'You may lose 180 of them today.']); expect(coins(1, 1)).toEqual(['1 coin', 'Too few to bet. A bet takes ten.']); expect(coins(480, 0)).toEqual(['480 coins', 'You have lost 200. Enough for today.']); expect(coins(480, 180, false)).toEqual(['480 coins', 'To bet them you must be 18.']);
    expect((['closed', 'sign', 'asking', 'away'] as const).map((s) => tellCoins(s, key).big)).toEqual(['1 a minute', 'No name yet', '...', 'One moment']);
    expect([tellChips(950, 'Fox'), tellChips(0, ''), tellChips('away', '')].map((p) => [p.head, p.big, p.lines[0]])).toEqual([['Fox', '950 chips', 'Free, for every game here.'], ['Your chips', '0 chips', 'All gone for today.'], ['Your chips', 'One moment', 'The cashier has stepped out.']]);
  });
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
  it('keeps three darts until they walk up and fetch them', () => {
    step(h); for (let i = 0; i < 3; i++) throwIt(h); expect(beds(h)).toBe(3); h.act('interact'); h.go(0.2); expect(beds(h)).toBe(3); expect(oche.made.aim).toBeNull(); const walked = h.me.steps.length; expect((h.me.steps.at(-1) as { z: number }).z).toBeGreaterThan(LINE.z + 1); h.go(1); expect(beds(h)).toBe(0); expect(h.me.steps.length).toBe(walked + 1); expect((h.me.steps.at(-1) as { z: number }).z).toBeCloseTo(LINE.z);
  });
  it('lets them choose the game, hide the advice and leave, with a hand of their own all the while', () => {
    step(h); expect(h.me.hands).not.toBeNull(); expect(oche.made.held).toBeGreaterThan(0); h.act('use'); expect(last(h).from).toBe(301); expect(oche.slate.head).toBe('301'); h.act('view'); h.go(0.05); expect([oche.made.target, oche.slate.advice]).toEqual([null, '']); h.act('jump'); h.go(0.05); expect([h.p.busy, h.p.still, h.p.zoom, h.me.hands, h.gaming]).toEqual([false, false, 1, null, false]); expect(last(h).sides).toEqual([null, null]); expect(oche.made.aim).toBeNull(); expect(oche.slate.head).toBe('Darts');
  });
  it('is for two, who take turns at the line, and has no place for a third', () => {
    h = house(true, true); h.players[1].x = LINE.x - 1; h.players[1].z = LINE.z; step(h); h.p.askedDart(1, ORDERS.indexOf('join'), 0, 0); expect(last(h).sides.map((s) => s!.who)).toEqual([0, 1]); h.act('right', 'interact'); expect([last(h).stake, last(h).bet]).toEqual([20, null]); h.p.askedDart(1, ORDERS.indexOf('ready'), 0, 0); expect(last(h).bet).toMatchObject({ staked: 20 }); for (let i = 0; i < 4; i++) throwIt(h); h.go(1.5); expect(last(h).turn).toBe(1); expect(h.me.steps.at(-1)).toMatchObject({ x: ASIDE.x, z: ASIDE.z }); throwIt(h); expect(beds(h)).toBe(0); h.go(2); expect(h.p.zoom).toBeLessThan(CALM.far);
    oche.made.flew = []; h.p.askedDart(1, ORDERS.indexOf('throw'), 0, 1030); expect(last(h).sides[1]!.left).toBe(441); expect(oche.made.flew).toEqual([[1, 0, 1030]]); expect(h.players[1].hands).not.toBeNull(); expect(oche.slate.news).toBe('Owl throws');
    const g = house(true, false); g.p.hearDarts(last(h)); g.players[1].x = g.players[0].x = LINE.x; g.players[1].z = g.players[0].z = LINE.z; expect(g.p.prompt(null)).toBeNull();
  });
  it('is kept by the host, who listens only to those beside it and lets go of those who walk off', () => {
    h = house(true, true); h.p.askedDart(1, 0, 0, 0); expect(h.matches).toEqual([]); h.players[1].x = LINE.x; h.players[1].z = LINE.z; h.p.askedDart(1, 0, 0, 0); expect(last(h).sides[0]!.who).toBe(1); h.p.arrived(2); expect(h.matches.at(-1)![1]).toBe(2); h.players[1].x = 50; h.go(0.05); expect(last(h).sides).toEqual([null, null]);
  });
  it('is asked of the host by a guest, whose dart flies once and at once', () => {
    h = house(true, false); step(h); expect(h.orders).toEqual([[0, 0, 0]]); expect(h.matches).toEqual([]); const m: Match = { ...emptyMatch('house'), sides: [{ who: 0, left: 501, legs: 0, last: null, chips: 100, ready: false }, null] }; h.p.hearDarts(m); h.go(0.1); throwIt(h); const [what, x, y] = h.orders.at(-1)!; expect(ORDERS[what]).toBe('throw'); expect(oche.made.flew).toHaveLength(1);
    h.p.hearDarts({ ...m, serial: 1, thrown: 1, darts: [{ x, y }] }); expect(oche.made.flew).toHaveLength(1);
  });
  it('goes on when the host changes', () => { h = house(true, false); h.players[1].x = LINE.x; h.players[1].z = LINE.z; h.go(0.05); h.p.hearDarts({ ...emptyMatch('house'), sides: [{ who: 1, left: 200, legs: 2, last: 60, chips: 100, ready: false }, null], start: 200, thrown: 9 }); h.session.isHost = true; h.go(0.05); h.p.askedDart(1, ORDERS.indexOf('throw'), 0, 0); expect(last(h).sides[0]).toMatchObject({ left: 150, legs: 2 }); });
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
  it('lets them step away with nothing', () => { toTable(h); h.me.hold = glass(); h.act('interact', 'interact', 'back'); expect([h.p.busy, h.me.hold]).toEqual([false, null]); expect(lying(now(h))).toHaveLength(1); });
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

describe('leaving the room', () => {
  it('empties their hands and forgets what was held out', () => { h.me.hold = glass(); h.players[1].x = 0; h.players[1].z = -1; h.p.give(); toBar(); h.p.empty(); expect([h.me.hold, h.p.busy, h.p.saying]).toEqual([null, false, {}]); });
});
describe('what is held, told to the others', () => {
  it('comes out as it went in', () => { for (const x of [glass({ left: 0.5, sip: 0.4 }), { what: 'book', which: 1 }, { what: 'mix', which: 1, t: 1.5 }, { what: 'snack', which: 0, left: 0.25, bite: 0.5 }] as Hold[]) expect(hearHold(tellHold(x), null)).toEqual(x); expect(hearHold(tellHold(null), glass())).toBeNull(); });
  it('is nothing when it makes no sense, and goes on smoothly when it is only a little off', () => { for (const bad of [[1, 99, 1], [2, 99], [5, 99, 1], [9], []]) expect(hearHold(bad, null)).toBeNull(); expect(hearHold([1, 0, 5, 0.6, -1], glass({ sip: 0.5 }))).toMatchObject({ left: 1, sip: 0.5 }); expect(hearHold([1, 0, 1, 0.9, -1], glass({ sip: 0.5 }))).toMatchObject({ sip: 0.9 }); });
});

describe('served where they sit', () => {
  it('a drink on the bar\'s own stools and a book in the wing chair, and nothing anywhere else', () => {
    h.me.seat = seat(ARCH.x + 0.5, GROUND_FLOOR.z0 + 0.8); expect(h.act('use')).toEqual([true]); expect(h.chooser!.confirm).toBe('Order'); h.act('back'); h.me.seat = wing; h.act('use'); expect(h.chooser!.name).toBe(BOOKS[0].title); h.act('back'); h.me.seat = seat(ARCH.x + 5, 0); expect(h.act('use')).toEqual([false]); expect(h.p.busy).toBe(false);
  });
  it('and somebody by the shelf who looks at a chair is offered the chair', () => { h.me.x = SHELVES.x + 1; h.me.z = SHELVES.z; const chair = seat(SHELVES.x + 2, SHELVES.z), shelf = Math.atan2(h.me.x - SHELVES.x, 0); h.look = shelf; expect(h.p.prompt(chair)!.text).toBe('Take a book'); h.look = shelf + Math.PI; expect(h.p.prompt(chair)).toBeNull(); });
  it('with the last thing they had already chosen', () => { toBar(); h.me.hold = glass({ which: MENUS.order[2].which }); h.act('interact'); expect(h.chooser!.name).toBe(DRINKS[MENUS.order[2].which].name); });
});
describe('the view of it', () => {
  const from = new Vector3(), at = new Vector3();
  it('is their own eyes for a book and the cards, close up at the counters, and otherwise left alone', () => {
    expect(h.p.shot(from, at)).toBe(false); toBar(); h.act('interact'); expect(h.p.shot(from, at)).toBe(true); expect(from.distanceTo(at)).toBeLessThan(1.5); expect(from.z).toBeGreaterThan(GROUND_FLOOR.z0); expect(from.z).toBeLessThan(h.me.z); expect(at.y).toBeGreaterThan(0.9); h.act('back');
    h.up = true; for (const [spot, text] of [[COFFEE_BAR, 'coffee'], [POPCORN, 'cart']] as const) { h.me.x = spot.x; h.me.z = spot.z - 0.6; h.me.floor = 4; h.act('interact'); expect(h.p.shot(from, at), text).toBe(true); expect(from.y).toBeGreaterThan(5); expect(from.y).toBeLessThan(6.2); expect(at.y).toBeLessThan(from.y); expect(from.distanceTo(at)).toBeLessThan(2.5); expect(h.p.facing).toBe(0); h.act('back'); } h.me.floor = 0;
    h.up = false; for (const s of chairs) { h.me.seat = s; h.go(0.05); expect(h.p.shot(from, at)).toBe(true); expect(Math.hypot(from.x - s.x, from.z - s.z)).toBeLessThan(0.2); expect(Math.hypot(at.x - JACK.x, at.z - JACK.z)).toBeLessThan(0.7); expect(from.y).toBeGreaterThan(at.y); }
    h.me.seat = null; h.go(0.05); h.me.hold = { what: 'book', which: 0 }; h.me.yaw = 0; h.act('use'); h.p.shot(from, at); expect(at.z).toBeCloseTo(from.z + 1); expect(at.x).toBeCloseTo(from.x);
  });
});
describe('what is held out to them', () => {
  it('is shown while it lasts, and not to somebody whose hands are busy', () => {
    const show = (): string | null => { h.p.place3d(null as never, 0.05); return h.offer; }; h.players[1].x = 0; h.players[1].z = -1; h.players[1].hold = glass(); expect(show()).toBeNull(); h.p.hearGiving(1, [0, 3]); expect(show()).toMatch(/^Take the /); toBar(); h.players[1].x = h.me.x; h.players[1].z = h.me.z + 1; h.act('interact'); expect(show()).toBeNull(); h.act('back'); expect(show()).not.toBeNull(); h.p.hearGiving(1); expect(show()).toBeNull(); h.p.hearGiving(1, [0, 4]); h.p.gone(1); expect(show()).toBeNull();
  });
  it('is told on the screen as something they can give', () => { h.me.hold = glass(); h.go(0.05); expect(h.holding).toEqual(['Sip', 'glass', 'Put it down', '']); h.players[2].x = 0; h.players[2].z = -1; h.go(0.05); expect(h.holding[3]).toBe('Give to Cat'); h.p.give(); h.go(0.05); expect(h.holding[3]).toBe('Keep it'); h.act('drop'); h.go(0.05); expect(h.holding[0]).toBeNull(); });
});
