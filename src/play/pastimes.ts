import { Raycaster, Vector2, Vector3, type Camera, type Ray, type Scene } from 'three';
import { clamp, damp, lerp } from '../core/math';
import type { Action } from '../core/bindings';
import type { Input } from '../core/input';
import { labelFor } from '../core/keyboard-layout';
import { BITE, CHEW, MEET, MIXED, POUR, SHAKE, SIP, SWALLOW, TOAST, type Hold } from '../characters/holding';
import type { Session } from '../net/session';
import type { Player } from '../player/controller';
import { looksAt, type Seat } from '../player/seats';
import type { Materials } from '../render/materials/library';
import type { Hud } from '../ui/hud';
import { COCKTAIL, COFFEE_BAR, COUNTERS, GROUND_FLOOR, POPCORN, UP, type Counter } from '../world/layout';
import { BOOKLET, DARTS_BOOK, WHEEL_BOOK, type GamesRoom, CASHIER, BANDITS, TANK } from '../world/games';
import { FEEDER } from '../world/props/aquarium';
import { CHESS, CHESS_RULES } from '../world/props/chess-table';
import { DESK } from '../world/props/cashier';
import { WHEEL } from '../world/props/wheel-table';
import { BOOKTABLE, PIANO, SHELVES, STOOL, WING } from '../world/parlour';
import { atCounter } from '../world/shop';
import { BAR, MINI_BAR } from '../world/props/bar';
import { BREW, CART, COFFEE, standOff, type CoffeeBar } from '../world/props/refreshments';
import { BeerTap, beforeTap, PINT, SPOUT, tapAt, TAPS } from '../world/props/tap';
import type { HouseSounds, Spot } from '../world/sounds';
import { Blackjack } from './blackjack';
import { BLACKJACK, BOOKS, CHESS_BOOK, DARTS_RULES, ROULETTE, SLOTS_RULES } from './books';
import type { Dealt, Table } from './cards';
import { Chessboard } from './chessboard';
import type { Match as ChessMatch } from './chessmatch';
import { Darts, LINE } from './darts';
import { Desk } from './desk';
import { DRINKS, SIPS } from './drinks';
import { Feeding, standAt } from './feeding';
import { Giving, NEAR } from './giving';
import { Grand } from './grand';
import { Laid } from './laid';
import { HIGHEST, keyAt, LOWEST, NOTE_OF, OCTAVES } from './piano';
import { Reader } from './reader';
import { BESIDE_WHEEL, Roulette } from './roulette';
import { TREATS } from './snacks';
import { fetchSong, SONGS, type Stroke } from './songs';
import type { Match } from './legs';
import type { Wheel } from './wheel';
import type { Slots } from './reels';
import { SlotMachine } from './slots';
import { COME, courseOf, glassX, servedNow, takes, type Order } from './service';
import { emptySpread, lying, Waiter, type Dish as Laying, type Spread, type Thing } from './spread';
import type { Bank } from './cointable';
import type { Game, GameHouse } from './game';

export function tellHold(h: Hold | null): number[] | undefined {
  if (!h) return undefined;
  const two = (n: number): number => Math.round(n * 100) / 100;
  return h.what === 'glass' ? [1, h.which, two(h.left), h.sip === null ? -1 : two(h.sip), h.toast === null ? -1 : two(h.toast)] : h.what === 'book' ? [2, h.which] : h.what === 'mix' ? [3, h.which, two(h.t)] : h.what === 'snack' ? [5, h.which, two(h.left), h.bite === null ? -1 : two(h.bite)] : h.what === 'order' ? [6, h.which, two(h.t)] : h.what === 'polish' ? undefined : [4];
}
export function hearHold(n: readonly number[] | undefined, was: Hold | null): Hold | null {
  const [what, which = 0, left = 0, sip = -1, toast = -1] = n ?? [];
  const on = (t: number, had: number | null | undefined): number | null => (t < 0 ? null : typeof had === 'number' && Math.abs(had - t) < 0.25 ? had : t);
  const glass = was?.what === 'glass' ? was : null, snack = was?.what === 'snack' ? was : null;
  if (what === 1 && DRINKS[which]) return { what: 'glass', which, left: clamp(left, 0, 1), sip: on(sip, glass?.sip), toast: on(toast, glass?.toast) };
  if (what === 5 && TREATS[which]) return { what: 'snack', which, left: clamp(left, 0, 1), bite: on(sip, snack?.bite) };
  if (what === 2 && BOOKS[which]) return { what: 'book', which };
  if (what === 3 && DRINKS[n?.[1] ?? 1]) return { what: 'mix', which: n?.[1] ?? 1, t: on(Math.max(0, n?.[2] ?? 0.6), was?.what === 'mix' ? was.t : null)! };
  if (what === 6 && DRINKS[which] && !DRINKS[which].hot) { const had = was?.what === 'order' && was.which === which ? was : null; return { what: 'order', which, reach: had?.reach ?? 0, at: had?.at ?? new Vector3(), has: had?.has ?? false, t: on(Math.max(0, left), had?.t)! }; }
  if (what === 4) return was?.what === 'piano' ? was : { what: 'piano', at: [0.22, -0.22], down: [0, 0] };
  return null;
}

type Dish = { what: 'drink' | 'treat'; which: number };
const served = (list: readonly unknown[], what: Dish['what'], here: (i: number) => boolean): Dish[] => list.flatMap((_, which) => (here(which) ? [{ what, which }] : []));
export const MENUS: Record<'order' | 'coffee' | 'cart', readonly Dish[]> = {
  order: served(DRINKS, 'drink', (i) => !DRINKS[i].hot),
  coffee: [...served(DRINKS, 'drink', (i) => DRINKS[i].hot === true), ...served(TREATS, 'treat', (i) => TREATS[i].from === 'coffee')],
  cart: served(TREATS, 'treat', (i) => TREATS[i].from === 'cart'),
};
const PLACES = { order: 'The bar', coffee: 'The coffee bar', cart: 'The popcorn cart' };
const isMenu = (m: string | null): m is keyof typeof MENUS => m !== null && m in MENUS;
export const nameOfHold = (h: Hold | null): string => (h?.what === 'glass' ? (DRINKS[h.which].hot ? DRINKS[h.which].name.toLowerCase() : DRINKS[h.which].name) : h?.what === 'snack' ? TREATS[h.which].name.toLowerCase() : h?.what === 'book' ? BOOKS[h.which].title : '');

type Mode = 'tray' | 'order' | 'coffee' | 'cart' | 'shelf' | 'read' | 'piano' | 'cards';
type Notes = [number, number, number][];
const AHEAD = 0.05, BEFORE = 0.3, EARSHOT = 3, MOST_NOTES = 32;
const ANSWER = 3, STANDING = 0.28, PATIENCE = 14;
const known = (d: Laying): boolean => !!(d.what === 'glass' ? DRINKS : TREATS)[d.which];

export interface House {
  canvas: HTMLElement; scene: Scene; mats: Materials; hud: Hud; input: Input; session: Session; sounds: HouseSounds; bank: Bank;
  players: readonly Player[];
  me(): Player;
  seats: readonly Seat[];
  downstairs(): boolean;
  upstairs(): boolean;
  lookYaw(): number;
  near(p: Player): boolean;
  coffee: CoffeeBar;
  games: GamesRoom;
  nameOf(i: number): string;
  elsewhere(): boolean;
  tended(): boolean;
  paused(): boolean;
}

export class Pastimes {
  private mode: Mode | null = null;
  private pick = { order: 0, coffee: 0, cart: 0, shelf: 0, tray: 0 };
  private laid: Laid;
  private feeding: Feeding;
  private taps: { below: BeerTap; above: BeerTap };
  private waiter = new Waiter();
  private spread: Spread = emptySpread();
  private waiting = 0;
  private giving = new Giving();
  private held = '';
  private seen = -1;
  private clock = 0;
  private making: { which: number; t: number; served: boolean } | null = null;
  private queued = 0;
  private reader = new Reader();
  private keys: Grand;
  private camera: Camera | null = null;
  private finger: number | null = null;
  private jack: Blackjack;
  private roulette: Roulette;
  private darts: Darts;
  private chess: Chessboard;
  private desk: Desk;
  private bandits: readonly SlotMachine[];
  private games: readonly Game[];
  private on: Game | null = null;
  private kept = true;
  private who: Player;
  private stool: Seat;
  private armchair: Seat;
  private goals = new Map<Player, [number, number]>();
  private sounding = new Map<string, { off(late?: number): void }>();
  private unsent: Notes = [];
  private since = 0;
  private tune: { i: number; t: number; next: number; strokes: readonly Stroke[] | null } | null = null;
  private book = { open: false, at: 0 };
  private octave = 0;
  private fingers = new Map<string, number>();
  private foot = false;
  private ringing = new Set<number>();
  private told = new Set<string>();
  private spot = new Vector3();

  constructor(private h: House) {
    this.who = h.me();
    const at = (x: number, z: number): Seat => h.seats.reduce((a, b) => (Math.hypot(b.x - x, b.z - z) < Math.hypot(a.x - x, a.z - z) ? b : a));
    this.stool = at(STOOL.x, STOOL.z);
    this.armchair = at(WING.x, WING.z);
    const gaming: GameHouse = { mats: h.mats, session: h.session, sounds: h.sounds, bank: h.bank, players: h.players, me: h.me, seats: h.seats, nameOf: h.nameOf, key: (a) => labelFor(h.input.bindings.primary(a), h.hud.currentLayout), held: (a) => h.input.isHeld(a), wide: () => h.canvas.clientWidth / Math.max(1, h.canvas.clientHeight), room: h.games };
    this.jack = new Blackjack(gaming);
    this.roulette = new Roulette(gaming, () => this.keeper);
    this.darts = new Darts(gaming, () => this.keeper);
    this.chess = new Chessboard(gaming, () => this.keeper);
    this.desk = new Desk(gaming);
    this.bandits = BANDITS.map((place, i) => new SlotMachine(gaming, () => this.keeper, place, i));
    this.games = [this.jack, this.roulette, this.darts, this.chess, this.desk, ...this.bandits];
    this.laid = new Laid(h.mats);
    const beer = DRINKS.find((d) => d.draught)!.color;
    this.taps = { below: new BeerTap(h.mats, TAPS.below, beer), above: new BeerTap(h.mats, TAPS.above, beer) };
    h.scene.add(this.taps.below.group, this.taps.above.group);
    this.feeding = new Feeding(h.games.tank, h.sounds, h.me);
    this.laid.group.position.set(COCKTAIL.x, UP + COCKTAIL.h + 0.001, COCKTAIL.z); this.laid.group.userData.dynamic = true;
    h.scene.add(this.jack.view.group, this.roulette.view.group, this.darts.view.group, this.chess.view.group, this.desk.view.group, ...this.bandits.map((b) => b.view.group), this.laid.group, this.reader.group);
    this.keys = new Grand(h.mats);
    this.keys.group.position.set(PIANO.x, 0, GROUND_FLOOR.z0);
    h.scene.add(this.keys.group);
    h.canvas.addEventListener('pointerdown', (e) => this.pointed(e, true));
    h.canvas.addEventListener('contextmenu', (e) => { if (this.mouse) e.preventDefault(); });
    addEventListener('pointermove', (e) => this.pointed(e, false));
    for (const end of ['pointerup', 'pointercancel'] as const) addEventListener(end, () => { this.letGo(); this.game?.press?.(false); });
    addEventListener('blur', () => { this.letGo(); this.game?.press?.(false); if (!this.tune) this.quiet(); });
    h.input.taken = (code, down, again) => this.typed(code, down, again);
  }

  get busy(): boolean { return this.mode !== null || this.making !== null || this.feeding.mine; }
  get still(): boolean { return isMenu(this.mode) || this.mode === 'tray' || this.mode === 'shelf' || this.mode === 'read' || (this.mode === 'cards' && this.game?.still === true) || this.making !== null || this.feeding.mine; }
  get mouse(): boolean { return this.mode === 'piano' || (this.mode === 'cards' && this.game?.mouse === true); }
  private away = { own: false, song: true };
  private get apart(): boolean { return !this.book.open && this.away[this.tune ? 'song' : 'own']; }
  step(back: number): boolean {
    if (this.mode !== 'piano') return false;
    if (back && !this.book.open) this.away[this.tune ? 'song' : 'own'] = back > 0;
    return true;
  }
  get bodiless(): boolean { return this.mode === 'read'; }
  private get handsWanted(): boolean {
    const p = this.h.me();
    return this.making !== null || this.feeding.mine || (this.mode !== null && this.mode !== 'read' && this.mode !== 'shelf') || !!p.emoting || p.jumping !== null || this.h.elsewhere();
  }
  private takeBook(which: number): void { const p = this.h.me(); p.settle(); p.hold = { what: 'book', which }; }
  get atCards(): boolean { return this.mode === 'cards'; }
  get eyes(): boolean { return this.mode === 'read' || (this.mode === 'piano' && !this.apart) || this.mode === 'cards' || this.mode === 'tray'; }

  shot(from: Vector3, at: Vector3): boolean {
    const me = this.h.me();
    if (this.mode === 'read') {
      me.eyes(from);
      at.set(from.x + Math.sin(me.yaw), from.y - 0.22, from.z + Math.cos(me.yaw));
      return true;
    }
    if (this.mode === 'tray') {
      me.character.anchor(from); from.x += Math.sin(me.yaw) * me.character.brow; from.z += Math.cos(me.yaw) * me.character.brow;
      at.set(lerp(COCKTAIL.x, clamp(me.x, COCKTAIL.x - COCKTAIL.w / 2, COCKTAIL.x + COCKTAIL.w / 2), 0.3), me.floor + COCKTAIL.h, COCKTAIL.z);
      return true;
    }
    if (this.mode === 'cards') { this.game?.shot(from, at); me.character.clear(from); return true; }
    if (this.mode === 'piano') {
      const { z0 } = GROUND_FLOOR, x = PIANO.x + (this.tune ? 0 : keyAt((LOWEST + HIGHEST) / 2 + this.octave * 12) * 0.8);
      if (this.book.open) { from.set(PIANO.x, 1.09, z0 + 0.83); at.set(PIANO.x, 1.037, z0 + 0.39); }
      else if (this.apart) { from.set(PIANO.x + 1.42, 1.66, z0 + 1.16); at.set(PIANO.x - 0.04, 0.93, z0 + 0.68); }
      else { const on = Math.max(0, me.character.brow - 0.12); from.set(x, Math.max(1.27, me.character.anchor(this.spot).y), z0 + 0.96 - on); at.set(lerp(x, PIANO.x, 0.3), 0.905 + on * 0.4, z0 + 0.45); }
      return true;
    }
    if (this.mode === 'coffee' || (this.making && DRINKS[this.making.which].hot)) {
      from.set(COFFEE_BAR.x + 1.42, me.floor + Math.max(1.72, me.character.height + 0.25), COFFEE_BAR.z - 0.24); at.set(COFFEE_BAR.x + 0.3, me.floor + 1.03, COFFEE_BAR.z - 0.5);
      return true;
    }
    if (this.mode === 'cart') {
      from.set(POPCORN.x + 1.15, me.floor + 1.55, POPCORN.z - 1.75); at.set(POPCORN.x - 0.05, me.floor + 1.02, POPCORN.z - 0.55);
      return true;
    }
    if (this.making?.served || (this.mode === 'order' && me.floor < 1)) {
      const c = COUNTERS.below, side = me.x > c.x + 0.4 ? -1 : 1, tall = me.floor + (me.seat ? 0.55 : 0) + me.character.height;
      from.set(me.x + side * 1.12, Math.max(1.72, tall * 0.98), Math.max(me.z, c.z + 0.72) + 0.4);
      at.set(me.x - side * 0.06, 1.2, c.z + 0.02);
      return true;
    }
    if (this.mode === 'order' || this.making) {
      const c = this.counter, sin = Math.sin(c.yaw), cos = Math.cos(c.yaw), out = (me.x - c.x) * sin + (me.z - c.z) * cos;
      const tall = me.character.height, up = me.floor + (me.seat ? 0.25 : 0), across = clamp(out - 0.35, 0.2, 1), along = Math.sqrt(1.2 - across * across);
      const by = (to: Vector3, side: number, y: number, on: number): void => { to.set(me.x - side * cos - on * sin, y, me.z + side * sin - on * cos); };
      by(from, along, up + tall * 0.72 + 0.12, across);
      by(at, 0.04, up + tall * 0.64, 0.12);
      return true;
    }
    return false;
  }
  get zoom(): number { return this.mode === 'cards' ? this.game?.zoom ?? 1 : 1; }
  look(dx: number, dy: number): boolean { if (this.mode !== 'cards' || !this.game?.look) return false; this.game.look(dx, dy); return true; }
  get facing(): number | null { return this.feeding.mine ? standAt(0).yaw : this.mode === 'cards' ? this.game?.facing ?? null : this.mode === 'tray' ? Math.atan2(COCKTAIL.x - this.h.me().x, COCKTAIL.z - this.h.me().z) : this.mode === 'coffee' || (this.making && DRINKS[this.making.which].hot) || this.mode === 'cart' ? 0 : this.mode === 'order' || this.making ? Math.PI + this.counter.yaw : null; }
  private get counter(): Counter { return this.h.me().floor > 1 ? COUNTERS.above : COUNTERS.below; }
  private along(c: Counter, out: number): { x: number; z: number } {
    const p = this.h.me(), sin = Math.sin(c.yaw), cos = Math.cos(c.yaw), k = clamp((p.x - c.x) * cos - (p.z - c.z) * sin, -c.half, c.half);
    return { x: c.x + k * cos + out * sin, z: c.z - k * sin + out * cos };
  }

  sitting(seat: Seat): string { return this.bandits.some((b) => b.at(seat)) ? 'Sit down and play' : 'Sit down'; }
  prompt(seat: Seat | null): { text: string; at: Vector3 } | null {
    const p = this.place(seat);
    if (!p) return null;
    return p === 'tray' ? { text: this.dish() ? 'Put it on the table' : 'Take something from the table', at: this.spot.set(COCKTAIL.x, this.h.me().floor + COCKTAIL.h + 0.3, COCKTAIL.z) }
      : p === 'bar' ? { text: 'Order a drink', at: this.beside(0.42) }
      : p === 'coffee' ? { text: 'Coffee and cakes', at: this.spot.set(COFFEE_BAR.x, this.h.me().floor + 1.3, COFFEE_BAR.z - 0.4) }
      : p === 'cart' ? { text: 'Popcorn and sweets', at: this.spot.set(POPCORN.x, this.h.me().floor + 1.24, POPCORN.z - 0.56) }
      : p === 'wheel' ? { text: 'Bet standing up', at: this.spot.set(clamp(this.h.me().x, WHEEL.x - 1, WHEEL.x + 0.4), WHEEL.top + 0.2, WHEEL.z - 0.3) }
      : p === 'tank' ? { text: 'Feed the fish', at: this.spot.set(TANK.x + FEEDER.front, FEEDER.pull.y + 0.16, TANK.z - FEEDER.pull.x) }
      : p === 'darts' ? { text: 'Play darts', at: this.spot.set(LINE.x, 1.05, LINE.z + 0.35) }
      : p === 'desk' ? { text: 'See your account', at: this.spot.set(CASHIER.x + DESK.d, DESK.top + 0.2, CASHIER.z) }
      : p === 'dartrules' ? { text: 'Read how to play', at: this.spot.set(DARTS_BOOK.x, DARTS_BOOK.y + 0.12, DARTS_BOOK.z - 0.05) }
      : p === 'chessrules' ? { text: 'Read how to play', at: this.spot.set(CHESS_RULES.x, CHESS.top + 0.14, CHESS_RULES.z) }
      : p === 'slotrules' ? { text: 'Read how to play', at: this.spot.set(this.leaflet.x, this.leaflet.y + 0.14, this.leaflet.z) }
      : p === 'wheelrules' ? { text: 'Read how to play', at: this.spot.set(WHEEL_BOOK.x, WHEEL_BOOK.y + 0.14, WHEEL_BOOK.z) }
      : p === 'rules' ? { text: 'Read how to play', at: this.spot.set(BOOKLET.x, BOOKLET.y + 0.14, BOOKLET.z) }
      : p === 'shelves' ? { text: 'Take a book', at: this.spot.set(SHELVES.x + 0.2, 1.35, SHELVES.z) } : { text: 'Take a book', at: this.spot.set(BOOKTABLE.x, 0.85, BOOKTABLE.z) };
  }

  private get leaflet(): (typeof BANDITS)[number]['book'] { const p = this.h.me(), off = (b: { x: number; z: number }): number => Math.hypot(b.x - p.x, b.z - p.z); return BANDITS.map((b) => b.book).reduce((a, b) => (off(b) < off(a) ? b : a)); }
  private beside(out: number): Vector3 { const { x, z } = this.along(this.counter, out); return this.spot.set(x, this.h.me().floor + 1.24, z); }

  private place(seat: Seat | null): 'tray' | 'bar' | 'coffee' | 'cart' | 'shelves' | 'pile' | 'rules' | 'wheelrules' | 'wheel' | 'darts' | 'dartrules' | 'slotrules' | 'chessrules' | 'desk' | 'tank' | null {
    const { me, downstairs, upstairs, lookYaw } = this.h, p = me(), up = upstairs(), bar = up ? COUNTERS.above : COUNTERS.below;
    if (this.busy || !(up || downstairs())) return null;
    if (p.seat) return !downstairs() ? null : Math.abs(p.seat.x - bar.x) < 1 && p.seat.z < bar.z + 1.1 ? 'bar' : p.seat === this.armchair ? 'pile' : null;
    const counter = { is: 'bar' as const, ...this.along(bar, 0.4), reach: bar.reach };
    const spots = (up ? [
      ...(this.dish() || lying(this.spread).length ? [{ is: 'tray' as const, x: clamp(p.x, COCKTAIL.x - COCKTAIL.w / 2, COCKTAIL.x + COCKTAIL.w / 2), z: clamp(p.z, COCKTAIL.z - COCKTAIL.d / 2, COCKTAIL.z + COCKTAIL.d / 2), reach: 0.8 }] : []),
      counter,
      { is: 'coffee' as const, x: clamp(p.x, COFFEE_BAR.x - 0.5, COFFEE_BAR.x + 0.5), z: COFFEE_BAR.z - 0.4, reach: 0.95 },
      { is: 'cart' as const, x: clamp(p.x, POPCORN.x - 0.25, POPCORN.x + 0.25), z: POPCORN.z - 0.5, reach: 0.95 },
    ] : [
      counter,
      ...(atCounter(p) ? [] : [{ is: 'shelves' as const, x: SHELVES.x, z: clamp(p.z, SHELVES.z - 0.7, SHELVES.z + 0.7), reach: 1.25 }]),
      { is: 'pile' as const, x: BOOKTABLE.x, z: BOOKTABLE.z, reach: 0.85 },
      { is: 'rules' as const, x: BOOKLET.x, z: BOOKLET.z, reach: 0.85 },
      { is: 'chessrules' as const, ...CHESS_RULES, reach: 0.85 },
      { is: 'dartrules' as const, x: DARTS_BOOK.x, z: DARTS_BOOK.z, reach: 0.95 },
      { is: 'slotrules' as const, x: this.leaflet.x, z: this.leaflet.z, reach: 0.58 },
      ...(this.darts.free ? [{ is: 'darts' as const, x: LINE.x, z: clamp(p.z, LINE.z - 0.3, LINE.z + 1.2), reach: 0.9 }] : []),
      { is: 'desk' as const, x: CASHIER.x + DESK.d, z: clamp(p.z, CASHIER.z - 0.4, CASHIER.z + 0.4), reach: 0.85 },
      ...(this.feeding.free ? [{ is: 'tank' as const, x: TANK.x + FEEDER.front, z: clamp(p.z, TANK.z - 0.5, TANK.z + 0.5), reach: 0.75 }] : []),
      { is: 'wheelrules' as const, x: WHEEL_BOOK.x, z: WHEEL_BOOK.z, reach: 0.85 },
      ...(p.z < WHEEL.z && Math.hypot(p.x - WHEEL.x, p.z - WHEEL.z) < BESIDE_WHEEL && this.roulette.full && this.roulette.freeStand() ? [{ is: 'wheel' as const, x: clamp(p.x, WHEEL.x - 1.1, WHEEL.x + 0.7), z: WHEEL.z - 0.5, reach: 1.4 }] : []),
    ]).filter((s) => Math.hypot(s.x - p.x, s.z - p.z) < s.reach);
    const best = spots.sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0];
    if (!best || (seat && !looksAt(p, lookYaw(), best, seat))) return null;
    return best.is;
  }

  private get game(): Game | null { return this.games.find((g) => g.playing) ?? null; }

  act(action: Action, seat: Seat | null): boolean {
    const { me, hud } = this.h, p = me();
    if (this.making?.served && action === 'jump' && !(p.hold?.what === 'order' && p.hold.t >= courseOf(p.hold.which).laid)) { this.making = null; p.hold = null; return true; }
    if (this.making || this.feeding.mine) return !['mic', 'chat', 'pause'].includes(action);
    if (isMenu(this.mode) || this.mode === 'shelf') {
      const m = this.mode;
      if (action === 'left' || action === 'right') {
        const by = action === 'left' ? -1 : 1, n = m === 'shelf' ? BOOKS.length : MENUS[m].length;
        this.pick[m] = (this.pick[m] + by + n) % n;
        this.choose();
      } else if (action === 'interact') {
        this.close();
        if (m === 'shelf') { this.takeBook(this.pick.shelf); this.read(); return true; }
        const { what, which } = MENUS[m][this.pick[m]];
        this.giving.withdraw();
        if (what === 'drink') { p.hold = null; this.making = { which, t: 0, served: m === 'order' && p.floor < 1 && this.h.tended() }; this.queued = 0; if (DRINKS[which].draught && p.floor > 1) p.stepTo(beforeTap(TAPS.above, p.character.radius)); }
        else {
          p.hold = { what: 'snack', which, left: 1, bite: null };
          this.h.sounds.noise(which === 0 ? 'pop' : 'page', p.character.group.position, 0.45);
          this.tell('snack', ['KeyR', 'to eat'], ['KeyH', 'to give it to somebody']);
        }
      } else if (action === 'jump' || action === 'pause') this.close();
      else return !['mic', 'chat'].includes(action);
      return true;
    }
    if (this.mode === 'tray') {
      if (action === 'left' || action === 'right') { this.pick.tray += action === 'left' ? -1 : 1; this.choose(); }
      else if (action === 'interact') { const t = this.picked; this.close(); if (t) this.lift(t); }
      else if (action === 'jump' || action === 'pause') this.close();
      else return !['mic', 'chat'].includes(action);
      return true;
    }
    if (this.mode === 'read') {
      if (action === 'left' || action === 'right') { if (this.reader.turn(action === 'left' ? -1 : 1)) { this.h.sounds.noise('page', p.character.group.position, 0.5); this.caption(); } }
      else if (action === 'jump' || action === 'pause') this.close();
      else if (action === 'drop') { this.close(); p.hold = null; }
      else return !['mic', 'chat'].includes(action);
      return true;
    }
    if (this.mode === 'cards') { const free = this.mouse, done = (this.game?.act(action) ?? false) || action === 'view'; if (free && !this.game) this.h.input.lock(); return done; }
    if (action === 'interact') {
      const at = this.place(seat);
      if (!at) return false;
      if (at === 'tray' && this.dish()) { this.lay(); return true; }
      if (at === 'rules' || at === 'wheelrules' || at === 'dartrules' || at === 'slotrules' || at === 'chessrules') { this.takeBook(at === 'rules' ? BLACKJACK : at === 'dartrules' ? DARTS_RULES : at === 'slotrules' ? SLOTS_RULES : at === 'chessrules' ? CHESS_BOOK : ROULETTE); this.read(); return true; }
      if (at === 'darts') { this.darts.stand(); return true; }
      if (at === 'tank') { this.feed(); return true; }
      if (at === 'desk') { this.desk.stand(); return true; }
      if (at === 'wheel') { this.roulette.stand(); return true; }
      this.begin(at === 'tray' ? at : at === 'bar' ? 'order' : at === 'coffee' || at === 'cart' ? at : 'shelf');
      return true;
    }
    if (action === 'use') {
      const h = p.hold;
      if (h && this.giving.to !== null) this.giving.withdraw();
      if (h?.what === 'snack') { if (h.bite === null) p.hold = { ...h, bite: 0 }; }
      else if (h?.what === 'glass') { if (h.left <= 0.02) hud.say(DRINKS[h.which].hot ? 'Your cup is empty. The coffee machine will make another' : 'Your glass is empty. The bar will pour another'); else if (h.sip === null && h.toast === null) p.hold = { ...h, sip: 0 }; }
      else if (h?.what === 'book') this.read();
      else return false;
      return true;
    }
    if (action === 'drop' && this.offered() !== null) { this.giving.answer(this.offered()!, false); return true; }
    if (action === 'drop') { if (!p.hold || p.hold.what === 'piano') return false; if (this.dish() && this.place(null) === 'tray') this.lay(); else p.hold = null; return true; }
    if (action === 'toast') {
      const h = p.hold;
      if (h?.what !== 'glass') hud.say('Get a drink at the bar first'); else if (h.sip === null && h.toast === null) p.hold = { ...h, toast: 0 };
      return true;
    }
    return false;
  }

  private begin(mode: 'tray' | 'order' | 'coffee' | 'cart' | 'shelf'): void {
    this.mode = mode;
    const p = this.h.me(), h = p.hold;
    if (mode === 'order' && p.floor > 1) { const { yaw } = this.counter; p.stepTo({ ...this.along(this.counter, MINI_BAR.d + 0.22 + p.character.radius), yaw: yaw + Math.PI }); }
    if (mode === 'order' && p.floor < 1 && !p.seat) { const c = this.counter; p.stepTo({ x: clamp(p.x, c.x - STANDING, c.x + STANDING), z: c.z + BAR.d + 0.06 + p.character.radius, yaw: c.yaw + Math.PI }); }
    if (mode === 'coffee') p.stepTo({ x: COFFEE_BAR.x - COFFEE.stand, z: COFFEE_BAR.z - standOff(p.character.radius), yaw: 0 }); else if (mode === 'cart') p.stepTo({ x: POPCORN.x, z: POPCORN.z - CART.stand, yaw: 0 });
    const again = isMenu(mode) && h ? MENUS[mode].findIndex((d) => 'which' in h && d.which === h.which && d.what === (h.what === 'glass' ? 'drink' : h.what === 'snack' ? 'treat' : '')) : -1;
    if (isMenu(mode) && again >= 0) this.pick[mode] = again;
    this.choose();
  }
  private choose(): void {
    const { hud } = this.h;
    if (isMenu(this.mode)) { const m = this.mode, { what, which } = MENUS[m][this.pick[m]], d = what === 'drink' ? DRINKS[which] : TREATS[which]; hud.setChooser({ label: PLACES[m], name: d.name, note: d.of, confirm: m === 'order' ? 'Order' : what === 'drink' ? 'Make it' : 'Take it', leave: 'Step away' }); }
    else if (this.mode === 'tray') {
      const t = this.picked;
      if (!t) { this.close(); return; }
      this.laid.chosen = t.id;
      const d = t.what === 'glass' ? DRINKS[t.which] : TREATS[t.which];
      hud.setChooser({ label: 'The table', name: d.name, note: t.left > 0.98 ? d.of : t.what === 'glass' ? 'Somebody has had some of it' : 'Somebody has had a bite', confirm: 'Take it', leave: 'Step away' });
    }
    else { const b = BOOKS[this.pick.shelf]; hud.setChooser({ label: 'The books', name: b.title, note: b.about, confirm: 'Take it', leave: 'Step away', wide: true }); }
  }
  private read(): void {
    const h = this.h.me().hold;
    if (h?.what !== 'book') return;
    this.mode = 'read';
    this.reader.open(h.which, (code) => labelFor(code, this.h.hud.currentLayout));
    this.caption();
  }
  private caption(): void {
    const h = this.h.me().hold, { page, of } = this.reader.at;
    if (h?.what === 'book') this.h.hud.setChooser({ name: `${page} of ${of}`, confirm: '', leave: 'Close the book', more: [{ action: 'drop', text: 'Put it back' }] });
  }

  pause(): void { if (this.mode === 'cards') this.game?.rest?.(); else this.close(); }
  close(): void {
    if (this.mode === 'piano') { this.endTune(); this.quiet(); this.openBook(false); this.h.input.alone = false; this.keys.show(false); this.h.canvas.style.cursor = ''; this.h.hud.setPlaying(false); }
    else if (this.mode === 'cards') { for (const g of this.games) g.leave(); this.h.canvas.style.cursor = ''; this.h.hud.setGaming(false); }
    else if (this.mode) this.h.hud.setChooser(null);
    this.mode = null; this.laid.chosen = null;
  }
  empty(): void { this.close(); this.making = null; this.waiting = 0; this.h.me().hold = null; this.giving.forget(); this.feeding.stop(); }

  get saying(): { o?: number[]; k?: number[] } { return this.giving.told; }
  private byEach(a: Player, b: Player): boolean { return a !== b && b.present && Math.abs(a.floor - b.floor) < 1 && Math.hypot(a.x - b.x, a.z - b.z) < NEAR; }
  private receiver(): number | null {
    const p = this.h.me(), look = this.h.lookYaw() + Math.PI;
    if (!nameOfHold(p.hold)) return null;
    let best: number | null = null, least = Infinity;
    this.h.players.forEach((q, i) => {
      if (!this.byEach(p, q) || q.hold?.what === 'mix' || q.hold?.what === 'order' || q.hold?.what === 'piano') return;
      const d = Math.hypot(q.x - p.x, q.z - p.z), ahead = ((q.x - p.x) * Math.sin(look) + (q.z - p.z) * Math.cos(look)) / Math.max(d, 0.01), far = d * (1.6 - 0.6 * ahead);
      if (far < least) { least = far; best = i; }
    });
    return best;
  }
  private offered(): number | null {
    const p = this.h.me(), by = this.giving.from(this.h.players.indexOf(p));
    if (by === null || this.making || (this.mode && this.mode !== 'cards')) return null;
    const q = this.h.players[by];
    return q && this.byEach(p, q) && nameOfHold(q.hold) && !(q.hold?.what === 'book' && this.handsWanted) ? by : null;
  }
  give(): void {
    const { hud, players, nameOf } = this.h, p = this.h.me(), from = this.offered();
    if (from !== null) {
      const thing = players[from].hold!;
      this.giving.withdraw();
      this.giving.answer(from, true);
      p.hold = thing.what === 'glass' ? { ...thing, sip: null, toast: null, out: false } : thing.what === 'snack' ? { ...thing, bite: null, out: false } : thing.what === 'book' ? { ...thing, out: false } : null;
      hud.say(`${nameOf(from)} gave you ${thing.what === 'book' ? '' : 'the '}${nameOfHold(thing)}`);
      if (thing.what === 'glass') this.h.sounds.noise('clink', p.character.group.position, 0.2);
      return;
    }
    if (this.making || (this.mode && this.mode !== 'cards')) return;
    if (this.giving.to !== null) { this.giving.withdraw(); return; }
    const to = this.receiver();
    if (to !== null) { this.giving.offer(to); this.held = nameOfHold(p.hold); hud.say(`You hold it out to ${nameOf(to)}`); }
    else hud.say(nameOfHold(p.hold) ? 'Stand next to somebody to give it to them' : 'You have nothing to give. Try the bar, the coffee or the popcorn');
  }
  hearGiving(by: number, o?: readonly number[], k?: readonly number[]): void {
    const q = this.h.players[by], me = this.h.players.indexOf(this.h.me()), news = this.giving.hear(by, me, o, k);
    if (o && q?.hold && (q.hold.what === 'glass' || q.hold.what === 'snack' || q.hold.what === 'book')) q.hold = { ...q.hold, out: true };
    if (news === 'taken' && nameOfHold(this.h.me().hold) === this.held) this.h.me().hold = null;
    if (news) this.h.hud.say(news === 'taken' ? `${this.h.nameOf(by)} took it` : `${this.h.nameOf(by)} said no, thank you`);
  }
  gone(i?: number): void { this.giving.forget(i); }

  private tell(what: string, ...keys: [code: string, does: string][]): void {
    if (this.told.has(what)) return;
    this.told.add(what);
    const said = keys.map(([code, does]) => `${labelFor(code, this.h.hud.currentLayout)} ${does}`);
    this.h.hud.say(`${said.slice(0, -1).join(', ')}${said.length > 1 ? ', ' : ''}${said[said.length - 1]}`);
  }

  private down = new Set<number>();
  private typed(code: string, down: boolean, again: boolean): boolean {
    if (this.mode !== 'piano') return false;
    if (/^F\d+$/.test(code)) return false;
    if (code === 'Space') { if (!again) this.pedal(down); return true; }
    const n = NOTE_OF.get(code);
    if (n !== undefined) {
      if (down && !again) { this.endTune(); this.fingers.set(code, n + this.octave * 12); this.press(n + this.octave * 12, 0.8); }
      if (!down) { this.release(this.fingers.get(code) ?? n); this.fingers.delete(code); }
      return true;
    }
    if (!down) return true;
    if (this.book.open && (code === 'ArrowUp' || code === 'ArrowDown')) { this.book.at = (this.book.at + (code === 'ArrowUp' ? SONGS.length - 1 : 1)) % SONGS.length; this.keys.open(true, this.book.at); return true; }
    if (again) return true;
    if (code === 'Escape') { if (this.book.open) this.openBook(false); else this.leavePiano(); }
    else if (code === 'Tab') this.openBook(!this.book.open);
    else if (code === 'ArrowUp' || code === 'ArrowDown') this.step(code === 'ArrowUp' ? -1 : 1);
    else if (code === 'ArrowLeft') this.reach(this.octave - 1);
    else if (code === 'ArrowRight') this.reach(this.octave + 1);
    else if (code === 'Enter' || code === 'NumpadEnter') { if (this.book.open) this.playTune(this.book.at); else this.endTune(); }
    return true;
  }
  private touched(e: PointerEvent): ReturnType<Grand['under']> {
    if (this.mode !== 'piano' || !this.camera || (e.target !== this.h.canvas && this.finger === null)) return null;
    return this.keys.under(this.rayAt(e, this.camera));
  }
  private rayAt(e: PointerEvent, camera: Camera): Ray {
    const { left, top, width, height } = this.h.canvas.getBoundingClientRect(), ray = new Raycaster();
    ray.setFromCamera(new Vector2(((e.clientX - left) / width) * 2 - 1, 1 - ((e.clientY - top) / height) * 2), camera);
    return ray.ray;
  }
  private pointed(e: PointerEvent, pressed: boolean): void {
    if (pressed && this.mode === 'cards' && this.game?.press && e.pointerType === 'mouse' && e.target === this.h.canvas && this.h.input.locked) { this.game.press(true); return; }
    if (this.mode === 'cards' && this.camera && this.game?.point && e.target === this.h.canvas) { this.h.canvas.style.cursor = this.game.point(this.rayAt(e, this.camera), pressed, e.button === 2) ? 'pointer' : ''; return; }
    if (this.mode !== 'piano') return;
    const on = this.touched(e);
    this.h.canvas.style.cursor = on ? 'pointer' : '';
    if (pressed && on && 'song' in on) this.playTune(on.song);
    else if (pressed && on && 'key' in on) this.typed(on.key, true, false);
    else if (on && 'note' in on && (pressed || this.finger !== null) && on.note !== this.finger) { this.letGo(); this.endTune(); this.finger = on.note; this.press(on.note, 0.8); }
  }
  private letGo(): void { if (this.finger !== null) this.release(this.finger); this.finger = null; }
  private openBook(open: boolean): void { this.book.open = open; this.keys.open(open, this.book.at); }
  private reach(octave: number): void {
    if (Math.abs(octave) > OCTAVES) return;
    this.endTune(); this.quiet();
    this.octave = octave;
    this.keys.reach(octave);
  }
  private pedal(on: boolean): void {
    if (this.foot === on || (on && this.mode !== 'piano')) return;
    this.foot = on;
    if (on) return;
    for (const n of this.ringing) this.damp(n);
    this.ringing.clear();
  }
  private quiet(): void { this.pedal(false); this.fingers.clear(); for (const n of [...this.down]) this.release(n); }
  private leavePiano(): void {
    if (this.mode !== 'piano') return;
    this.close();
    this.h.me().hold = null;
    this.h.me().interact();
    this.h.input.lock();
  }
  private press(n: number, hard: number, late = 0): void {
    if (this.down.has(n)) return;
    this.down.add(n);
    this.ringing.delete(n);
    this.strike(this.h.me(), n, hard, late);
    this.queue(n, hard, late);
  }
  private release(n: number, late = 0): void {
    if (!this.down.delete(n)) return;
    this.keys.light(n, false);
    if (this.foot && !this.tune) this.ringing.add(n); else this.damp(n, late);
  }
  private damp(n: number, late = 0): void {
    this.strike(this.h.me(), n, 0, late);
    this.queue(n, 0, late);
  }
  private queue(n: number, hard: number, late: number): void {
    const now = performance.now();
    if (this.unsent.length >= MOST_NOTES) this.send();
    if (!this.unsent.length) this.since = now;
    this.unsent.push([n, hard, Math.min(1000, Math.round(now - this.since + late * 1000))]);
  }
  private send(): void { this.h.session.playNotes(this.unsent); this.unsent = []; }
  private strike(p: Player, n: number, hard: number, late = 0): void {
    const id = `${p.character.name}:${n}`;
    this.keys.light(n, hard > 0);
    if (!hard) { this.sounding.get(id)?.off(late); this.sounding.delete(id); return; }
    if (!this.h.near(p)) return;
    this.sounding.get(id)?.off(late);
    const s = this.h.sounds.note(n, hard, { x: STOOL.x, y: 0, z: GROUND_FLOOR.z0 + 0.3 }, late);
    if (s) this.sounding.set(id, s); else this.sounding.delete(id);
    if (p.hold?.what !== 'piano') return;
    const x = clamp(-keyAt(n), -0.42, 0.42), to = this.goals.get(p) ?? [...p.hold.at] as [number, number], i = Math.abs(x - to[0]) <= Math.abs(x - to[1]) ? 0 : 1;
    to[i] = x;
    if (to[0] - to[1] < 0.12) { if (i) to[0] = to[1] + 0.12; else to[1] = to[0] - 0.12; }
    this.goals.set(p, to);
    p.hold.down[i] = 1;
  }
  hearNotes(by: number, notes: Notes): void {
    const p = this.h.players[by];
    if (p) for (const [n, hard, late] of notes) window.setTimeout(() => this.strike(p, n, hard), 90 + late);
  }
  private playTune(i: number): void {
    const same = this.tune?.i === i;
    this.endTune();
    this.book.at = i;
    if (same) { this.keys.open(this.book.open, i); return; }
    this.quiet();
    this.openBook(false);
    const tune = this.tune = { i, t: -BEFORE, next: 0, strokes: null as readonly Stroke[] | null };
    this.keys.playing(i);
    fetchSong(SONGS[i]).then((strokes) => { tune.strokes = strokes; if (this.tune === tune) this.keys.playing(i, strokes); }, () => { if (this.tune === tune) { this.endTune(); this.h.hud.say('The piano cannot find that music. Try again'); } });
  }
  private endTune(): void {
    if (!this.tune) return;
    for (const n of [...this.down]) this.release(n);
    this.tune = null;
    this.keys.playing(-1);
  }
  private tuneOn(dt: number): void {
    const s = this.tune;
    if (!s?.strokes) return;
    s.t += dt;
    while (s.next < s.strokes.length && s.strokes[s.next][0] <= s.t + AHEAD) {
      const [at, n, hard] = s.strokes[s.next++], late = Math.max(0, at - s.t);
      if (hard) this.press(n, hard, late); else this.release(n, late);
    }
    if (this.tune) this.keys.progress(s.t);
    if (s.next >= s.strokes.length) this.endTune();
  }

  private get keeper(): boolean { return !this.h.session.online || this.h.session.isHost; }
  playsForCoins(i: number): boolean { const p = this.h.players[i]; return !!p && (this.chess.playsForCoins(p) || this.darts.playsForCoins(i)); }
  askedBet(by: number, what: number, spot: number): void { this.roulette.asked(by, what, spot); }
  askedDart(by: number, what: number, x: number, y: number): void { this.darts.asked(by, what, x, y); }
  askedChess(by: number, what: number, spot: number): void { this.chess.asked(by, what, spot); }
  askedPull(by: number, nth: number, what: number, spot: number): void { this.bandits[nth].asked(by, what, spot); }
  arrived(i: number): void { this.keep(); for (const g of this.games) g.arrived(i); this.h.session.showSpread({ ...this.waiter.spread, by: -1, did: null }, i); }

  private dish(): Laying | null {
    const h = this.h.me().hold;
    if ((h?.what !== 'glass' && h?.what !== 'snack') || h.left <= 0.02 || (h.what === 'glass' ? h.sip !== null || h.toast !== null : h.bite !== null)) return null;
    return { what: h.what, which: h.which, left: h.left };
  }
  private get picked(): Thing | null { const all = lying(this.spread), n = all.length; return n ? all[((this.pick.tray % n) + n) % n] : null; }
  private lay(): void {
    const dish = this.dish();
    if (!dish || this.waiting > 0) return;
    if (lying(this.spread).length === this.spread.things.length) { this.h.hud.say('The table is full. Take something off it first'); return; }
    this.giving.withdraw();
    if (this.keeper) { this.waiter.lay(this.mine, dish); this.serve(); } else { this.waiting = ANSWER; this.h.session.askLay(dish); }
  }
  private lift(t: Thing): void {
    if (this.waiting > 0) return;
    this.giving.withdraw();
    if (this.keeper) { this.waiter.lift(this.mine, t.id); this.serve(); } else { this.waiting = ANSWER; this.h.session.askLift(t.id); }
  }
  private get mine(): number { return this.h.players.indexOf(this.h.me()); }
  private atTable(i: number): boolean {
    const p = this.h.players[i];
    return !!p && p.present && p.floor > 1 && Math.abs(p.x - COCKTAIL.x) < COCKTAIL.w / 2 + 1.6 && Math.abs(p.z - COCKTAIL.z) < COCKTAIL.d / 2 + 1.6;
  }
  askedLay(by: number, dish: Laying): void { this.keep(); if (this.keeper) this.answer(by, this.atTable(by) && known(dish) && this.waiter.lay(by, dish)); }
  askedLift(by: number, id: number): void { this.keep(); if (this.keeper) this.answer(by, this.atTable(by) && this.waiter.lift(by, id)); }
  private keep(): void {
    if (this.keeper && !this.kept) { for (const g of this.games) g.takeOver(); this.waiter.adopt(this.spread); this.waiting = 0; }
    this.kept = this.keeper;
  }
  private answer(by: number, done: boolean): void { if (done) this.serve(); else this.h.session.showSpread({ ...this.waiter.spread, by, did: 'refused' }, by); }
  private serve(): void { this.h.session.showSpread(this.waiter.spread); this.hearSpread(structuredClone(this.waiter.spread)); }

  hearSpread(s: Spread): void {
    const was = this.spread, p = this.h.me(), mine = s.by === this.mine;
    this.spread = { ...s, things: s.things.map((t) => (t && known(t) ? t : null)) };
    if (mine) {
      this.waiting = 0;
      const gave = s.things.find((t) => t?.id === s.id), held = p.hold;
      if (s.did === 'laid' && gave && held?.what === gave.what && held.which === gave.which) p.hold = null;
      const got = s.did === 'took' ? was.things.find((t) => t?.id === s.id) : null;
      if (got) p.hold = got.what === 'glass' ? { what: 'glass', which: got.which, left: got.left, sip: null, toast: null } : { what: 'snack', which: got.which, left: got.left, bite: null };
      if (s.did === 'refused') this.h.hud.say(this.dish() ? 'There is no room for it on the table' : 'Somebody was quicker than you');
    }
    if (s.did === 'laid' || s.did === 'took') {
      const t = (s.did === 'laid' ? this.spread : was).things.find((o) => o?.id === s.id);
      if (t) this.h.sounds.noise(t.what === 'glass' ? 'clink' : 'page', { x: COCKTAIL.x, y: UP, z: COCKTAIL.z }, 0.25);
    }
    this.laid.show(this.spread);
    if (this.mode === 'tray') { const at = lying(this.spread).findIndex((t) => t.id === this.laid.chosen); if (at >= 0) this.pick.tray = at; this.choose(); }
  }
  private feed(): void {
    const p = this.h.me();
    if (!this.feeding.appetite.may) { this.h.hud.say('The fish have had enough. They will be hungry again in a minute'); return; }
    this.giving.withdraw();
    const to = standAt(p.character.radius);
    if (Math.hypot(p.x - to.x, p.z - to.z) > 0.08) p.stepTo(to);
    if (this.keeper) this.fed(this.mine); else { this.feeding.ask(); this.h.session.askFeed(); }
  }
  private fed(by: number): void { this.h.session.showFed(by); this.hearFed(by); }
  askedFeed(by: number): void {
    const p = this.h.players[by];
    this.keep();
    if (this.keeper && p?.present && p.floor < 1 && Math.hypot(p.x - TANK.x, p.z - TANK.z) < 2 && this.feeding.free && this.feeding.appetite.may) this.fed(by);
  }
  hearFed(by: number): void { const p = this.h.players[by]; if (p) this.feeding.start(p); }
  hearTable(t: Table): void { this.jack.hear(t); }
  hearDealt(d: Dealt): void { this.jack.hearDealt(d); }
  hearWheel(w: Wheel): void { this.roulette.hear(w); }
  hearChess(m: ChessMatch): void { this.chess.hear(m); }
  hearSlots(nth: number, m: Slots): void { this.bandits[nth].hear(m); }
  hearDarts(m: Match): void { this.darts.hear(m); }

  slideBook(out: number): void { this.desk.view.slide(out); }
  hush(dt: number): void { this.keep(); if (this.keeper) for (const g of this.games) g.hosts?.(dt); this.chess.hush(dt); }
  update(dt: number): void {
    const { me, hud, sounds } = this.h, p = me();
    if (p !== this.who) { p.hold = this.who.hold; this.who.hold = null; this.who = p; }
    this.clock += dt;
    for (const q of this.h.players) if (q !== p && q.hold) {
      const o = q.hold;
      if (o.what === 'mix') q.hold = { ...o, t: o.t + dt };
      else if (o.what === 'order') { if (o.t > 0) o.t += dt; takes(o, q.x); }
      else if (o.what === 'glass' && (o.sip !== null || o.toast !== null)) q.hold = { ...o, sip: o.sip === null ? null : o.sip + dt, toast: o.toast === null ? null : o.toast + dt };
      else if (o.what === 'snack' && o.bite !== null) q.hold = { ...o, bite: o.bite + dt };
    }
    if (this.giving.to !== null && (!nameOfHold(p.hold) || !this.byEach(p, this.h.players[this.giving.to]))) this.giving.withdraw();
    if (this.giving.tick(dt)) hud.say('Nobody took it');
    const out = this.giving.to !== null, held = p.hold;
    if (held && (held.what === 'glass' || held.what === 'snack' || held.what === 'book') && !!held.out !== out) p.hold = { ...held, out };
    const h = p.hold;
    if (this.making?.served) { if (!p.underWay) this.beServed(this.making.which, dt); }
    else if (this.making && !p.underWay) {
      const m = this.making, { shaken, hot, draught } = DRINKS[m.which], tap = draught && p.floor > 1, from = shaken ? SHAKE : 0, all = hot ? BREW.done : tap ? PINT.done : from + MIXED, was = m.t, here = p.character.group.position, passes = (t: number): boolean => was < t && m.t >= t;
      m.t += dt;
      if (from && passes(0.25)) sounds.noise('ice', here, 0.5);
      if (hot ? passes(BREW.run) : tap ? passes(PINT.run) || passes(PINT.run + 0.95) : passes(from + POUR)) sounds.noise(hot ? 'steam' : 'pour', here, hot ? 0.35 : 0.5);
      if (hot && passes(BREW.run + 0.3)) sounds.noise('pour', here, 0.2);
      if (hot && passes(BREW.take)) sounds.noise('clink', here, 0.15);
      if (m.t < all) p.hold = { what: 'mix', which: m.which, t: m.t };
      else {
        p.hold = { what: 'glass', which: m.which, left: 1, sip: null, toast: null };
        this.making = null;
        this.explain();
      }
    } else if (h?.what === 'glass') {
      let { left, sip, toast } = h;
      if (sip !== null) { const was = sip; sip += dt; if (was < SWALLOW && sip >= SWALLOW) left = Math.max(0, left - 1 / SIPS); if (sip >= SIP) sip = null; }
      if (toast !== null) { toast += dt; if (toast >= TOAST) toast = null; }
      if (sip !== h.sip || toast !== h.toast) p.hold = { ...h, left, sip, toast };
    }
    else if (h?.what === 'snack' && h.bite !== null) {
      const t = h.bite + dt, { bites, box } = TREATS[h.which], down = h.bite < CHEW && t >= CHEW, left = down ? Math.max(0, h.left - 1 / bites) : h.left;
      if (down) sounds.noise('crunch', p.character.group.position, box || h.which === 2 ? 0.35 : 0.12);
      if (t < BITE) p.hold = { ...h, left, bite: t };
      else if (left > 0.02) p.hold = { ...h, left, bite: null };
      else { p.hold = null; hud.say('That was the last of it'); }
    }
    this.clink();
    const brewer = this.h.players.find((q) => (q === p || q.present) && q.hold?.what === 'mix' && DRINKS[q.hold.which].hot)?.hold;
    this.h.coffee.tick(this.clock, brewer?.what === 'mix' ? brewer.which : null, brewer?.what === 'mix' ? brewer.t : 0);
    const drawing = this.h.players.find((q) => (q === p || q.present) && q.floor > 1 && q.hold?.what === 'mix' && DRINKS[q.hold.which].draught)?.hold, served = this.h.players.find((q) => (q === p || q.present) && q.hold?.what === 'order' && q.hold.t > COME && DRINKS[q.hold.which].draught)?.hold;
    this.taps.above.show(drawing?.what === 'mix' ? drawing.t : null); this.taps.below.show(served?.what === 'order' ? served.t - COME : null);
    const by = this.offered(), to = this.mode || this.making ? null : this.giving.to ?? this.receiver();
    if (by !== null && by !== this.seen) hud.say(`${this.h.nameOf(by)} is holding out ${this.h.players[by].hold?.what === 'book' ? '' : 'the '}${nameOfHold(this.h.players[by].hold)} to you`);
    this.seen = by ?? -1;
    hud.setHolding(this.mode || this.making ? null : h?.what === 'glass' ? 'Sip' : h?.what === 'snack' ? 'Eat' : h?.what === 'book' ? 'Read' : null, h?.what === 'book' ? 'book' : h?.what === 'snack' ? 'food' : h?.what === 'glass' && DRINKS[h.which].hot ? 'cup' : 'glass', h?.what === 'book' ? 'Put it back' : 'Put it down', to === null ? '' : this.giving.to !== null ? 'Keep it' : `Give to ${this.h.nameOf(to)}`);

    if (this.h.downstairs() && Math.hypot(p.x - STOOL.x, p.z - STOOL.z) < EARSHOT) sounds.openPiano();
    if (p.seat === this.stool && this.h.downstairs()) {
      if (this.mode !== 'piano') { this.close(); this.mode = 'piano'; p.hold = { what: 'piano', at: [0.22, -0.22], down: [0, 0] }; this.h.input.alone = true; this.keys.label(hud.currentLayout); this.keys.show(true); hud.setPlaying(true); this.h.input.unlock(); }
    } else if (this.mode === 'piano' || (h?.what === 'piano')) { this.close(); p.hold = null; }
    if (this.game && (this.h.downstairs() || (this.mode === 'cards' && this.h.paused()))) { if (this.mode !== 'cards' || this.on !== this.game) { this.close(); this.mode = 'cards'; this.on = this.game; hud.setGaming(true); this.game.sit(); if (this.game.mouse) this.h.input.unlock(); } } else if (this.mode === 'cards') this.close();
    if (p.hold?.what === 'book' && this.handsWanted) p.hold = null;

    this.tuneOn(dt);
    if (this.mode === 'piano') this.keys.label(hud.currentLayout);
    if (!this.h.players.some((q) => q.hold?.what === 'piano')) this.keys.still();
    this.keys.update(dt);
    if (this.unsent.length && performance.now() - this.since > 45) this.send();
    for (const one of this.h.players) if (one.hold?.what === 'piano') {
      const to = this.goals.get(one);
      for (const i of [0, 1] as const) { if (to) one.hold.at[i] = lerp(one.hold.at[i], to[i], damp(22, dt)); one.hold.down[i] = Math.max(0, one.hold.down[i] - dt * 4); }
    }

    this.keep();
    for (const g of this.games) g.update(dt, this.keeper);
    this.waiting = Math.max(0, this.waiting - dt);
    this.laid.update(dt, this.clock);
    this.feeding.update(dt);
  }

  private explain(): void { this.tell('glass', ['KeyR', 'to sip'], ['Digit5', 'to raise it'], ['KeyH', 'to give it to somebody'], ['KeyX', 'to put it down']); }
  private beServed(which: number, dt: number): void {
    const { players, sounds, hud } = this.h, p = this.h.me(), o: Order = p.hold?.what === 'order' ? p.hold : { what: 'order', which, t: 0, reach: 0, at: new Vector3(), has: false };
    p.hold = o;
    const asking = players.flatMap((q, i) => (q.hold?.what === 'order' && (q === p || q.present) ? [{ i, t: q.hold.t }] : []));
    if (servedNow(asking) !== this.mine && this.queued < PATIENCE && o.t < COME) {
      if (!this.queued) hud.say('The bartender will be with you in a moment');
      o.t = 0; this.queued += dt; takes(o, p.x);
      return;
    }
    const was = o.t, { set, laid, grab, done } = courseOf(which), passes = (t: number): boolean => was < t && o.t >= t, bar = { x: glassX(p.x), y: BAR.h, z: this.counter.z };
    o.t += dt;
    if (DRINKS[which].shaken && passes(COME + 0.25)) sounds.noise('ice', bar, 0.5);
    if (DRINKS[which].draught) { if (passes(COME + PINT.run) || passes(COME + PINT.run + 0.95)) sounds.noise('pour', tapAt(TAPS.below, SPOUT, this.spot), 0.5); }
    else if (passes(set - MIXED + POUR)) sounds.noise('pour', bar, 0.5);
    if (passes(laid - 0.1)) sounds.noise('clink', bar, 0.18);
    if (passes(grab)) sounds.noise('clink', bar, 0.08);
    takes(o, p.x);
    if (o.t < done) return;
    p.hold = { what: 'glass', which, left: 1, sip: null, toast: null };
    this.making = null;
    this.explain();
  }

  private met = false;
  private clink(): void {
    const up = this.h.players.filter((p) => p.hold?.what === 'glass' && p.hold.toast !== null && p.hold.toast >= MEET - 0.1 && p.hold.toast < TOAST - 0.6 && this.h.near(p)), a = up[0]?.character.group.position;
    const meet = up.some((p) => p !== up[0] && p.character.group.position.distanceTo(a) < 2.2);
    if (meet && !this.met) this.h.sounds.noise('clink', a, 0.6);
    this.met = meet;
  }

  place3d(camera: Camera, dt: number): void {
    this.camera = camera;
    this.reader.place(camera, dt, this.mode === 'read');
    const by = this.offered(), q = by === null ? null : this.h.players[by];
    if (!q) { this.h.hud.setOffer(null, null, camera); return; }
    const tall = q.character.height, up = q.character.group.position.y + (q.seat ? 0.55 : tall * 0.46);
    this.h.hud.setOffer(`Take ${q.hold?.what === 'book' ? '' : 'the '}${nameOfHold(q.hold)}`, this.spot.set(q.x + Math.sin(q.yaw) * 0.45, up, q.z + Math.cos(q.yaw) * 0.45), camera, this.mode !== 'cards');
  }
}
export type { Spot };
