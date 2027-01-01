import { describe, expect, it } from 'vitest';
import { BOOKS } from '../src/play/books';
import { Dealer, emptyTable, isTable, isTwentyOne, mayAt, pack, STAKES, total } from '../src/play/cards';
import { DRINKS, liquid } from '../src/play/drinks';
import { NOISES, noise } from '../src/play/noises';
import { noteUnder, PER_PAGE, SPREAD, whereInMusic, whereSong } from '../src/play/grand';
import { clockOf, fetchSong, SONGS, strokesOf } from '../src/play/songs';
import { BLACK_KEY, WHITE_KEY } from '../src/world/props/piano';
import { brightness, RECORDINGS } from '../src/world/sounds';
import { HIGHEST, isBlack, keyAt, KEY_OF, KEY_WIDTH, LOWEST, madeFrom, nameOf, NOTE_OF, noteOf, OCTAVES, RECORDED, string } from '../src/play/piano';
import { hearHold, MENUS, nameOfHold, tellHold } from '../src/play/pastimes';
import { TREATS } from '../src/play/snacks';
import { typeset } from '../src/play/reader';
import { isMessage } from '../src/net/protocol';

describe('twenty-one', () => {
  it('counts an ace as eleven until that would break the hand', () => {
    expect(total([0, 9])).toEqual({ points: 21, soft: true });
    expect(total([0, 9, 5])).toEqual({ points: 17, soft: false });
    expect(total([0, 13]).points).toBe(12);
    expect(total([10, 11, 12]).points).toBe(30);
  });
  it('has every card in the pack once', () => { for (const s of [1, 2, 99]) expect([...pack(s)].sort((a, b) => a - b)).toEqual(Array.from({ length: 52 }, (_, i) => i)); });

  it('plays thousands of hands by the rules, for one and for four, and never makes or loses a chip', () => {
    let seed = 0;
    const d = new Dealer(() => ++seed), seen = { won: 0, lost: 0, drew: 0, natural: 0, double: 0, last: 0 };
    d.seat([true, true, true, true]); d.table.sides.forEach((s) => { s!.chips = 100; });
    for (let hand = 0; hand < 3000; hand++) {
      if (hand === 1500) d.seat([false, true, false, false]);
      for (const s of d.table.sides) if (s && s.chips < STAKES[0]) s.chips = 100;
      const all = [0, 1, 2, 3].filter((i) => d.table.sides[i]);
      if (hand % 3 === 0) for (const i of all) d.move(i, hand % 2 ? 'more' : 'less');
      const before = d.table.sides.map((s) => s?.chips ?? 0);
      for (const i of all) { expect(d.table.turn).toBe(-1); expect(d.move(i, 'deal')).toBe(true); }
      for (let guard = 0; d.table.turn >= 0; guard++) {
        expect(guard).toBeLessThan(60);
        const by = d.table.turn, s = d.table.sides[by]!, may = mayAt(d.table, by);
        expect(d.table.hidden).toBe(true);
        for (const other of all) if (other !== by) { expect(mayAt(d.table, other)).toEqual([]); expect(d.move(other, 'hit')).toBe(false); }
        if (by === 3) seen.last++;
        const p = total(s.cards).points;
        if (may.includes('double') && p === 11) { d.move(by, 'double'); seen.double++; } else d.move(by, p < 16 ? 'hit' : 'stand');
      }
      const t = d.table, cards = [...t.house, ...t.sides.flatMap((s) => s?.cards ?? [])];
      expect(new Set(cards).size).toBe(cards.length);
      expect(t.hidden).toBe(false);
      expect(isTable(JSON.parse(JSON.stringify(t)))).toBe(true);
      const house = total(t.house).points;
      t.sides.forEach((s, i) => {
        if (!s) return;
        const mine = total(s.cards).points, left = before[i] + s.won!;
        expect(s.chips).toBe(left); expect(s.stake).toBeLessThanOrEqual(Math.max(STAKES[0], s.chips));
        if (mine > 21) expect(s.won).toBe(-s.bet);
        else if (isTwentyOne(s.cards) && !isTwentyOne(t.house)) { expect(s.won).toBe(Math.ceil(s.bet * 1.5)); seen.natural++; }
        else if (!isTwentyOne(t.house) && !isTwentyOne(s.cards)) { expect(house).toBeGreaterThanOrEqual(17); expect(Math.sign(s.won!)).toBe(house > 21 ? 1 : Math.sign(mine - house)); }
        seen[s.won! > 0 ? 'won' : s.won! < 0 ? 'lost' : 'drew']++;
      });
    }
    for (const n of Object.values(seen)) expect(n).toBeGreaterThan(20);
  });

  it('goes on when a player gets up in the middle of a hand, and when another host takes it over', () => {
    let seed = 40;
    const d = new Dealer(() => ++seed), bet = (): void => { d.move(0, 'deal'); d.move(3, 'deal'); }, turn = (): number => d.table.turn;
    d.seat([true, false, false, true]); d.table.sides.forEach((s) => { if (s) s.chips = 1e6; });
    do { while (turn() >= 0) d.move(turn(), 'stand'); bet(); } while (turn() !== 0);
    d.seat([false, false, false, true]);
    expect(turn() === 3 || !d.table.hidden).toBe(true);
    do { while (turn() >= 0) d.move(3, 'stand'); d.move(3, 'deal'); } while (turn() !== 3);
    const next = new Dealer(() => 7);
    next.adopt(d.table);
    next.move(3, 'hit');
    while (next.table.turn >= 0) next.move(3, 'stand');
    const all = [...next.table.house, ...next.table.sides[3]!.cards];
    expect(new Set(all).size).toBe(all.length);
    next.seat([false, false, false, false]);
    expect(next.table.house).toEqual([]);
  });
});

describe('the piano', () => {
  it('has a key of the keyboard for every note it shows, white ones evenly spaced and black ones between', () => {
    for (let n = LOWEST; n <= HIGHEST; n++) expect(KEY_OF.has(n), String(n)).toBe(true);
    expect(new Set(NOTE_OF.values()).size).toBe(NOTE_OF.size);
    expect(keyAt(21)).toBeCloseTo(-25.5 * KEY_WIDTH); expect(keyAt(108)).toBeCloseTo(25.5 * KEY_WIDTH);
    for (let n = 22; n < 108; n++) expect(keyAt(n), String(n)).toBeGreaterThan(keyAt(n - 1));
    expect(isBlack(61)).toBe(true); expect(isBlack(64)).toBe(false);
  });
  it('sounds the note it is asked for', () => {
    const rate = 22050;
    for (const n of [45, 60, 69, 76]) {
      const s = string(n, rate), at = (f: number): number => { let a = 0, b = 0; for (let i = 2000; i < 12000; i++) { a += s[i] * Math.cos((2 * Math.PI * f * i) / rate); b += s[i] * Math.sin((2 * Math.PI * f * i) / rate); } return Math.hypot(a, b); };
      const f = 440 * 2 ** ((n - 69) / 12);
      expect(at(f), String(n)).toBeGreaterThan(8 * at(f * 2 ** (1 / 12)));
      expect(Math.max(...s)).toBeLessThanOrEqual(0.81);
      expect(Math.abs(s[s.length - 1])).toBeLessThan(0.001);
    }
  });
  it('knows notes by name, and names them on the keys', () => {
    expect(noteOf('C4')).toBe(60); expect(noteOf('A4')).toBe(69); expect(noteOf('Bb3')).toBe(58);
    expect([60, 61, 69, 71, 24].map(nameOf)).toEqual(['C4', 'C\u266f4', 'A4', 'B4', 'C1']);
  });
  it('has a recorded string within a tone of every note the keys can reach', () => {
    expect([...RECORDINGS].sort((a, b) => a - b)).toEqual(Array.from({ length: (RECORDED.to - RECORDED.from) / 3 + 1 }, (_, i) => RECORDED.from + i * 3));
    for (let n = 21; n <= 108; n++) expect(RECORDINGS, String(n)).toContain(madeFrom(n));
    for (let n = RECORDED.from; n <= RECORDED.to; n++) expect(Math.abs(madeFrom(n) - n), String(n)).toBeLessThanOrEqual(1);
    expect(LOWEST - OCTAVES * 12).toBeGreaterThanOrEqual(21); expect(HIGHEST + OCTAVES * 12).toBeLessThanOrEqual(108);
  });
  it('is played where it is touched: a white key in front, and the black one between two at the back', () => {
    for (let n = 21; n <= 108; n++) { const black = isBlack(n), { z, long } = black ? BLACK_KEY : WHITE_KEY; expect(noteUnder(keyAt(n), black ? z : z + long / 2 - 0.01), String(n)).toBe(n); }
    expect(noteUnder(keyAt(60), WHITE_KEY.z + 0.2)).toBeNull(); expect(noteUnder(2, WHITE_KEY.z)).toBeNull();
  });
  it('sounds brighter the harder it is struck', () => { for (let h = 0.1; h <= 1; h += 0.1) expect(brightness(h)).toBeGreaterThan(brightness(h - 0.1)); });
});

describe('the songbook', () => {
  it('has fifteen songs at least, each once', () => { expect(SONGS.length).toBeGreaterThanOrEqual(15); expect(new Set(SONGS.map((s) => s.id)).size).toBe(SONGS.length); expect(new Set(SONGS.map((s) => s.name)).size).toBe(SONGS.length); });
  it('reads a sheet as strokes in order, letting a key go before it is struck again', () => {
    expect(strokesOf([0, 60, 500, 50, 500, 60, 250, 80])).toEqual([[0, 60, 0.5], [0.5, 60, 0], [0.5, 60, 0.8], [0.75, 60, 0]]);
  });
  it('has a line of its own on the two pages for every song', () => {
    const at = SONGS.map((_, i) => whereSong(i)); expect(new Set(at.map(({ page, y }) => `${page} ${y}`)).size).toBe(SONGS.length);
    for (const { page, y } of at) { expect([0, 1]).toContain(page); expect(y).toBeLessThan(960); } expect(PER_PAGE * 2).toBeGreaterThanOrEqual(SONGS.length);
  });
  it('follows the music line by line, then page by page', () => {
    expect(whereInMusic(-0.3)).toEqual({ spread: 0, page: 0, system: 0, along: 0 }); expect(whereInMusic(6)).toEqual({ spread: 0, page: 0, system: 1, along: 0.5 });
    expect(whereInMusic(16)).toMatchObject({ spread: 0, page: 1, system: 0 }); expect(whereInMusic(SPREAD)).toMatchObject({ spread: 1, page: 0, system: 0 });
  });
  it('says how long a song is', () => { expect(clockOf(65.9)).toBe('1:05'); expect(clockOf(0)).toBe('0:00'); });
  it.each(SONGS.map((s) => [s.name, s] as const))('can play %s on this piano, at the length it says', async (_, song) => {
    const strokes = await fetchSong(song), down = new Set<number>(); let was = 0;
    expect(strokes.length).toBeGreaterThan(100);
    for (const [at, n, hard] of strokes) {
      expect(at).toBeGreaterThanOrEqual(was); was = at;
      expect(n).toBeGreaterThanOrEqual(21); expect(n).toBeLessThanOrEqual(108); expect(hard).toBeLessThanOrEqual(1);
      if (hard) { expect(down.has(n), `${n} at ${at}`).toBe(false); down.add(n); } else expect(down.delete(n), `${n} at ${at}`).toBe(true);
    }
    expect(down.size).toBe(0);
    expect(Math.abs(was - song.seconds)).toBeLessThan(6);
  });
});

it('makes every small sound, none of them louder than another or cut off', () => {
  for (const k of NOISES) { const s = noise(k, 22050); expect(s.reduce((most, v) => Math.max(most, Math.abs(v)), 0)).toBeCloseTo(0.7, 1); expect(Math.abs(s[s.length - 1])).toBeLessThan(0.01); expect(s.every(Number.isFinite)).toBe(true); }
});

it('leaves less in a glass the more is drunk, and never spills', () => {
  for (const g of ['tumbler', 'coupe', 'cup', 'demi', 'mug'] as const) { const top = (k: number): number => liquid(g, k)[liquid(g, k).length - 1][1]; for (let k = 0.1; k <= 1; k += 0.1) expect(top(k)).toBeGreaterThan(top(k - 0.1)); expect(top(1)).toBeLessThan(g === 'tumbler' ? 0.078 : 0.116); }
});

it('sets every book in pages that hold it', () => {
  for (const b of BOOKS) {
    const pages = typeset(b.text, (l, title) => l.length * (title ? 27 : 17), (c) => c.replace(/^(Key|Digit)/, ''));
    expect(pages.length, b.title).toBeGreaterThan(3);
    expect(pages.length, b.title).toBeLessThan(40);
    for (const p of pages) { expect(p.lines.length, b.title).toBeGreaterThan(0); for (const l of p.lines) { expect(l.y).toBeLessThan(1030); expect(l.text).not.toMatch(/\[|undefined/); } }
    const words = (s: string): string => s.replace(/\s+/g, '');
    expect(words(pages.flatMap((p) => p.lines.map((l) => l.text)).join(''))).toBe(words(b.text.map((t) => t.replace(/^# /, '').replace(/\[(?:Key|Digit)(\w)\]/g, '$1')).join('')));
  }
});

it('tells other browsers what is in the hands, and trusts nothing it cannot be', () => {
  const state = (h: unknown): unknown => ({ t: 'state', s: { i: 1, x: 0, z: 0, yaw: 0, seat: -1, gy: 0, gp: 0, y: 0, h } });
  for (const h of [{ what: 'glass', which: DRINKS.length - 1, left: 0.4, sip: 0.5, toast: null }, { what: 'book', which: 2 }, { what: 'mix', which: 3, t: 1.25 }, { what: 'snack', which: TREATS.length - 1, left: 0.5, bite: 0.25 }, { what: 'snack', which: 0, left: 1, bite: null }] as const) {
    const told = tellHold(h);
    expect(isMessage(state(told))).toBe(true);
    expect(hearHold(told, null)).toEqual(h);
  }
  expect(hearHold(tellHold({ what: 'piano', at: [0, 0], down: [0, 0] }), null)?.what).toBe('piano');
  expect(hearHold([5, 99, 1, -1], null)).toBeNull(); expect(hearHold([1, 99, 1], null)).toBeNull(); expect(hearHold([9], null)).toBeNull(); expect(hearHold(undefined, null)).toBeNull();
  for (const h of [[], ['1'], [1, 2, 3, 4, 5, 6], 'glass', [NaN]]) expect(isMessage(state(h))).toBe(false);
  expect(isMessage({ t: 'notes', by: 1, n: [[60, 0.8, 0], [108, 0, 900]] })).toBe(true);
  for (const n of [[], [[12, 0.5, 0]], [[60, 2, 0]], [[60, 0.5]], [[60.5, 0.5, 0]]]) expect(isMessage({ t: 'notes', by: 1, n })).toBe(false);
  const told = (more: object) => isMessage({ t: 'dealt', dealt: { v: 5, rest: null, table: emptyTable(), ...more } });
  expect([told({}), told({ rest: 30_000 })]).toEqual([true, true]); for (const odd of [{ v: -1 }, { v: 0.5 }, { rest: -1 }, { rest: 60_001 }, { rest: undefined }, { table: null }, { table: { ...emptyTable(), house: [60] } }]) expect(told(odd), JSON.stringify(odd)).toBe(false);
  expect(isMessage({ t: 'table', table: { ...emptyTable(), hand: 1, house: [60] } })).toBe(false);
});

it('serves every drink and every treat in one place, and only there', () => {
  const all = Object.values(MENUS).flat().map((d) => `${d.what} ${d.which}`);
  expect(new Set(all).size).toBe(all.length); expect(all.length).toBe(DRINKS.length + TREATS.length);
  expect(MENUS.order.every((d) => d.what === 'drink' && !DRINKS[d.which].hot)).toBe(true);
  expect(MENUS.cart.length).toBeGreaterThan(1); expect(MENUS.coffee.some((d) => d.what === 'treat')).toBe(true);
});

it('does not start a sip again for being told of it late', () => {
  const was = { what: 'glass', which: 0, left: 1, sip: 0.5, toast: null } as const;
  expect(hearHold([1, 0, 1, 0.4, -1], was)).toEqual(was);
  expect(hearHold([1, 0, 1, 0, -1], { ...was, sip: 1.5 })).toMatchObject({ sip: 0 });
  expect(hearHold([1, 0, 1, -1, -1], was)).toMatchObject({ sip: null });
});

it('has a name for what can be given, and none for what cannot', () => {
  expect(nameOfHold({ what: 'snack', which: 0, left: 1, bite: null })).toBe('popcorn');
  expect(nameOfHold({ what: 'mix', which: 0, t: 0 })).toBe(''); expect(nameOfHold(null)).toBe('');
});
