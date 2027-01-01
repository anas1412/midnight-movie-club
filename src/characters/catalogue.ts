import { WHOLE, type Ware } from './pieces';
import { cameWith, nameOf, offered, RAILS, type Look, type Owned } from './wardrobe';

export const HUES = { black: 'Black', grey: 'Grey', pale: 'White and cream', brown: 'Brown', red: 'Red and plum', green: 'Green', blue: 'Blue', metal: 'Gold and silver' } as const;
export type Hue = keyof typeof HUES;
type Card = readonly [kind: string, hue: Hue | ''];

const CARDS: readonly Record<string, Card>[] = [
  {
    'Bare head': ['', ''], 'Blue ribbon': ['Ribbons', 'blue'],
    'Brown fedora': ['Fedoras', 'brown'], 'Black fedora': ['Fedoras', 'black'], 'Cream fedora': ['Fedoras', 'pale'], 'Gold fedora': ['Fedoras', 'metal'],
    'Bowler': ['Formal', 'black'], 'Top hat': ['Formal', 'black'], 'Crimson top hat': ['Formal', 'red'], 'Flat cap': ['Caps', 'brown'], 'Flying helmet': ['Caps', 'brown'], 'Bellhop cap': ['Caps', 'red'], 'Straw boater': ['Formal', 'pale'], 'Officer cap': ['Caps', 'blue'], 'Ivory top hat': ['Formal', 'pale'], 'Emerald fedora': ['Fedoras', 'green'],
    'Fez': ['Berets and fez', 'red'], 'Black beret': ['Berets and fez', 'black'], 'Red beret': ['Berets and fez', 'red'],
  },
  {
    'Trench coat': ['Coats', 'brown'], 'Aviator': ['Coats', 'brown'], 'Officer coat and cape': ['Coats', 'blue'],
    'Tweed suit': ['Suits', 'brown'], 'Waistcoat and tie': ['Suits', 'red'], 'Mourning coat': ['Suits', 'black'], 'Bellhop': ['Suits', 'red'], 'Boating blazer': ['Suits', 'blue'],
    'White dinner jacket': ['Evening', 'pale'], 'Smoking jacket': ['Evening', 'green'], 'Velvet and gold': ['Evening', 'blue'],
    'Ringmaster': ['Evening', 'red'], 'Phantom': ['Evening', 'black'], 'Opening Night': ['Evening', 'green'], 'Opening Night in trousers': ['Evening', 'green'], 'Golden Reel': ['Evening', 'metal'],
    'Pullover and skirt': ['Knitwear', 'blue'], 'Pullover and trousers': ['Knitwear', 'blue'], 'Roll-neck and long skirt': ['Knitwear', 'pale'], 'Roll-neck and trousers': ['Knitwear', 'pale'],
  },
  {
    'Bare hands': ['', ''], 'White': ['Cloth', 'pale'], 'Tan': ['Cloth', 'brown'], 'Navy': ['Cloth', 'blue'], 'Grey': ['Cloth', 'grey'], 'Sand': ['Cloth', 'pale'], 'Crimson': ['Cloth', 'red'], 'Emerald': ['Cloth', 'green'],
    'Black leather': ['Leather', 'black'], 'Brown leather': ['Leather', 'brown'], 'Umber leather': ['Leather', 'brown'], 'Dark brown leather': ['Leather', 'brown'], 'Plum leather': ['Leather', 'red'], 'Gold': ['Leather', 'metal'],
  },
  {
    'Bare feet': ['', ''], 'Brown lace-ups': ['Lace-ups', 'brown'], 'Black lace-ups': ['Lace-ups', 'black'], 'Tan lace-ups': ['Lace-ups', 'brown'], 'White lace-ups': ['Lace-ups', 'pale'],
    'Work boots': ['Boots', 'brown'], 'Black boots': ['Boots', 'black'], 'Flying boots': ['Boots', 'brown'],
    'Black patent': ['Evening', 'black'], 'Page patent': ['Evening', 'black'], 'Midnight patent': ['Evening', 'blue'], 'Velvet slippers': ['Evening', 'red'], 'Crimson patent': ['Evening', 'red'], 'Ivory patent': ['Evening', 'pale'],
    'Brown strap shoes': ['Straps and heels', 'brown'], 'Plum heels': ['Straps and heels', 'red'], 'Gold heels': ['Straps and heels', 'metal'],
  },
  {
    'Nothing': ['', ''], 'Spectacles': ['Glasses', 'metal'], 'Horn-rimmed glasses': ['Glasses', 'brown'], 'Smoked glasses': ['Glasses', 'black'], 'Pince-nez': ['Glasses', 'metal'], 'Monocle': ['Glasses', 'metal'],
    'White silk scarf': ['Scarves', 'pale'], 'Crimson scarf': ['Scarves', 'red'], 'Emerald silk scarf': ['Scarves', 'green'],
    'Red carnation': ['Flowers and jewels', 'red'], 'String of pearls': ['Flowers and jewels', 'pale'], 'Silver chain': ['Flowers and jewels', 'metal'], 'Gold chain': ['Flowers and jewels', 'metal'], 'Black pearls': ['Flowers and jewels', 'black'], 'Black rose': ['Flowers and jewels', 'black'],
  },
];

export interface Offer { n: number; name: string; came: boolean; kind: string; hue: Hue | ''; picture: string }
export const KINDS: readonly (readonly string[])[] = CARDS.map((rail) => [...new Set(Object.values(rail).map(([kind]) => kind).filter(Boolean))]);

export const pictureOf = (rail: number, name: string): string => `${RAILS[rail]}-${name}`.toLowerCase().replaceAll(' ', '-');
export const PICTURED: readonly { rail: number; name: string; picture: string }[] = CARDS.flatMap((cards, rail) => Object.entries(cards).flatMap(([name, [kind]]) => (kind ? [{ rail, name, picture: pictureOf(rail, name) }] : [])));

export function offersFor(i: number, rail: number, owned: Owned = []): Offer[] {
  return offered(i, rail, owned).map((n) => {
    const name = n ? nameOf(i, rail, n) : cameWith(i, rail), [kind, hue] = CARDS[rail][name];
    return { n, name, came: !n, kind, hue, picture: kind && pictureOf(rail, name) };
  });
}
export const wornFrom = (offers: readonly Offer[], look: Look, rail: number): number => (offers.some((o) => o.n === look[rail]) ? look[rail] : 0);

export const wareCard = ({ id, rail, label }: Ware): { kind: string; hue: Hue; picture: string } => { const [kind, hue] = CARDS[rail === WHOLE ? 1 : rail][label]; return { kind: rail === WHOLE ? 'Whole outfit' : kind, hue: hue as Hue, picture: rail === WHOLE ? `outfit-${id}` : pictureOf(rail, label) }; };
