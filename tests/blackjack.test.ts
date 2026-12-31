import { Box3, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, Ray, Vector3 } from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { adviceFor, platesFor, REACH, tellHand, unseenBet } from '../src/play/blackjack';
import { Dealer, emptyTable, moment, newSide, patience, THINKING, total, WAITING, type Table } from '../src/play/cards';
import { advise, houseEnds } from '../src/play/odds';
import { betChips, CardTable, countFor, houseCount } from '../src/play/table';
import type { Materials } from '../src/render/materials/library';
import { changeFor, KINDS } from '../src/world/props/chips';
import { ANGLES, JACK, onTable } from '../src/world/props/jack-table';
import { Placard } from '../src/world/props/signs';

const c = (rank: number, suit = 0): number => rank - 1 + suit * 13;
const key = (a: string): string => ({ interact: 'E', use: 'R', drop: 'X', subtitles: 'C', left: 'A', right: 'D', back: 'S', forward: 'W', jump: 'Space', view: 'V' })[a] ?? '?';

describe('the odds on the hint card', () => {
  it('are exact: sixteen against an eight breaks 29 times in 49 and should still take a card', () => {
    const a = advise([c(9), c(7)], c(8), [], true);
    expect(a.best).toBe('hit'); expect(a.breaks).toBeCloseTo(29 / 49, 9); expect(a.loses).toBeCloseTo(0.763, 3); expect(a.wins + a.loses).toBeCloseTo(1, 9);
  });
  it('count the cards that lie face up before the others', () => {
    const tens = [c(10), c(11), c(12), c(13), c(10, 1), c(11, 1), c(12, 1), c(13, 1)];
    expect(advise([c(9), c(7)], c(8), tens, true).breaks).toBeCloseTo(21 / 41, 9);
  });
  it('agree with what every book of blackjack says about the plain hands', () => {
    for (const [mine, up, best] of [[[5, 6], 6, 'double'], [[10, 10], 6, 'stand'], [[10, 2], 10, 'hit'], [[10, 3], 5, 'stand'], [[1, 8], 7, 'stand'], [[2, 3], 1, 'hit'], [[10, 7], 10, 'stand']] as const) expect(advise(mine.map((r, i) => c(r, i)), c(up, 2), [], true).best, `${mine} against ${up}`).toBe(best);
    expect(advise([c(5), c(6)], c(6), [], false).best).toBe('hit');
  });
  it('know every way the house can end', () => {
    const full = [4, 4, 4, 4, 4, 4, 4, 4, 4, 16];
    for (let up = 0; up < 10; up++) { const left = [...full]; left[up]--; const ends = houseEnds(up, left); expect(ends.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 9); expect(ends[5]).toBeCloseTo(up === 0 ? 16 / 51 : up === 9 ? 4 / 51 : 0, 9); }
  });
});

describe('the sand', () => {
  it('waits for nobody who has no coin left to bet', () => {
    const d = new Dealer(() => 3); d.seat([true, true, true, false]); d.table.sides[0]!.chips = 9; d.table.sides[1]!.chips = 1;
    d.move(0, 'deal'); expect([d.table.hand, patience(d.table)]).toEqual([0, WAITING]); d.move(1, 'deal'); expect(d.table.hand).toBe(1); expect(d.table.sides.map((s) => s?.cards.length)).toEqual([2, 2, 0, undefined]);
  });
  it('gives eight seconds to bet and twenty for a card', () => { expect([WAITING, THINKING]).toEqual([8, 20]); });
  it('runs for nobody who sits alone, and for each card and each bet in company', () => {
    let seed = 3;
    const d = new Dealer(() => seed++);
    const seat = (...on: boolean[]): void => { d.seat(on); for (const s of d.table.sides) if (s) s.chips = 100; };
    seat(true, false, false, false); expect(patience(d.table)).toBe(0); d.move(0, 'deal'); expect(patience(d.table)).toBe(0); while (d.table.turn >= 0) d.move(0, 'stand');
    seat(true, true, false, false); expect(patience(d.table)).toBe(0); d.move(1, 'deal'); expect(patience(d.table)).toBe(WAITING);
    expect(d.tick(WAITING - 1)).toBe(false); expect(d.tick(2)).toBe(true); expect(d.table.sides[0]!.cards).toEqual([]); expect(d.table.sides[1]!.cards).toHaveLength(2);
    if (d.table.turn === 1) { expect(patience(d.table)).toBe(THINKING); const at = moment(d.table); d.tick(THINKING - 1); if (d.move(1, 'hit') && d.table.turn === 1) { expect(moment(d.table)).not.toBe(at); expect(d.tick(THINKING - 1)).toBe(false); } }
  });
});

describe('the card before the player', () => {
  const t: Table = { ...emptyTable(), hand: 3, sides: [null, { ...newSide(), cards: [c(9), c(7)], done: false, bet: 10, chips: 90 }, { ...newSide(), cards: [c(10), c(12)], bet: 10 }, null], house: [c(8), c(2)], hidden: true, turn: 1 };
  it('says what is best and why, only to the one whose turn it is', () => {
    const said = tellHand(t, 1, adviceFor(t, 1), key as never, () => 'Fox')!;
    expect(said).toEqual({ head: 'Take a card', lines: ['Press E', '16 is too low to win.'], foot: 'V hides this help' });
    expect(adviceFor(t, 2)).toBeNull(); expect(tellHand(t, 2, null, key as never, () => 'Fox')!.lines).toEqual(['Fox is playing']); expect(tellHand(t, 0, null, key as never, () => '')).toBeNull();
  });
  it('asks for no sums: every order is one key and one reason, with no odds', () => {
    const order = (mine: number[], up: number): string => { const h = structuredClone(t); h.sides[1]!.cards = mine; h.house[0] = up; const s = tellHand(h, 1, adviceFor(h, 1), key as never, () => '')!; return [s.head, ...s.lines].join(' | '); };
    expect(order([c(10), c(12)], c(6))).toBe('Stop here | Press R | 20 is a great hand.'); expect(order([c(10), c(3)], c(5))).toBe('Stop here | Press R | Another card is too risky.'); expect(order([c(5), c(6)], c(6, 1))).toBe('Double your bet | Press C | Good cards! You get one more.'); expect(order([c(2), c(3)], c(10))).toBe('Take a card | Press E | It cannot take you over 21.');
  });
  it('makes one plate glow, the best one, and none for whoever hides the help', () => {
    const glow = (best: 'hit' | 'stand' | null): (boolean | undefined)[] => platesFor(t, 1, false, key as never, best).map((p) => p!.best); expect(glow('hit')).toEqual([true, false, false]); expect(glow('stand')).toEqual([false, true, false]); expect(glow(null)).toEqual([undefined, undefined, undefined]);
    const idle = platesFor({ ...t, turn: -1 }, 1, false, key as never); expect(idle.map((p) => [p!.says, p!.best])).toEqual([['Play', true], ['Bet 1', false], ['Get up', false]]);
  });
  it('counts each hand on a tile, and never more of the house than lies open', () => {
    expect(countFor([], null, true)).toBeNull(); expect(countFor([c(9), c(7)], null, true)).toEqual({ points: '16', under: 'YOU', tone: 'plain' }); expect(countFor([c(9), c(7)], null, false)!.under).toBe('');
    expect(countFor([c(10), c(9), c(5)], null, true)).toEqual({ points: '24', under: 'OVER 21', tone: 'lose' }); expect([10, -10, 0].map((won) => countFor([c(10), c(8)], won, true))).toEqual([{ points: '18', under: 'WINS', tone: 'win' }, { points: '18', under: 'LOSES', tone: 'lose' }, { points: '18', under: 'DRAW', tone: 'plain' }]);
    expect(houseCount([], true)).toBeNull(); expect(houseCount([c(8)], true)).toEqual({ points: '8 + ?', under: 'HOUSE', tone: 'plain' }); expect(houseCount([c(8), c(10)], false)!.points).toBe('18'); expect(houseCount([c(8), c(6), c(10)], false)).toEqual({ points: '24', under: 'OVER 21', tone: 'lose' });
  });
  it('never gives away the hidden card', () => {
    const other = structuredClone(t); other.house[1] = c(13, 3);
    expect(tellHand(other, 1, adviceFor(other, 1), key as never, () => '')).toEqual(tellHand(t, 1, adviceFor(t, 1), key as never, () => ''));
  });
  it('knows what part of a bet nobody has seen leave when a hand is over at once', () => {
    const at = (hand: number, bet: number, won: number | null) => ({ ...emptyTable(), hand, sides: [{ ...newSide(), bet, won }, null, null, null] });
    expect(unseenBet(at(3, 10, -10), at(4, 20, 30), 0)).toBe(20); expect(unseenBet(at(4, 10, null), at(4, 20, 20), 0)).toBe(10); expect(unseenBet(at(4, 10, null), at(4, 10, 10), 0)).toBe(0);
    expect(unseenBet(at(3, 10, 10), at(4, 10, null), 0)).toBe(0); expect(unseenBet(at(4, 10, 10), at(4, 10, 10), 0)).toBe(0); expect(unseenBet(at(3, 10, 10), at(4, 0, null), 0)).toBe(0); expect(unseenBet(at(3, 0, null), at(4, 10, 10), 1)).toBe(0);
  });
  it('says how it ended', () => {
    const end = (won: number, mine: number[], house: number[]): (string | undefined)[] => { const s = tellHand({ ...t, turn: -1, hidden: false, house, sides: [null, { ...newSide(), cards: mine, bet: 10, won }, null, null] }, 1, null, key as never, () => '')!; return [s.head, s.lines[0], s.tone]; };
    expect(end(10, [c(10), c(9)], [c(10), c(8)])).toEqual(['You win 20', 'Your 19 beats 18.', 'win']); expect(end(-10, [c(10), c(9), c(5)], [c(10), c(8)])).toEqual(['You lose 10', 'You went over 21.', 'lose']); expect(end(0, [c(10), c(8)], [c(9), c(9)])).toEqual(['A draw', 'You both have 18.', undefined]); expect(end(15, [c(1), c(13)], [c(10), c(8)])[0]).toBe('You win 25');
  });
  it('has plates that are lit only for what may be done', () => {
    expect(platesFor(t, 1, false, key as never).map((p) => p!.lit)).toEqual([true, true, true]); expect(platesFor(t, 2, false, key as never).map((p) => p && p.lit)).toEqual([false, false, null]); expect(platesFor(t, 1, true, key as never).map((p) => p && p.lit)).toEqual([false, false, null]);
  });
});

describe('the table', () => {
  const plain = new MeshBasicMaterial(), mats = new Proxy({}, { get: (_, k) => (['brass', 'paper', 'bakelite'].includes(String(k)) ? plain : () => plain) }) as unknown as Materials;
  const ink: object = new Proxy(() => ink, { get: (_, k) => (k === Symbol.toPrimitive ? () => 0 : ink), set: () => true, apply: () => ink });
  beforeAll(() => vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => ink }) }));
  afterAll(() => vi.unstubAllGlobals());
  const cardsOf = (v: CardTable): Mesh[] => (v.group.children.filter((m) => m instanceof Mesh && !(m instanceof InstancedMesh) && m.castShadow) as Mesh[]);
  const go = (v: CardTable, s: number): void => { for (let t = 0; t < s; t += 0.02) v.update(0.02); };
  const chipsAt = (v: CardTable): { x: number; z: number; worth: number }[] => {
    const m = v.group.children.find((o) => o instanceof InstancedMesh) as InstancedMesh, at = new Matrix4(), p = new Vector3(), out: { x: number; z: number; worth: number }[] = [];
    for (let i = 0; i < m.count; i++) { m.getMatrixAt(i, at); p.setFromMatrixPosition(at); out.push({ x: p.x, z: p.z, worth: 0 }); }
    return out;
  };
  it('puts the hidden help away, clear of every key, and leaves a plate that brings it back', () => {
    const p = new Placard(mats, 0.232, 0.157), down = (x: number, z: number): Ray => new Ray(new Vector3(x, 1, z), new Vector3(0, -1, 0)), wait = (): void => { for (let i = 0; i < 100; i++) p.update(0.02); };
    p.say({ head: 'Take a card', lines: [] }); wait(); expect(p.tabbed(down(0, 0))).toBe(false);
    p.fold('Z'); wait(); p.group.updateMatrixWorld(true);
    const seen: Mesh[] = []; p.group.traverseVisible((o) => { if (o instanceof Mesh) seen.push(o); });
    expect(seen).toHaveLength(1); expect(new Box3().setFromObject(seen[0]).max.z).toBeLessThan(0.03);
    expect(p.tabbed(down(0, 0))).toBe(true); expect(p.tabbed(down(0, 0.05))).toBe(false);
    p.say({ head: 'Sign in to play', lines: [], must: true }); expect(p.away).toBe(false); p.fold('Z'); expect(p.shut).toBe(true);
    p.say({ head: 'Take a card', lines: [] }); p.fold('Z'); expect(p.away).toBe(false);
  });
  it('lays the help card clear of every purse, every ring and the writing on the felt', () => {
    for (let mine = 0; mine < 4; mine++) {
      const v = new CardTable(mats); v.show({ hand: 1, look: 0, sides: ANGLES.map(() => ({ ...newSide(), chips: 186 })), house: [], hidden: false, turn: -1 }); v.mine = mine; v.say({ head: 'Play', lines: [] }, []); go(v, 0.1); v.group.updateMatrixWorld(true);
      const card = (v as unknown as { placard: Placard }).placard.group, away = (x: number, z: number): number => { const p = card.worldToLocal(v.group.localToWorld(new Vector3(x, 0, z))); return Math.hypot(Math.max(0, Math.abs(p.x) - 0.116), Math.max(0, Math.abs(p.z) - 0.0785)); };
      for (const p of chipsAt(v)) expect(away(p.x, p.z), `seat ${mine}`).toBeGreaterThan(0.022);
      for (const a of ANGLES) { const ring = onTable(a, JACK.ring); expect(away(ring.x, ring.z), `seat ${mine}`).toBeGreaterThan(0.062); }
      for (let a = 0.6; a < 2.6; a += 0.05) { const word = onTable(a, 0.47); expect(away(word.x, word.z), `seat ${mine}`).toBeGreaterThan(0.02); }
    }
  });
  it('leaves room between the hands of two who sit side by side', () => {
    const palms = ANGLES.flatMap((a, i) => [-REACH, REACH].map((s) => ({ i, ...onTable(a, 0.955, s) }))); for (const a of palms) for (const b of palms) if (a.i !== b.i) expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(0.11);
  });
  it('doubles a bet with a second one like the first, and never with one bigger chip', () => { expect(betChips(100, true).map((k) => KINDS[k].worth)).toEqual([50, 50]); expect(betChips(100).map((k) => KINDS[k].worth)).toEqual([100]); });
  it('shows a doubled bet in the ring as two chips', () => {
    const v = new CardTable(mats), side = { ...newSide(), cards: [c(5), c(6)], bet: 50, chips: 50, done: false }, ring = onTable(ANGLES[1], JACK.ring), inRing = (): number => chipsAt(v).filter((p) => Math.hypot(p.x - ring.x, p.z - ring.z) < 0.02).length;
    const show = (s: typeof side): void => v.show({ hand: 1, look: 0, sides: [null, s, null, null], house: [c(10, 1), c(7)], hidden: true, turn: 1 });
    show(side); go(v, 3); expect(inRing()).toBe(1); show({ ...side, cards: [c(5), c(6), c(9)], bet: 100, chips: 0 }); go(v, 3); expect(inRing()).toBe(2);
  });
  it('lays the most cards there can be on the felt, and nobody\u2019s over anybody else\u2019s', () => {
    const v = new CardTable(mats), hand = (from: number): number[] => Array.from({ length: 7 }, (_, i) => from + i);
    v.show({ hand: 1, look: 0, sides: [0, 7, 14, 21].map((n) => ({ ...newSide(), cards: hand(n) })), house: hand(28), hidden: false, turn: -1 });
    go(v, 14); v.group.updateMatrixWorld(true);
    const cards = cardsOf(v); expect(cards).toHaveLength(35);
    v.group.position.set(0, 0, 0); v.group.rotation.set(0, 0, 0); v.group.updateMatrixWorld(true);
    const boxes = cards.map((m) => new Box3().setFromObject(m, true));
    for (const b of boxes) for (const x of [b.min.x, b.max.x]) expect(Math.hypot(x, Math.min(0, b.min.z))).toBeLessThan(JACK.r + 0.03);
    for (let i = 0; i < 5; i++) for (let j = i + 1; j < 5; j++) for (const a of cards.slice(i * 7, i * 7 + 7)) for (const b of cards.slice(j * 7, j * 7 + 7)) expect(a.position.distanceTo(b.position)).toBeGreaterThan(0.09);
  });
  it('deals to four in under two seconds, and lands one more card in a third of one', () => {
    const v = new CardTable(mats), sides = (more: number[]) => [0, 2, 4, 6].map((n, i) => ({ ...newSide(), cards: i ? [n, n + 1] : [n, n + 1, ...more] })), t = { hand: 1, look: 0, sides: sides([]), house: [30, 30], hidden: true, turn: 0 };
    v.show(t); go(v, 1); expect(v.settling).toBe(true); go(v, 0.9); expect(v.settling).toBe(false); v.show({ ...t, sides: sides([40]) }); expect(v.settling).toBe(true); go(v, 0.35); expect(v.settling).toBe(false);
  });
  it('keeps the bet in the ring until the house has shown its hand, and then pays', () => {
    const v = new CardTable(mats), side = { ...newSide(), cards: [c(10), c(9)], bet: 10, chips: 90 }, ring = onTable(ANGLES[1], JACK.ring), inRing = (): number => chipsAt(v).filter((p) => Math.hypot(p.x - ring.x, p.z - ring.z) < 0.02).length;
    let settled = 0; v.onSettled = () => { settled++; };
    v.show({ hand: 1, look: 0, sides: [null, { ...side, done: false }, null, null], house: [c(10, 1), c(7)], hidden: true, turn: 1 }); expect(v.settling).toBe(true); go(v, 3); expect([v.settling, inRing(), settled]).toEqual([false, 1, 1]);
    v.show({ hand: 1, look: 0, sides: [null, { ...side, won: 10, chips: 110 }, null, null], house: [c(10, 1), c(7)], hidden: false, turn: -1 }); go(v, 0.5); expect([v.settling, inRing()]).toEqual([true, 1]);
    go(v, 5); expect([v.settling, inRing(), settled]).toEqual([false, 0, 2]); expect(chipsAt(v)).toHaveLength(changeFor(110, true).length);
  });
  it('lays the purse of every seat in stacks beside each other, on the felt', () => {
    const v = new CardTable(mats); v.show({ hand: 1, look: 0, sides: ANGLES.map(() => ({ ...newSide(), chips: 1235 })), house: [], hidden: false, turn: -1 }); go(v, 0.1);
    const all = chipsAt(v), feet = all.filter((a, i) => all.findIndex((b) => Math.hypot(a.x - b.x, a.z - b.z) < 0.01) === i);
    expect(all).toHaveLength(changeFor(1235, true).length * 4); expect(feet).toHaveLength(new Set(changeFor(1235, true)).size * 4);
    feet.forEach((a, i) => { expect(Math.hypot(a.x, Math.min(0, a.z))).toBeLessThan(JACK.r - 0.07 - 0.022); for (const b of feet.slice(i + 1)) expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(0.044); });
  });
  it('sweeps the old hand away before the new one', () => {
    const v = new CardTable(mats), show = (hand: number, a: number): void => v.show({ hand, sides: [{ ...newSide(), cards: [a, a + 1] }, null, null, null], house: [a + 2, a + 3], hidden: true, turn: 0, look: 0 });
    show(1, 0); go(v, 3); expect(cardsOf(v)).toHaveLength(4); show(2, 10); go(v, 4); expect(cardsOf(v)).toHaveLength(4); expect(total([10]).points).toBe(10);
  });
});
