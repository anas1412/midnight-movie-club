import { CAST } from './cast';
import { skirtBones } from './cast/build';
import { CAME_IN, HATS } from './cast/millinery';
import { onFace, type FaceWear } from './cast/extras';
import type { CharacterSpec } from './spec';
import type { Wear } from './tailoring/wear';

/**
 * What a guest has on, as places in the lists below: hat, clothes, gloves, shoes, and one thing more. 0 is what they came in. Everything here is cut
 * to whoever puts it on: any of it goes on anyone, a man's skirt as trousers and a woman's shoes on a man as his own.
 */
export type Look = readonly [hat: number, clothes: number, gloves: number, shoes: number, extra: number];
export const CAME_AS: Look = [0, 0, 0, 0, 0];
export const RAILS = ['Hat', 'Clothes', 'Gloves', 'Shoes', 'Accessory'] as const;

/** Whose clothes they are, by the cast's order. */
const SUITS = ['Trench coat', 'Smoking jacket', 'Pullover and skirt', 'White dinner jacket', 'Roll-neck and long skirt', 'Waistcoat and tie', 'Mourning coat', 'Tweed suit', 'Velvet and gold'];
const SHOES = ['Brown lace-ups', 'Velvet slippers', 'Brown strap shoes', 'Black patent', 'Plum heels', 'Work boots', 'Black lace-ups', 'Tan lace-ups', 'Midnight patent'];
const GLOVES: readonly { name: string; wear: NonNullable<Wear['gloves']> }[] = [
  { name: 'White', wear: { color: 0xcfcabf } }, { name: 'Black leather', wear: { color: 0x17151a, shine: true } }, { name: 'Brown leather', wear: { color: 0x462c1a, shine: true } }, { name: 'Tan', wear: { color: 0x927448 } },
  { name: 'Navy', wear: { color: 0x263d5c } }, { name: 'Grey', wear: { color: 0x6d6e76 } }, { name: 'Plum leather', wear: { color: 0x3a1626, shine: true } }, { name: 'Crimson', wear: { color: 0x7a1420 } },
];
const SILK = (color: number): NonNullable<Wear['scarf']> => ({ weave: 'satin', color });
/** What people wore with their clothes in the 1920s: for the face, the breast or the neck; `hers` are for women. New ones go at the end. */
export const EXTRAS: readonly { name: string; face?: FaceWear; wear?: Pick<Wear, 'beads' | 'pinned' | 'scarf'>; hers?: boolean }[] = [
  { name: 'Spectacles', face: 'spectacles' }, { name: 'Horn-rimmed glasses', face: 'horn' }, { name: 'Smoked glasses', face: 'dark' }, { name: 'Pince-nez', face: 'pinceNez' }, { name: 'Monocle', face: 'monocle' },
  { name: 'Red carnation', wear: { pinned: SILK(0xa81626) } }, { name: 'White silk scarf', wear: { scarf: SILK(0xe6e0d2) } }, { name: 'Crimson scarf', wear: { scarf: SILK(0x7d1522) } },
  { name: 'String of pearls', wear: { beads: 0xefe6d6 }, hers: true },
];
const LISTS: readonly (readonly string[])[] = [['Bare head', ...HATS.map((h) => h.name)], SUITS, ['Bare hands', ...GLOVES.map((g) => g.name)], ['Bare feet', ...SHOES], ['Nothing', ...EXTRAS.map((e) => e.name)]];
/** What of the last rail some came in already. */
const HAVE: Record<string, string> = { Rabbit: 'Spectacles', Owl: 'Monocle', Cat: 'String of pearls', Raccoon: 'Red carnation' };
/** Whether what is at place `n` of the last rail is a woman's, and guest `i` is not. */
const notHisEither = (i: number, n: number): boolean => !!EXTRAS[n - 2]?.hers && !woman(i);

const made: CharacterSpec[] = [];
const guest = (i: number): CharacterSpec => (made[i] ??= CAST[i]());
const woman = (i: number): boolean => guest(i).wear.bust !== undefined;

/** What a man finds in place of a woman's outfit: the same, but for wide trousers of the skirt's own cloth, and no beads. */
const FOR_MEN: Record<string, string> = { 'Pullover and skirt': 'Pullover and trousers', 'Roll-neck and long skirt': 'Roll-neck and trousers' };
function mens({ skirt, beads: _, ...rest }: Wear): Wear {
  return skirt ? { ...rest, trousers: { cloth: skirt.cloth, full: 0.012, turnUps: true } } : rest;
}
/** Whether the shoes at place `n` are a woman's, and guest `i` is not. */
const notHis = (i: number, n: number): boolean => n > 1 && woman(n - 2) && !woman(i);

/** Whether `v` is a look at all, whoever sent it. */
export const isLook = (v: unknown): v is Look => Array.isArray(v) && v.length === RAILS.length && v.every((n, k) => Number.isInteger(n) && n >= 0 && n <= LISTS[k].length);
/** A look from another browser or an earlier visit, which may know nothing of the last rail; what they came in if it makes no sense. */
export const lookOf = (v: unknown, extra?: unknown): Look => { const l = Array.isArray(v) && v.length === 4 ? [...v, extra ?? 0] : v === undefined ? [0, 0, 0, 0, extra ?? 0] : v; return isLook(l) ? l : CAME_AS; };
/** What other browsers are told of it. */
export const tellLook = ([hat, clothes, gloves, shoes, extra]: Look): { w?: number[]; a?: number } => ({ ...((hat || clothes || gloves || shoes) && { w: [hat, clothes, gloves, shoes] }), ...(extra && { a: extra }) });
export const sameLook = (a: Look, b: Look): boolean => a.every((n, k) => n === b[k]);

/** What guest `i` finds on a rail at place `n`. */
export function nameOf(i: number, rail: number, n: number): string {
  if (rail === 4 && (!n || notHisEither(i, n))) return HAVE[guest(i).name] ?? 'Nothing';
  if (!n || (rail === 3 && notHis(i, n))) return 'As you came';
  const name = LISTS[rail][n - 1];
  return (rail === 1 && !woman(i) && FOR_MEN[name]) || name;
}
/** Whether that is nothing new for guest `i`: what they came in, over again, or not cut for them. */
function passed(i: number, rail: number, n: number): boolean {
  if (!n) return false;
  const own = guest(i), name = LISTS[rail][n - 1];
  if (rail === 0) return n === 1 ? !own.furMask && own.name !== 'Rabbit' : CAME_IN[own.name] === name;
  if (rail === 1) return n - 1 === i;
  if (rail === 2) return n > 1 && GLOVES[n - 2].wear.color === own.wear.gloves?.color;
  if (rail === 4) return n === 1 ? !HAVE[own.name] : HAVE[own.name] === name || notHisEither(i, n);
  return n - 2 === i || notHis(i, n);
}
/** The next thing along a rail for guest `i`. */
export function turned(i: number, look: Look, rail: number, by: -1 | 1): Look {
  const many = LISTS[rail].length + 1, to = [...look] as [number, number, number, number, number];
  do to[rail] = (to[rail] + by + many) % many; while (passed(i, rail, to[rail]));
  return to;
}

/** Guest `i` in these clothes, ready to be built. */
export function dressed(i: number, look: Look = CAME_AS): CharacterSpec {
  const own = guest(i), [hat, clothes, gloves, shoes, extra] = look, more = notHisEither(i, extra) ? undefined : EXTRAS[extra - 2];
  if (sameLook(look, CAME_AS)) return own;
  // The figure under the clothes stays their own.
  const { bust: _, ...suit } = !clothes ? own.wear : woman(i) ? guest(clothes - 1).wear : mens(guest(clothes - 1).wear);
  const wear: Wear = { ...suit };
  if (own.wear.bust) wear.bust = own.wear.bust;
  const mitts = gloves ? GLOVES[gloves - 2]?.wear : own.wear.gloves, lasts = shoes && !notHis(i, shoes) ? (shoes > 1 ? guest(shoes - 2).wear.shoes : undefined) : own.wear.shoes;
  delete wear.gloves; delete wear.shoes;
  if (mitts) wear.gloves = mitts;
  if (lasts) wear.shoes = lasts;
  // One accessory at a time: a new one is worn instead of the one they came with, or that came with the clothes.
  if (extra) { delete wear.beads; if (wear.jacket?.flower) { wear.jacket = { ...wear.jacket }; delete wear.jacket.flower; } }
  Object.assign(wear, more?.wear);
  // A jacket has a buttonhole for it.
  if (wear.pinned && wear.jacket && !wear.jacket.frogs) { wear.jacket = { ...wear.jacket, flower: wear.pinned }; delete wear.pinned; }
  const spec: CharacterSpec = { ...own, wear }, on = hat ? (hat > 1 ? HATS[hat - 2].make(own) : null) : undefined;
  if (hat) {
    delete spec.furMask;
    if (on) spec.furMask = on.mask;
  }
  if (hat || extra) spec.dress = (rig, mats) => { own.dress?.(rig, mats, on, extra > 0); if (more?.face) onFace(more.face, own, rig, mats); };
  // Skirts and long coats hang on bones of their own.
  if ((wear.skirt || wear.jacket?.long) && !own.bones.some((b) => b.name === 'between')) {
    const { ankle, shin, thigh, hipWidth } = own.legs;
    spec.bones = [...own.bones, ...skirtBones(hipWidth, ankle + shin + thigh, ankle + shin)];
  }
  return spec;
}
