import { describe, expect, it } from 'vitest';
import { CAST } from '../src/characters/cast';
import { HUES, KINDS, offersFor, PICTURED, wornFrom } from '../src/characters/catalogue';
import { PIECES, WARES } from '../src/characters/pieces';
import { CAME_AS, dressed, RAILS, type Look } from '../src/characters/wardrobe';
import { nearest } from '../src/play/nearest';
import { EVERYTHING, GUESTS, HIGH, layOut, PER_PAGE, placeAfter, TABS, WIDE, type Place, type Spot, type Stock } from '../src/play/outfitter-pages';

const printed = Object.keys(import.meta.glob('../public/catalogue/*')).map((path) => path.split('/').pop()!.replace('.webp', ''));
const names = CAST.map((make) => make().name);
const EVERY_PIECE = WARES.map((w) => w.id);
const stockOf = (i: number, look: Look = CAME_AS, more: Partial<Stock> = {}, owned: readonly string[] = []): Stock => ({
  guest: i, busy: false, guests: names.map((name, k) => ({ i: k, name, who: '' })),
  rails: RAILS.map((_, rail) => { const offers = offersFor(i, rail, owned); return { offers, worn: wornFrom(offers, look, rail) }; }), ...more,
});
const START: Place = { tab: EVERYTHING, kind: '', hue: '', spread: 0 };
const wide = (text: string): number => text.length * 16;
const goods = (spots: Spot[]): Spot[] => spots.filter((s) => s.deed.do === 'wear' || s.deed.do === 'guest');
const page = (stock: Stock, place: Partial<Place>) => layOut(stock, { ...START, ...place }, wide);

describe.each(names.map((name, i) => [name, i] as const))('the catalogue for the %s', (_name, i) => {
  it('has a type, a colour and a picture for all there is to wear', () => {
    RAILS.forEach((_, rail) => {
      for (const o of offersFor(i, rail, EVERY_PIECE)) {
        if (!o.kind) { expect(['Bare head', 'Bare hands', 'Bare feet', 'Nothing']).toContain(o.name); continue; }
        expect(KINDS[rail], o.name).toContain(o.kind);
        expect(HUES[o.hue as keyof typeof HUES], o.name).toBeTruthy();
        expect(printed, o.name).toContain(o.picture);
      }
    });
  });

  it('marks what they came in, and names it for what it is', () => {
    RAILS.forEach((_, rail) => expect(offersFor(i, rail).filter((o) => o.came).map((o) => o.n)).toEqual([0]));
    expect(offersFor(i, 2)[0].name).not.toBe('Bare hands');
    expect(!!dressed(i).wear.gloves).toBe(true);
  });

  it('leaves nothing out from cover to cover, and prints nothing twice', () => {
    for (const owned of [[], EVERY_PIECE]) {
      const stock = stockOf(i, CAME_AS, {}, owned), seen: string[] = [], { of } = page(stock, {});
      for (let spread = 0; spread < of; spread++) seen.push(...goods(page(stock, { spread }).spots).map((s) => s.id));
      expect(new Set(seen).size).toBe(seen.length);
      expect(seen.length).toBe(stock.rails.reduce((n, r) => n + r.offers.length, 0));
    }
  });

  it('keeps every spot on its page and clear of the others', () => {
    TABS.forEach((_, tab) => {
      const { spots } = page(stockOf(i, CAME_AS, {}, EVERY_PIECE), { tab });
      for (const s of spots.filter((o) => o.page < 2)) { expect(s.left).toBeGreaterThanOrEqual(s.page * WIDE); expect(s.right, s.text).toBeLessThanOrEqual((s.page + 1) * WIDE); expect(s.bottom).toBeLessThanOrEqual(HIGH); }
      const cards = goods(spots);
      for (const a of cards) for (const b of cards) if (a !== b) expect(Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1).toBe(false);
    });
  });
});

it('has a picture of every guest, and no picture nobody asks for', () => {
  const wanted = [...PICTURED.map((p) => p.picture), ...names.map((n) => `guest-${n.toLowerCase()}`), ...PIECES.map((p) => `outfit-${p.id}`)].sort();
  expect(printed.sort()).toEqual(wanted);
});

it('prints what the shop sells only for whoever has bought it', () => {
  const names = (owned: readonly string[]): string[] => RAILS.flatMap((_, rail) => offersFor(0, rail, owned).map((o) => o.name));
  for (const { id, name } of PIECES) { expect(names([])).not.toContain(name); expect(names([id]).filter((n) => !names([]).includes(n)), name).toContain(name === 'Opening Night' ? 'Opening Night in trousers' : name); }
  expect(names(['ringmaster'])).toContain('Crimson top hat'); expect(names(['ringmaster'])).not.toContain('Gold fedora');
});

it('sifts by type and by colour together, and offers no filter that finds nothing', () => {
  const stock = stockOf(0), found = (place: Partial<Place>): string[] => goods(page(stock, place).spots).map((s) => s.text);
  expect(found({ tab: 1, kind: 'Fedoras' })).toEqual(['Brown fedora', 'Black fedora', 'Cream fedora']);
  expect(found({ tab: 1, kind: 'Fedoras', hue: 'black' })).toEqual(['Black fedora']);
  expect(found({ hue: 'green' })).toEqual(['Smoking jacket']);
  const { spots } = page(stock, { tab: 1, kind: 'Fedoras' });
  for (const s of spots) if (s.deed.do === 'hue') expect(s.off, s.text).toBe(!found({ tab: 1, kind: 'Fedoras', hue: s.deed.hue }).length);
  expect(spots.some((s) => s.text === 'Ribbons')).toBe(false);
  expect(page(stockOf(names.indexOf('Rabbit')), { tab: 1 }).spots.some((s) => s.text === 'Ribbons')).toBe(true);
});

it('rings what is worn, also when a kept look names the very thing they came in', () => {
  const ringed = (look: Look): string[] => goods(page(stockOf(0, look), { tab: 1 }).spots).filter((s) => s.on).map((s) => s.text);
  expect(ringed(CAME_AS)).toEqual(['Brown fedora']);
  expect(ringed([2, 0, 0, 0, 0])).toEqual(['Brown fedora']);
  expect(ringed([1, 0, 0, 0, 0])).toEqual(['Bare head']);
});

it('does not hand out a guest who is somebody else, nor anything while the room is asked', () => {
  const guests = names.map((name, i) => ({ i, name, who: i === 3 ? 'Dana is here' : '' }));
  expect(goods(page(stockOf(0, CAME_AS, { guests }), { tab: GUESTS }).spots).filter((s) => s.off).map((s) => s.text)).toEqual([names[3]]);
  const busy = page(stockOf(0, CAME_AS, { busy: true }), {}).spots;
  expect(goods(busy).every((s) => s.off)).toBe(true);
  expect(busy.find((s) => s.deed.do === 'done')!.off).toBe(true);
});

it('turns pages only where there are more, and opens a category at its first page with no filter left on', () => {
  const stock = stockOf(0), { of, spots } = page(stock, {}), turn = (by: number, from: Spot[]): Spot => from.find((s) => s.deed.do === 'turn' && s.deed.by === by)!;
  expect(of).toBeGreaterThan(1);
  expect(turn(-1, spots).off).toBe(true); expect(turn(1, spots).off).toBe(false);
  expect(turn(1, page(stock, { spread: of - 1 }).spots).off).toBe(true);
  expect(page(stock, { spread: 99 }).spread).toBe(of - 1);
  expect(goods(spots).length).toBe(PER_PAGE * 2);
  expect(page(stock, { tab: 1 }).spots.some((s) => s.deed.do === 'turn')).toBe(false);
  expect(placeAfter({ tab: 1, kind: 'Caps', hue: 'blue', spread: 1 }, { do: 'tab', tab: 2 })).toEqual({ tab: 2, kind: '', hue: '', spread: 0 });
  expect(placeAfter({ tab: 0, kind: '', hue: 'blue', spread: 2 }, { do: 'hue', hue: 'blue' })).toEqual({ tab: 0, kind: '', hue: '', spread: 0 });
  expect(placeAfter({ tab: 0, kind: '', hue: '', spread: 1 }, { do: 'turn', by: 1 }).spread).toBe(2);
});

it('walks the page with the keys: along the row, down the column, and nowhere at the edge', () => {
  const cards = goods(page(stockOf(0), {}).spots), go = (from: Spot, way: Parameters<typeof nearest>[3]): Spot | undefined => nearest(from, cards.filter((c) => c !== from), (c) => c, way);
  expect(go(cards[0], 'right')).toBe(cards[1]); expect(go(cards[1], 'left')).toBe(cards[0]);
  expect(go(cards[1], 'back')).toBe(cards[4]); expect(go(cards[4], 'forward')).toBe(cards[1]);
  expect(go(cards[2], 'right')).toBe(cards[PER_PAGE]);
  expect(go(cards[0], 'left')).toBeUndefined(); expect(go(cards[0], 'forward')).toBeUndefined();
});
