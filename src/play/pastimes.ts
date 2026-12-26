import { Group, Vector3, type Camera, type Scene } from 'three';
import { clamp, damp, lerp } from '../core/math';
import type { Action } from '../core/bindings';
import type { Input } from '../core/input';
import { labelFor } from '../core/keyboard-layout';
import { MEET, MIXED, POUR, SHAKE, SIP, SWALLOW, TOAST, type Hold } from '../characters/holding';
import type { Session } from '../net/session';
import type { Player } from '../player/controller';
import { looksAt, type Seat } from '../player/seats';
import type { Materials } from '../render/materials/library';
import type { Hud } from '../ui/hud';
import { PianoKeys } from '../ui/keys';
import { ARCH, GROUND_FLOOR } from '../world/layout';
import { BOOKTABLE, CARDS, SHELVES, STOOL } from '../world/parlour';
import type { HouseSounds, Spot } from '../world/sounds';
import { BOOKS } from './books';
import { Dealer, emptyTable, mayAt, MOVES, total, type Move, type Table } from './cards';
import { DRINKS, SIPS } from './drinks';
import { keyAt, NOTE_OF, TUNES } from './piano';
import { Reader } from './reader';
import { CardTable } from './table';

/** What a guest has in hand as other browsers are told it, and back again (net/protocol.ts, `h`). */
export function tellHold(h: Hold | null): number[] | undefined {
  if (!h) return undefined;
  const two = (n: number): number => Math.round(n * 100) / 100;
  return h.what === 'glass' ? [1, h.which, two(h.left), h.sip === null ? -1 : two(h.sip), h.toast === null ? -1 : two(h.toast)] : h.what === 'book' ? [2, h.which] : h.what === 'mix' ? [3, h.which, two(h.t)] : [4];
}
export function hearHold(n: readonly number[] | undefined, was: Hold | null): Hold | null {
  const [what, which = 0, left = 0, sip = -1, toast = -1] = n ?? [];
  if (what === 1 && DRINKS[which]) return { what: 'glass', which, left: clamp(left, 0, 1), sip: sip < 0 ? null : sip, toast: toast < 0 ? null : toast };
  if (what === 2 && BOOKS[which]) return { what: 'book', which };
  if (what === 3 && DRINKS[n?.[1] ?? 1]) return { what: 'mix', which: n?.[1] ?? 1, t: Math.max(0, n?.[2] ?? 0.6) };
  if (what === 4) return was?.what === 'piano' ? was : { what: 'piano', at: [0.22, -0.22], down: [0, 0] };
  return null;
}

type Mode = 'order' | 'shelf' | 'read' | 'piano' | 'cards';
type Notes = [number, number, number][];

export interface House {
  scene: Scene; mats: Materials; hud: Hud; input: Input; session: Session; sounds: HouseSounds;
  players: readonly Player[];
  me(): Player;
  /** The chairs and stools downstairs. */
  seats: readonly Seat[];
  /** Whether the player is on the ground floor and free to do things. */
  downstairs(): boolean;
  lookYaw(): number;
  /** Whether guest `i` can be heard: they are in the house. */
  near(p: Player): boolean;
}

/** Everything there is to do in the house besides watching: the bar, the books, the piano and the card table. */
export class Pastimes {
  private mode: Mode | null = null;
  private pick = { drink: 0, book: 0 };
  /** A drink being made: which, and for how long already. */
  private making: { which: number; t: number } | null = null;
  private reader = new Reader();
  private keys: PianoKeys;
  private cards: CardTable;
  private dealer = new Dealer();
  private table: Table = emptyTable();
  private kept = true;
  private who: Player;
  private stool: Seat;
  private chairs: [Seat, Seat];
  private wing: Seat | null;
  /** Where each pianist's hands are on their way to. */
  private goals = new Map<Player, [number, number]>();
  private sounding = new Map<string, { off(): void }>();
  /** What was played and has not been sent yet, and when the first of it was. */
  private unsent: Notes = [];
  private since = 0;
  private tune: { i: number; t: number; next: number; ends: [number, number][] } | null = null;
  private told = new Set<string>();
  private spot = new Vector3();

  constructor(private h: House) {
    this.who = h.me();
    const at = (x: number, z: number): Seat => h.seats.reduce((a, b) => (Math.hypot(b.x - x, b.z - z) < Math.hypot(a.x - x, a.z - z) ? b : a));
    this.stool = at(STOOL.x, STOOL.z);
    this.chairs = [at(CARDS.x, CARDS.z - 0.62), at(CARDS.x, CARDS.z + 0.62)];
    this.wing = at(BOOKTABLE.x - 0.25, BOOKTABLE.z - 0.65);
    this.cards = new CardTable(h.mats);
    const on = new Group();
    on.position.set(CARDS.x, CARDS.top, CARDS.z); on.userData.dynamic = true; on.add(this.cards.group);
    h.scene.add(on, this.reader.group);
    this.cards.onCard = () => h.sounds.noise('card', { x: CARDS.x, y: 0, z: CARDS.z }, 0.5);
    this.keys = h.hud.mountPiano({ press: (n) => { this.endTune(); this.press(n, 0.8); }, release: (n) => this.release(n), tune: (i) => this.playTune(i), leave: () => this.leavePiano() });
    h.input.taken = (code, down, again) => this.typed(code, down, again);
  }

  /** Whether something here has the player's attention: no other prompts, and the seat's own key is not for getting up. */
  get busy(): boolean { return this.mode !== null || this.making !== null; }
  /** Whether they stand still for it. */
  get still(): boolean { return this.mode === 'order' || this.mode === 'shelf' || this.mode === 'read' || this.making !== null; }
  /** Whether the mouse is free on purpose. */
  get mouse(): boolean { return this.mode === 'piano'; }
  /** Whether their own guest is out of the camera's way. */
  get eyes(): boolean { return this.mode === 'read' || this.mode === 'cards'; }

  /** Where the camera goes for it, or null to leave it be. */
  shot(from: Vector3, at: Vector3): boolean {
    const me = this.h.me();
    if (this.mode === 'read') {
      me.eyes(from);
      at.set(from.x + Math.sin(me.yaw), from.y - 0.22, from.z + Math.cos(me.yaw));
      return true;
    }
    if (this.mode === 'cards') {
      const near = this.side() ? 1 : -1;
      from.set(CARDS.x, CARDS.top + 0.66, CARDS.z + near * 0.5); at.set(CARDS.x, CARDS.top, CARDS.z + near * 0.2);
      return true;
    }
    if (this.mode === 'order' || this.making) {
      // From across the counter, on the side of the glass: the arm that pours would hide it from the other.
      const tall = me.character.height, up = me.floor + (me.seat ? 0.25 : 0), across = clamp(me.z - GROUND_FLOOR.z0 - 0.35, 0.2, 1), along = Math.sqrt(1.2 - across * across);
      from.set(me.x - along, up + tall * 0.72 + 0.12, me.z - across);
      at.set(me.x - 0.04, up + tall * 0.64, me.z - 0.12);
      return true;
    }
    return false;
  }
  /** Which way they turn while they stand still for it: to the counter. */
  get facing(): number | null { return this.mode === 'order' || this.making ? Math.PI : null; }

  /** What E would do here, and where to say so. `seat` is the seat in reach, which is the other thing E could do. */
  prompt(seat: Seat | null): { text: string; at: Vector3 } | null {
    const p = this.place(seat);
    if (!p) return null;
    return p === 'bar' ? { text: 'Order a drink', at: this.spot.set(clamp(this.h.me().x, ARCH.x - 1, ARCH.x + 1), 1.24, GROUND_FLOOR.z0 + 0.42) }
      : p === 'shelves' ? { text: 'Take a book', at: this.spot.set(SHELVES.x + 0.2, 1.35, SHELVES.z) } : { text: 'Take a book', at: this.spot.set(BOOKTABLE.x, 0.85, BOOKTABLE.z) };
  }

  private place(seat: Seat | null): 'bar' | 'shelves' | 'pile' | null {
    const { me, downstairs, lookYaw } = this.h, p = me();
    if (this.busy || p.seat || !downstairs()) return null;
    const spots = [
      { is: 'bar' as const, x: clamp(p.x, ARCH.x - 1.05, ARCH.x + 1.05), z: GROUND_FLOOR.z0 + 0.4, reach: 1.15 },
      { is: 'shelves' as const, x: SHELVES.x, z: clamp(p.z, SHELVES.z - 0.7, SHELVES.z + 0.7), reach: 1.25 },
      { is: 'pile' as const, x: BOOKTABLE.x, z: BOOKTABLE.z, reach: 0.85 },
    ].filter((s) => Math.hypot(s.x - p.x, s.z - p.z) < s.reach);
    const best = spots[0];
    if (!best || (seat && !looksAt(p, lookYaw(), best, seat))) return null;
    return best.is;
  }

  private side(): 0 | 1 | -1 { const s = this.h.me().seat; return s === this.chairs[0] ? 0 : s === this.chairs[1] ? 1 : -1; }

  /** A key of the game was pressed in the room. Says whether it was for something here. `seat` is the seat in reach. */
  act(action: Action, seat: Seat | null): boolean {
    const { me, hud } = this.h, p = me();
    if (this.making) return !['mic', 'chat', 'pause'].includes(action);
    if (this.mode === 'order' || this.mode === 'shelf') {
      const drinks = this.mode === 'order';
      if (action === 'left' || action === 'right') {
        const by = action === 'left' ? -1 : 1, n = drinks ? DRINKS.length : BOOKS.length, k = drinks ? 'drink' : 'book';
        this.pick[k] = (this.pick[k] + by + n) % n;
        this.choose();
      } else if (action === 'interact') {
        this.close();
        if (drinks) { p.hold = null; this.making = { which: this.pick.drink, t: 0 }; }
        else { p.hold = { what: 'book', which: this.pick.book }; this.read(); }
      } else if (action === 'back' || action === 'pause') this.close();
      else return !['mic', 'chat'].includes(action);
      return true;
    }
    if (this.mode === 'read') {
      if (action === 'left' || action === 'right') { if (this.reader.turn(action === 'left' ? -1 : 1)) { this.h.sounds.noise('page', p.character.group.position, 0.5); this.caption(); } }
      else if (action === 'interact' || action === 'back' || action === 'use' || action === 'pause') this.close();
      else if (action === 'drop') { this.close(); p.hold = null; }
      else return !['mic', 'chat'].includes(action);
      return true;
    }
    if (this.mode === 'cards') {
      const side = this.side();
      if (side < 0) return false;
      const may = mayAt(this.table, side as 0 | 1);
      const want: Move | null = action === 'interact' ? (may.includes('deal') ? 'deal' : 'hit') : action === 'use' ? 'stand' : action === 'drop' ? 'double' : null;
      if (action === 'back') { this.close(); p.interact(); return true; }
      if (want) { if (may.includes(want)) this.play(want); return true; }
      return false;
    }
    if (action === 'interact') {
      const at = this.place(seat);
      if (!at) return false;
      this.begin(at === 'bar' ? 'order' : 'shelf');
      return true;
    }
    if (action === 'use') {
      const h = p.hold;
      if (h?.what === 'glass') { if (h.left <= 0.02) hud.say('Your glass is empty. The bar will pour another'); else if (h.sip === null && h.toast === null) p.hold = { ...h, sip: 0 }; }
      else if (h?.what === 'book') this.read();
      else if (this.h.downstairs() && p.seat && Math.abs(p.seat.x - ARCH.x) < 1 && p.seat.z < GROUND_FLOOR.z0 + 1.1) this.begin('order');
      else if (this.h.downstairs() && p.seat && p.seat === this.wing) this.begin('shelf');
      else return false;
      return true;
    }
    if (action === 'drop') { if (!p.hold || p.hold.what === 'piano') return false; p.hold = null; return true; }
    if (action === 'toast') {
      const h = p.hold;
      if (h?.what !== 'glass') hud.say('Get a drink at the bar first'); else if (h.sip === null && h.toast === null) p.hold = { ...h, toast: 0 };
      return true;
    }
    return false;
  }

  private begin(mode: 'order' | 'shelf'): void {
    this.mode = mode;
    const h = this.h.me().hold;
    if (h?.what === 'glass') this.pick.drink = h.which;
    this.choose();
  }
  private choose(): void {
    const { hud } = this.h;
    if (this.mode === 'order') { const d = DRINKS[this.pick.drink]; hud.setChooser({ label: 'The bar', name: d.name, note: d.of, confirm: 'Order', leave: 'Step away' }); }
    else { const b = BOOKS[this.pick.book]; hud.setChooser({ label: 'The books', name: b.title, note: b.about, confirm: 'Take it', leave: 'Step away', wide: true }); }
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
    if (h?.what === 'book') this.h.hud.setChooser({ name: `${page} of ${of}`, confirm: 'Close the book', more: [{ action: 'drop', text: 'Put it back' }] });
  }

  /** Leaves off whatever it is, as Escape does and as pausing or leaving the house must. */
  close(): void {
    if (this.mode === 'piano') { this.endTune(); for (const n of [...this.down]) this.release(n); this.h.hud.setPlaying(false); }
    else if (this.mode) this.h.hud.setChooser(null);
    this.mode = null;
  }
  /** Out of the house, or into another room: nothing comes along. */
  empty(): void { this.close(); this.making = null; this.h.me().hold = null; }

  // The piano. ------------------------------------------------------------------------------------

  private down = new Set<number>();
  private typed(code: string, down: boolean, again: boolean): boolean {
    if (this.mode !== 'piano') return false;
    if (code === 'Escape') { if (down && !again) this.leavePiano(); return true; }
    const n = NOTE_OF.get(code);
    // Enter still opens the chat; every other key keeps quiet.
    if (n === undefined) return code !== 'Enter' && code !== 'NumpadEnter';
    if (again) return true;
    if (down) { this.endTune(); this.press(n, 0.8); } else this.release(n);
    return true;
  }
  private leavePiano(): void {
    if (this.mode !== 'piano') return;
    this.close();
    this.h.me().hold = null;
    this.h.me().interact();
    this.h.input.lock();
  }
  private press(n: number, hard: number): void {
    if (this.down.has(n)) return;
    this.down.add(n);
    this.keys.light(n, true);
    this.strike(this.h.me(), n, hard);
    this.queue(n, hard);
  }
  private release(n: number): void {
    if (!this.down.delete(n)) return;
    this.keys.light(n, false);
    this.strike(this.h.me(), n, 0);
    this.queue(n, 0);
  }
  private queue(n: number, hard: number): void {
    const now = performance.now();
    if (!this.unsent.length) this.since = now;
    if (this.unsent.length < 32) this.unsent.push([n, hard, Math.min(1000, Math.round(now - this.since))]);
  }
  /** `p` strikes a key, or lets it go: it is heard, and their hand comes down on it. */
  private strike(p: Player, n: number, hard: number): void {
    const id = `${p.character.name}:${n}`;
    if (!hard) { this.sounding.get(id)?.off(); this.sounding.delete(id); return; }
    if (!this.h.near(p)) return;
    this.sounding.get(id)?.off();
    const s = this.h.sounds.note(n, hard, { x: STOOL.x, y: 0, z: GROUND_FLOOR.z0 + 0.3 });
    if (s) this.sounding.set(id, s); else this.sounding.delete(id);
    if (p.hold?.what !== 'piano') return;
    // The nearer hand takes it, and they never cross.
    const x = clamp(-keyAt(n), -0.42, 0.42), to = this.goals.get(p) ?? [...p.hold.at] as [number, number], i = Math.abs(x - to[0]) <= Math.abs(x - to[1]) ? 0 : 1;
    to[i] = x;
    if (to[0] - to[1] < 0.12) { if (i) to[0] = to[1] + 0.12; else to[1] = to[0] - 0.12; }
    this.goals.set(p, to);
    p.hold.down[i] = 1;
  }
  /** Someone else played these. */
  hearNotes(by: number, notes: Notes): void {
    const p = this.h.players[by];
    if (p) for (const [n, hard, late] of notes) window.setTimeout(() => this.strike(p, n, hard), 90 + late);
  }
  private playTune(i: number): void {
    const same = this.tune?.i === i;
    this.endTune();
    if (same) return;
    this.tune = { i, t: -0.3, next: 0, ends: [] };
    this.keys.playing(i);
  }
  private endTune(): void {
    if (!this.tune) return;
    for (const [, n] of this.tune.ends) this.release(n);
    this.tune = null;
    this.keys.playing(-1);
  }
  private tuneOn(dt: number): void {
    const s = this.tune;
    if (!s) return;
    const t = TUNES[s.i];
    s.t += dt;
    s.ends = s.ends.filter(([at, n]) => { if (s.t < at) return true; this.release(n); return false; });
    while (s.next < t.notes.length && t.notes[s.next][0] * t.beat <= s.t) {
      const [at, n, held] = t.notes[s.next++];
      // Struck again while it still sounds: let go first.
      s.ends = s.ends.filter(([, m]) => { if (m !== n) return true; this.release(m); return false; });
      this.press(n, n < 60 ? 0.5 : 0.75);
      s.ends.push([(at + held * 0.94) * t.beat, n]);
    }
    if (s.next >= t.notes.length && !s.ends.length) this.endTune();
  }

  // The card table. -------------------------------------------------------------------------------

  /** Whether this browser keeps the game: the host does, and anyone alone in the house. */
  private get keeper(): boolean { return !this.h.session.online || this.h.session.isHost; }
  private play(what: Move): void {
    if (this.keeper) { const side = this.side(); if (side >= 0 && this.dealer.move(side as 0 | 1, what)) this.deal(); } else this.h.session.askPlay(MOVES.indexOf(what));
  }
  /** Host side: guest `by` wants to make a move. */
  asked(by: number, move: number): void {
    const i = this.chairs.findIndex((c) => c === this.h.players[by]?.seat);
    if (this.keeper && i >= 0 && this.dealer.move(i as 0 | 1, MOVES[move])) this.deal();
  }
  /** Host side: guest `i` has just come in. */
  arrived(i: number): void { if (this.table.hand) this.h.session.showTable(this.table, i); }
  /** The table changed under this browser's hands: everyone is shown. */
  private deal(): void { this.hearTable(structuredClone(this.dealer.table)); this.h.session.showTable(this.table); }
  hearTable(t: Table): void {
    this.table = t;
    this.cards.view = this.side() === 1 ? 1 : 0;
    this.cards.show(t);
    if (this.mode === 'cards') this.say();
  }
  private say(): void {
    const side = this.side(), t = this.table, s = side < 0 ? null : t.sides[side as 0 | 1];
    if (!s) return;
    const may = mayAt(t, side as 0 | 1), mine = total(s.cards).points, house = total(t.hidden ? t.house.slice(0, 1) : t.house).points, over = s.won !== null;
    const name = !s.cards.length ? 'Twenty-one' : over ? (s.won! > 0 ? `You win ${s.won}` : s.won === 0 ? 'A draw' : mine > 21 ? `${mine}. You went over` : 'The house wins') : `You have ${mine}`;
    const note = !s.cards.length ? `Get closer to 21 than the house. ${s.chips} in chips` : `${t.hidden ? 'The house shows' : 'The house has'} ${house}. You have ${s.chips} in chips`;
    this.h.hud.setChooser({
      name, note: !over && t.turn !== side && t.turn >= 0 ? 'Waiting for the other player' : note, plain: true,
      confirm: may.includes('deal') ? 'Deal' : may.includes('hit') ? 'Take a card' : '', leave: 'Get up',
      more: [...(may.includes('stand') ? [{ action: 'use' as const, text: 'Stay' }] : []), ...(may.includes('double') ? [{ action: 'drop' as const, text: 'Double' }] : [])],
    });
  }

  // Every frame. ----------------------------------------------------------------------------------

  update(dt: number): void {
    const { me, hud, session, sounds } = this.h, p = me();
    if (p !== this.who) { p.hold = this.who.hold; this.who.hold = null; this.who = p; }
    const h = p.hold;
    // The drink being made: shaken, poured, handed over.
    if (this.making) {
      const m = this.making, from = DRINKS[m.which].shaken ? SHAKE : 0, was = m.t, here = p.character.group.position, passes = (t: number): boolean => was < t && m.t >= t;
      m.t += dt;
      if (from && passes(0.25)) sounds.noise('ice', here, 0.5);
      if (passes(from + POUR)) sounds.noise('pour', here, 0.5);
      if (m.t < from + MIXED) p.hold = { what: 'mix', which: m.which, t: m.t };
      else {
        p.hold = { what: 'glass', which: m.which, left: 1, sip: null, toast: null };
        this.making = null;
        if (!this.told.has('glass')) { this.told.add('glass'); const key = (c: string): string => labelFor(c, hud.currentLayout); hud.say(`${key('KeyR')} to sip, ${key('Digit5')} to raise it, ${key('KeyX')} to put it down`); }
      }
    } else if (h?.what === 'glass') {
      let { left, sip, toast } = h;
      if (sip !== null) { const was = sip; sip += dt; if (was < SWALLOW && sip >= SWALLOW) left = Math.max(0, left - 1 / SIPS); if (sip >= SIP) sip = null; }
      if (toast !== null) { toast += dt; if (toast >= TOAST) toast = null; }
      if (sip !== h.sip || toast !== h.toast) p.hold = { ...h, left, sip, toast };
    }
    this.clink();
    hud.setHolding(this.mode || this.making ? null : h?.what === 'glass' ? 'Sip' : h?.what === 'book' ? 'Read' : null, h?.what === 'book' ? 'book' : 'glass', h?.what === 'book' ? 'Put it back' : 'Put it down');

    // Sitting down at the piano or the cards begins it, and getting up ends it.
    if (p.seat === this.stool) {
      if (this.mode !== 'piano') { this.close(); this.mode = 'piano'; p.hold = { what: 'piano', at: [0.22, -0.22], down: [0, 0] }; hud.setPlaying(true); this.h.input.unlock(); }
    } else if (this.mode === 'piano' || (h?.what === 'piano')) { this.close(); p.hold = null; }
    if (this.side() >= 0) { if (this.mode !== 'cards') { this.close(); this.mode = 'cards'; this.hearTable(this.table); } } else if (this.mode === 'cards') this.close();

    this.tuneOn(dt);
    if (this.unsent.length && performance.now() - this.since > 45) { session.playNotes(this.unsent); this.unsent = []; }
    for (const one of this.h.players) if (one.hold?.what === 'piano') {
      const to = this.goals.get(one);
      for (const i of [0, 1] as const) { if (to) one.hold.at[i] = lerp(one.hold.at[i], to[i], damp(22, dt)); one.hold.down[i] = Math.max(0, one.hold.down[i] - dt * 4); }
    }

    if (this.keeper) {
      // Whoever becomes the host goes on with the game that was being played.
      if (!this.kept) this.dealer.adopt(this.table);
      const on = (c: Seat): boolean => this.h.players.some((q) => q.seat === c && (q === p || q.present));
      if (this.dealer.seat([on(this.chairs[0]), on(this.chairs[1])])) this.deal();
    }
    this.kept = this.keeper;
    this.cards.update(dt);
  }

  private met = false;
  /** Two raised glasses near each other touch. */
  private clink(): void {
    const up = this.h.players.filter((p) => p.hold?.what === 'glass' && p.hold.toast !== null && p.hold.toast >= MEET - 0.1 && p.hold.toast < TOAST - 0.6 && this.h.near(p)), a = up[0]?.character.group.position;
    const meet = up.some((p) => p !== up[0] && p.character.group.position.distanceTo(a) < 2.2);
    if (meet && !this.met) this.h.sounds.noise('clink', a, 0.6);
    this.met = meet;
  }

  /** Once the camera is where it goes. */
  place3d(camera: Camera, dt: number): void { this.reader.place(camera, dt, this.mode === 'read'); }
}
export type { Spot };
