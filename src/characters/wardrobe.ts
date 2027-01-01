import { CAST } from './cast';
import { capeBone, capeBones, capeHem } from './cape';
import { skirtBones } from './cast/build';
import { CAME_IN, HATS } from './cast/millinery';
import { onFace, type FaceWear } from './cast/extras';
import { PIECES, WARES, WHOLE, type Piece, type Ware } from './pieces';
import { SPARE } from './spare';
import type { CharacterSpec } from './spec';
import { SILVER, type Wear } from './tailoring/wear';

export type Look = readonly [hat: number, clothes: number, gloves: number, shoes: number, extra: number];
export const CAME_AS: Look = [0, 0, 0, 0, 0];
export const RAILS = ['Hat', 'Clothes', 'Gloves', 'Shoes', 'Accessory'] as const;

const SUITS = ['Trench coat', 'Smoking jacket', 'Pullover and skirt', 'White dinner jacket', 'Roll-neck and long skirt', 'Waistcoat and tie', 'Mourning coat', 'Tweed suit', 'Velvet and gold', 'Officer coat and cape', 'Bellhop', ...PIECES.map((p) => p.name), ...SPARE.map((s) => s.name)];
const SHOES = ['Brown lace-ups', 'Velvet slippers', 'Brown strap shoes', 'Black patent', 'Plum heels', 'Work boots', 'Black lace-ups', 'Tan lace-ups', 'Midnight patent', 'Black boots', 'Page patent', 'Gold heels', 'Crimson patent', 'Ivory patent', ...SPARE.map((s) => s.shoes)];
const patent = (color: number): NonNullable<Wear['shoes']> => ({ kind: 'laced', color, sock: 0x131316, shine: true });
const NEW_SHOES: Record<string, Wear['shoes']> = { 'Crimson patent': patent(0x5a0c16), 'Ivory patent': patent(0xcfc4aa), ...Object.fromEntries(SPARE.map((s) => [s.shoes, s.wear.shoes])) };
const GLOVES: readonly { name: string; wear: NonNullable<Wear['gloves']> }[] = [
  { name: 'White', wear: { color: 0xcfcabf } }, { name: 'Black leather', wear: { color: 0x17151a, shine: true } }, { name: 'Brown leather', wear: { color: 0x462c1a, shine: true } }, { name: 'Tan', wear: { color: 0x927448 } },
  { name: 'Navy', wear: { color: 0x263d5c } }, { name: 'Grey', wear: { color: 0x6d6e76 } }, { name: 'Plum leather', wear: { color: 0x3a1626, shine: true } }, { name: 'Crimson', wear: { color: 0x7a1420 } },
  { name: 'Gold', wear: { color: 0xa87a28, shine: true } }, { name: 'Emerald', wear: { color: 0x0f4a3a } },
];
const SILK = (color: number): NonNullable<Wear['scarf']> => ({ weave: 'satin', color });
export const EXTRAS: readonly { name: string; face?: FaceWear; wear?: Pick<Wear, 'beads' | 'pinned' | 'scarf' | 'chain'>; hers?: boolean }[] = [
  { name: 'Spectacles', face: 'spectacles' }, { name: 'Horn-rimmed glasses', face: 'horn' }, { name: 'Smoked glasses', face: 'dark' }, { name: 'Pince-nez', face: 'pinceNez' }, { name: 'Monocle', face: 'monocle' },
  { name: 'Red carnation', wear: { pinned: SILK(0xa81626) } }, { name: 'White silk scarf', wear: { scarf: SILK(0xe6e0d2) } }, { name: 'Crimson scarf', wear: { scarf: SILK(0x7d1522) } },
  { name: 'String of pearls', wear: { beads: 0xefe6d6 }, hers: true }, { name: 'Silver chain', wear: { chain: { weave: 'gold', color: SILVER } } },
  { name: 'Gold chain', wear: { chain: { weave: 'gold', color: 0xd0a040 } } }, { name: 'Black pearls', wear: { beads: 0x25232b }, hers: true }, { name: 'Emerald silk scarf', wear: { scarf: SILK(0x0f4a3a) } }, { name: 'Black rose', wear: { pinned: SILK(0x1c0d14) } },
];
const LISTS: readonly (readonly string[])[] = [['Bare head', ...HATS.map((h) => h.name)], SUITS, ['Bare hands', ...GLOVES.map((g) => g.name)], ['Bare feet', ...SHOES], ['Nothing', ...EXTRAS.map((e) => e.name)]];
const HAVE: Record<string, string> = { Rabbit: 'Spectacles', Owl: 'Monocle', Cat: 'String of pearls', Raccoon: 'Red carnation', Penguin: 'Silver chain' };
const notHisEither = (i: number, n: number): boolean => !!EXTRAS[n - 2]?.hers && !woman(i);

const made: CharacterSpec[] = [];
const guest = (i: number): CharacterSpec => (made[i] ??= CAST[i]());
const woman = (i: number): boolean => guest(i).wear.bust !== undefined;
const suitOf = (n: number): Wear => (n < CAST.length ? guest(n).wear : [...PIECES, ...SPARE][n - CAST.length].wear);
const last = (n: number): { shoes: Wear['shoes']; hers: boolean } => (n < CAST.length ? { shoes: guest(n).wear.shoes, hers: woman(n) } : NEW_SHOES[SHOES[n]] ? { shoes: NEW_SHOES[SHOES[n]], hers: false } : { shoes: PIECES.find((p) => p.shoes === SHOES[n])!.wear.shoes, hers: true });

const SOLD: readonly Record<string, readonly string[]>[] = RAILS.map((_, rail) => {
  const by: Record<string, string[]> = {};
  if (rail === 1) for (const { id, name } of PIECES) by[name] = [id];
  for (const w of WARES) if (w.rail === rail) by[w.label] = [w.id, ...(w.of ? [w.of] : [])];
  return by;
});
export type Owned = readonly string[];
const mayWear = (rail: number, n: number, owned: Owned): boolean => { const of = n && SOLD[rail][LISTS[rail][n - 1]]; return !of || of.some((id) => owned.includes(id)); };
export const allowed = (look: Look, owned: Owned): Look => (look.every((n, rail) => mayWear(rail, n, owned)) ? look : look.map((n, rail) => (mayWear(rail, n, owned) ? n : 0)) as unknown as Look);

const FOR_MEN: Record<string, string> = { 'Pullover and skirt': 'Pullover and trousers', 'Roll-neck and long skirt': 'Roll-neck and trousers', 'Opening Night': 'Opening Night in trousers' };
function mens({ skirt, beads: _, ...rest }: Wear): Wear {
  return skirt ? { ...rest, trousers: { cloth: skirt.cloth, full: 0.012, turnUps: true } } : rest;
}
const notHis = (i: number, n: number): boolean => n > 1 && last(n - 2).hers && !woman(i);

export const isLook = (v: unknown): v is Look => Array.isArray(v) && v.length === RAILS.length && v.every((n, k) => Number.isInteger(n) && n >= 0 && n <= LISTS[k].length);
export const lookOf = (v: unknown, extra?: unknown): Look => { const l = Array.isArray(v) && v.length === 4 ? [...v, extra ?? 0] : v === undefined ? [0, 0, 0, 0, extra ?? 0] : v; return isLook(l) ? l : CAME_AS; };
export const tellLook = ([hat, clothes, gloves, shoes, extra]: Look): { w?: number[]; a?: number } => ({ ...((hat || clothes || gloves || shoes) && { w: [hat, clothes, gloves, shoes] }), ...(extra && { a: extra }) });
const KEYS = ['hat', 'clothes', 'gloves', 'shoes', 'accessory'] as const;
export type Labels = Partial<Record<(typeof KEYS)[number], string>>;
export const labelsOf = (look: Look): Labels => Object.fromEntries(look.flatMap((n, rail) => (n ? [[KEYS[rail], LISTS[rail][n - 1]]] : [])));
export const fromLabels = (v: unknown): Look => KEYS.map((key, rail) => LISTS[rail].indexOf((v as Labels | null)?.[key] ?? '') + 1) as unknown as Look;
export const sameLook = (a: Look, b: Look): boolean => a.every((n, k) => n === b[k]);

export function nameOf(i: number, rail: number, n: number): string {
  if (rail === 4 && (!n || notHisEither(i, n))) return HAVE[guest(i).name] ?? 'Nothing';
  if (!n || (rail === 3 && notHis(i, n))) return 'As you came';
  const name = LISTS[rail][n - 1];
  return (rail === 1 && !woman(i) && FOR_MEN[name]) || name;
}
function passed(i: number, rail: number, n: number): boolean {
  if (!n) return false;
  const own = guest(i), name = LISTS[rail][n - 1];
  if (rail === 0) return n === 1 ? !own.furMask && own.name !== 'Rabbit' : CAME_IN[own.name] === name;
  if (rail === 1) return n - 1 === i;
  if (rail === 2) return n > 1 && GLOVES[n - 2].wear.color === own.wear.gloves?.color;
  if (rail === 4) return n === 1 ? !HAVE[own.name] : HAVE[own.name] === name || notHisEither(i, n);
  return n - 2 === i || notHis(i, n);
}
export const offered = (i: number, rail: number, owned: Owned = []): number[] => [0, ...LISTS[rail].map((_, k) => k + 1).filter((n) => !passed(i, rail, n) && mayWear(rail, n, owned))];
export function outfitOf(i: number, piece: Piece): Look {
  const at = (rail: number, name: string): number => { const n = LISTS[rail].indexOf(name) + 1; return n && !passed(i, rail, n) ? n : 0; };
  return [at(0, piece.hat), at(1, piece.name), at(2, piece.gloves), at(3, piece.shoes), 0];
}

export function lookIn(i: number, ware: Ware, over: Look): Look | null {
  if (ware.rail === WHOLE) return outfitOf(i, PIECES.find((p) => p.id === ware.id)!);
  const n = LISTS[ware.rail].indexOf(ware.label) + 1;
  return passed(i, ware.rail, n) ? null : over.map((was, rail) => (rail === ware.rail ? n : was)) as unknown as Look;
}

const OWN: Record<string, readonly (string | undefined)[]> = { Rabbit: ['Blue ribbon'], Owl: [undefined, undefined, 'Umber leather'], Dragon: [undefined, undefined, 'Sand'], Rat: [undefined, undefined, 'Dark brown leather'] };
export function cameWith(i: number, rail: number): string {
  const { name, wear } = guest(i);
  return OWN[name]?.[rail] ?? [CAME_IN[name] ?? 'Bare head', SUITS[i], GLOVES.find((g) => g.wear.color === wear.gloves?.color)?.name ?? 'Bare hands', SHOES[i], HAVE[name] ?? 'Nothing'][rail];
}

export function dressed(i: number, look: Look = CAME_AS): CharacterSpec {
  const own = guest(i), [hat, clothes, gloves, shoes, extra] = look, more = notHisEither(i, extra) ? undefined : EXTRAS[extra - 2];
  if (sameLook(look, CAME_AS)) return own;
  const { bust: _, ...suit } = !clothes ? own.wear : woman(i) ? suitOf(clothes - 1) : mens(suitOf(clothes - 1));
  const wear: Wear = { ...suit };
  if (own.wear.bust) wear.bust = own.wear.bust;
  const mitts = gloves ? GLOVES[gloves - 2]?.wear : own.wear.gloves, lasts = shoes && !notHis(i, shoes) ? (shoes > 1 ? last(shoes - 2).shoes : undefined) : own.wear.shoes;
  delete wear.gloves; delete wear.shoes;
  if (mitts) wear.gloves = mitts;
  if (lasts) wear.shoes = lasts;
  if (extra) { delete wear.beads; delete wear.chain; if (wear.jacket?.flower) { wear.jacket = { ...wear.jacket }; delete wear.jacket.flower; } }
  Object.assign(wear, more?.wear);
  if (wear.scarf && wear.neck?.kind === 'bow') delete wear.neck;
  if (wear.pinned && wear.jacket && !wear.jacket.frogs) { wear.jacket = { ...wear.jacket, flower: wear.pinned }; delete wear.pinned; }
  const spec: CharacterSpec = { ...own, wear }, on = hat ? (hat > 1 ? HATS[hat - 2].make(own) : null) : undefined;
  if (hat) {
    delete spec.furMask;
    if (on) spec.furMask = on.mask;
  }
  if (hat || extra) spec.dress = (rig, mats) => { own.dress?.(rig, mats, on, extra > 0); if (more?.face) onFace(more.face, own, rig, mats); };
  if ((wear.skirt || wear.jacket?.long) && !own.bones.some((b) => b.name === 'between')) {
    const { ankle, shin, thigh, hipWidth } = own.legs;
    spec.bones = [...own.bones, ...skirtBones(hipWidth, ankle + shin + thigh, ankle + shin)];
  }
  if (wear.cape && !own.bones.some((b) => b.name === capeBone(1, 0))) spec.bones = [...spec.bones, ...capeBones(own.bones.find((b) => b.name === 'armL')!.pos, capeHem(own.legs.ankle, own.legs.shin))];
  return spec;
}
