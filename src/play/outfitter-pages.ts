import { HUES, KINDS, type Hue, type Offer } from '../characters/catalogue';
import type { WareId } from '../characters/pieces';
import type { Edges } from './nearest';

export const WIDE = 900, HIGH = 1312, TABBED = 210;
export const TABS = ['Everything', 'Hats', 'Clothes', 'Gloves', 'Shoes', 'Accessories', 'Guests'] as const;
export const EVERYTHING = 0, GUESTS = TABS.length - 1;
export const COLUMNS = 3, ROWS = 3, SIDE = 66, TOP = 214, CELL = (WIDE - SIDE * 2) / COLUMNS, STEP = 330;
export const PER_PAGE = COLUMNS * ROWS, PRINT = 222;

export type Deed = { do: 'tab'; tab: number } | { do: 'kind'; kind: string } | { do: 'hue'; hue: Hue } | { do: 'wear'; rail: number; n: number } | { do: 'guest'; i: number } | { do: 'turn'; by: -1 | 1 } | { do: 'done' } | { do: 'back' } | { do: 'ware'; id: WareId } | { do: 'try' } | { do: 'pay' };
export interface Spot extends Edges { id: string; page: 0 | 1 | 2; deed: Deed; text: string; under: string; picture: string; on: boolean; off: boolean; price?: number; paid?: boolean }
export interface Stock {
  guests: readonly { i: number; name: string; who: string }[];
  guest: number;
  rails: readonly { offers: readonly Offer[]; worn: number }[];
  busy: boolean;
}
export interface Place { tab: number; kind: string; hue: Hue | ''; spread: number }

const kept = (s: Stock, { tab }: Place, kind: string, hue: Hue | ''): { rail: number; offer: Offer }[] =>
  s.rails.flatMap(({ offers }, rail) => (tab === EVERYTHING || tab === rail + 1 ? offers.filter((o) => (!kind || o.kind === kind) && (!hue || o.hue === hue)).map((offer) => ({ rail, offer })) : []));

export function layOut(s: Stock, at: Place, width: (text: string) => number): { spots: Spot[]; spread: number; of: number } {
  const spots: Spot[] = [];
  const put = (page: 0 | 1 | 2, x: number, y: number, w: number, h: number, deed: Deed, more: Partial<Spot> = {}): void => {
    const left = page * WIDE + x;
    spots.push({ id: JSON.stringify(deed), page, deed, left, right: left + w, top: y, bottom: y + h, text: '', under: '', picture: '', on: false, off: false, ...more });
  };
  const goods: { deed: Deed; more: Partial<Spot> }[] = at.tab === GUESTS
    ? s.guests.map(({ i, name, who }) => ({ deed: { do: 'guest', i }, more: { text: name, under: who, picture: `guest-${name.toLowerCase()}`, on: i === s.guest, off: s.busy || who !== '' } }))
    : kept(s, at, at.kind, at.hue).map(({ rail, offer: o }) => ({ deed: { do: 'wear', rail, n: o.n }, more: { text: o.name, under: o.came ? 'As you came' : '', picture: o.picture, on: s.rails[rail].worn === o.n, off: s.busy } }));
  const of = Math.max(1, Math.ceil(goods.length / (PER_PAGE * 2))), spread = Math.max(0, Math.min(at.spread, of - 1));
  goods.slice(spread * PER_PAGE * 2, (spread + 1) * PER_PAGE * 2).forEach(({ deed, more }, k) => {
    const page = k < PER_PAGE ? 0 : 1, slot = k % PER_PAGE;
    put(page, SIDE + (slot % COLUMNS) * CELL, TOP + Math.floor(slot / COLUMNS) * STEP, CELL, STEP - 12, deed, more);
  });
  TABS.forEach((text, tab) => put(2, 0, 70 + tab * 168, TABBED, 156, { do: 'tab', tab }, { text, on: tab === at.tab }));
  if (at.tab !== GUESTS) {
    if (at.tab !== EVERYTHING) {
      const kinds = ['', ...KINDS[at.tab - 1].filter((kind) => kept(s, at, kind, '').length)], words = kinds.map((kind) => kind || 'All'), wide = words.map(width);
      const gap = Math.min(40, (WIDE - SIDE * 2 - wide.reduce((a, b) => a + b, 0)) / Math.max(1, kinds.length - 1));
      let x = SIDE;
      kinds.forEach((kind, k) => {
        put(0, x - 8, 138, wide[k] + 16, 50, { do: 'kind', kind }, { text: words[k], on: kind === at.kind, off: kind !== at.kind && !kept(s, at, kind, at.hue).length });
        x += wide[k] + gap;
      });
    }
    (Object.keys(HUES) as Hue[]).forEach((hue, k) => put(1, SIDE + 4 + k * 96, 96, 84, 84, { do: 'hue', hue }, { text: HUES[hue], on: hue === at.hue, off: hue !== at.hue && !kept(s, at, at.kind, hue).length }));
  }
  put(0, SIDE - 8, HIGH - 92, 330, 56, { do: 'back' }, { text: 'As you were' });
  put(1, WIDE - SIDE - 322, HIGH - 92, 330, 56, { do: 'done' }, { text: 'Wear these', off: s.busy });
  if (of > 1) {
    put(0, WIDE - 260, HIGH - 92, 200, 56, { do: 'turn', by: -1 }, { text: 'Back a page', off: spread === 0 });
    put(1, 60, HIGH - 92, 200, 56, { do: 'turn', by: 1 }, { text: 'Turn the page', off: spread === of - 1 });
  }
  return { spots, spread, of };
}

export const placeAfter = (at: Place, deed: Deed): Place => {
  if (deed.do === 'tab') return { tab: deed.tab, kind: '', hue: '', spread: 0 };
  if (deed.do === 'kind') return { ...at, kind: deed.kind, spread: 0 };
  if (deed.do === 'hue') return { ...at, hue: at.hue === deed.hue ? '' : deed.hue, spread: 0 };
  return deed.do === 'turn' ? { ...at, spread: at.spread + deed.by } : at;
};
