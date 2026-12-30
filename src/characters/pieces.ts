import { OUTFITS, PRICES, SINGLES } from '../../server/pieces.js';
import type { Fabric, Wear } from './tailoring/wear';

export type PieceId = keyof typeof OUTFITS;
export type SingleId = keyof typeof SINGLES;
export type WareId = PieceId | SingleId;
export interface Piece { id: PieceId; name: string; price: number; hat: string; gloves: string; shoes: string; wear: Wear }

const GOLD: Fabric = { weave: 'gold', color: 0xd0a040 }, SATIN: Fabric = { weave: 'satin', color: 0x101014 }, WHITE: Fabric = { weave: 'poplin', color: 0xece8de }, BRAID: Fabric = { weave: 'satin', color: 0xc9a045 }, CREAM: Fabric = { weave: 'satin', color: 0xe6d8b8 };
const BLACK = 0x121216, LINKS = 0xc9a24a, PATENT = { kind: 'laced', color: 0x0d0d10, sock: 0x131316, shine: true } as const;

const MADE: Record<PieceId, Omit<Piece, 'id' | 'price'>> = {
  ringmaster: {
    name: 'Ringmaster', hat: 'Crimson top hat', gloves: 'White', shoes: 'Black boots',
    wear: {
      shoes: { kind: 'boot', color: 0x0e0e12, sock: 0x101014, shine: true }, gloves: { color: 0xcfcabf }, trousers: { cloth: { weave: 'worsted', color: 0x17161c }, braid: BRAID },
      shirt: { cloth: WHITE, collar: 'wing', sleeves: 0, links: LINKS }, neck: { kind: 'bow', cloth: { weave: 'satin', color: BLACK } },
      waistcoat: { cloth: { weave: 'satin', color: 0xc79a3a, stripe: { color: 0x8a6524, gap: 0.012, width: 0.003 } }, back: SATIN, buttons: { count: 4, color: 0xe2c27a }, closes: 0.45 },
      jacket: { cloth: { weave: 'velvet', color: 0x5e0a14 }, facing: SATIN, lapels: 'peak', buttons: { count: 3, color: 0xd0a040 }, closes: 0.1, sleeves: 0.98, tails: true, cuffs: BRAID, frogs: { weave: 'satin', color: 0xd8b050 } },
    },
  },
  phantom: {
    name: 'Phantom', hat: 'Top hat', gloves: 'White', shoes: 'Black patent',
    wear: {
      shoes: PATENT, gloves: { color: 0xcfcabf }, trousers: { cloth: { weave: 'worsted', color: BLACK }, braid: SATIN },
      shirt: { cloth: WHITE, collar: 'wing', sleeves: 0, links: LINKS }, neck: { kind: 'bow', cloth: WHITE },
      waistcoat: { cloth: WHITE, back: SATIN, buttons: { count: 3, color: 0xf0ece0 }, closes: 0.35 },
      jacket: { cloth: { weave: 'worsted', color: 0x141418 }, facing: SATIN, lapels: 'peak', buttons: { count: 3, color: BLACK }, closes: 0.08, sleeves: 0.98, tails: true },
      cape: { cloth: { weave: 'velvet', color: 0x121116 }, lining: { weave: 'satin', color: 0xa01222 }, metal: GOLD },
    },
  },
  'opening-night': {
    name: 'Opening Night', hat: '', gloves: 'Black leather', shoes: 'Gold heels',
    wear: {
      shoes: { kind: 'strap', color: 0xb88f3a, sock: 0xb5a88f, heel: 0.026, shine: true }, gloves: { color: 0x17151a, shine: true }, skirt: { cloth: { weave: 'satin', color: 0x0f4a42 }, pleats: 0, long: true },
      jersey: { cloth: { weave: 'velvet', color: 0x08332d }, rib: { weave: 'satin', color: 0xc79a3a }, neck: 'v', sleeves: true }, shirt: { cloth: CREAM, collar: 'turned', sleeves: 0 }, beads: 0xefe6d6,
    },
  },
  'golden-reel': {
    name: 'Golden Reel', hat: 'Gold fedora', gloves: 'Black leather', shoes: 'Black patent',
    wear: {
      shoes: PATENT, gloves: { color: 0x17151a, shine: true }, trousers: { cloth: { weave: 'worsted', color: BLACK }, braid: SATIN }, neck: { kind: 'bow', cloth: SATIN },
      shirt: { cloth: { weave: 'poplin', color: 0x1a191e }, collar: 'turned', sleeves: 0, links: LINKS }, jacket: { cloth: { weave: 'satin', color: 0xc08c2c }, facing: SATIN, lapels: 'shawl', buttons: { count: 1, color: BLACK }, closes: 0.08, sleeves: 1, handkerchief: CREAM },
    },
  },
};

export const PIECES: readonly Piece[] = (Object.keys(MADE) as PieceId[]).map((id) => ({ id, price: PRICES[id], ...MADE[id] }));
export const isPiece = (v: unknown): v is PieceId => typeof v === 'string' && Object.hasOwn(OUTFITS, v);

export interface Ware { id: WareId; name: string; price: number; rail: number; label: string; of: PieceId | null }
const HAT = 0, CLOTHES = 1, GLOVES = 2, SHOES = 3, EXTRA = 4;
export const WHOLE = -1;
const ONE: Record<SingleId, readonly [name: string, rail: number, label: string, of?: PieceId]> = {
  'crimson-top-hat': ['Crimson top hat', HAT, 'Crimson top hat', 'ringmaster'], 'gold-fedora': ['Gold fedora', HAT, 'Gold fedora', 'golden-reel'], 'ivory-top-hat': ['Ivory top hat', HAT, 'Ivory top hat'], 'emerald-fedora': ['Emerald fedora', HAT, 'Emerald fedora'],
  'ringmaster-tailcoat': ['Ringmaster tailcoat', CLOTHES, 'Ringmaster', 'ringmaster'], 'opening-night-gown': ['Opening Night gown', CLOTHES, 'Opening Night', 'opening-night'], 'golden-reel-jacket': ['Golden Reel jacket', CLOTHES, 'Golden Reel', 'golden-reel'],
  'gold-gloves': ['Gold gloves', GLOVES, 'Gold'], 'emerald-gloves': ['Emerald gloves', GLOVES, 'Emerald'],
  'gold-heels': ['Gold heels', SHOES, 'Gold heels', 'opening-night'], 'crimson-patent': ['Crimson patent shoes', SHOES, 'Crimson patent'], 'ivory-patent': ['Ivory patent shoes', SHOES, 'Ivory patent'],
  'gold-chain': ['Gold chain', EXTRA, 'Gold chain'], 'black-pearls': ['Black pearls', EXTRA, 'Black pearls'], 'emerald-scarf': ['Emerald silk scarf', EXTRA, 'Emerald silk scarf'], 'black-rose': ['Black rose', EXTRA, 'Black rose'],
};
export const WARES: readonly Ware[] = [
  ...PIECES.map(({ id, name, price }): Ware => ({ id, name, price, rail: WHOLE, label: name, of: id })),
  ...(Object.keys(ONE) as SingleId[]).map((id): Ware => { const [name, rail, label, of = null] = ONE[id]; return { id, name, price: PRICES[id], rail, label, of }; }),
];
