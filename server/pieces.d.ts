type Outfit = 'ringmaster' | 'phantom' | 'opening-night' | 'golden-reel';
type Single = 'crimson-top-hat' | 'gold-fedora' | 'ivory-top-hat' | 'emerald-fedora' | 'ringmaster-tailcoat' | 'opening-night-gown' | 'golden-reel-jacket' | 'gold-gloves' | 'emerald-gloves' | 'gold-heels' | 'crimson-patent' | 'ivory-patent' | 'gold-chain' | 'black-pearls' | 'emerald-scarf' | 'black-rose';
export const OUTFITS: Readonly<Record<Outfit, number>>;
export const SINGLES: Readonly<Record<Single, number>>;
export const PRICES: Readonly<Record<Outfit | Single, number>>;
