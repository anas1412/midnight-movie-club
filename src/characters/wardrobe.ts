import { CAST } from './cast';
import { skirtBones } from './cast/build';
import { CAME_IN, HATS } from './cast/millinery';
import type { CharacterSpec } from './spec';
import type { Wear } from './tailoring/wear';

/**
 * What a guest has on, as places in the lists below: hat, clothes, gloves, shoes. 0 is what they came in. Everything here is cut
 * to whoever puts it on: any of it goes on anyone, a man's skirt as trousers and a woman's shoes on a man as his own.
 */
export type Look = readonly [hat: number, clothes: number, gloves: number, shoes: number];
export const CAME_AS: Look = [0, 0, 0, 0];
export const RAILS = ['Hat', 'Clothes', 'Gloves', 'Shoes'] as const;

/** Whose clothes they are, by the cast's order. */
const SUITS = ['Trench coat', 'Smoking jacket', 'Pullover and skirt', 'White dinner jacket', 'Roll-neck and long skirt', 'Waistcoat and tie', 'Mourning coat', 'Tweed suit', 'Velvet and gold'];
const SHOES = ['Brown lace-ups', 'Velvet slippers', 'Brown strap shoes', 'Black patent', 'Plum heels', 'Work boots', 'Black lace-ups', 'Tan lace-ups', 'Midnight patent'];
const GLOVES: readonly { name: string; wear: NonNullable<Wear['gloves']> }[] = [
  { name: 'White', wear: { color: 0xcfcabf } }, { name: 'Black leather', wear: { color: 0x17151a, shine: true } }, { name: 'Brown leather', wear: { color: 0x462c1a, shine: true } }, { name: 'Tan', wear: { color: 0x927448 } },
  { name: 'Navy', wear: { color: 0x263d5c } }, { name: 'Grey', wear: { color: 0x6d6e76 } }, { name: 'Plum leather', wear: { color: 0x3a1626, shine: true } }, { name: 'Crimson', wear: { color: 0x7a1420 } },
];
const LISTS: readonly (readonly string[])[] = [['Bare head', ...HATS.map((h) => h.name)], SUITS, ['Bare hands', ...GLOVES.map((g) => g.name)], ['Bare feet', ...SHOES]];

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
export const isLook = (v: unknown): v is Look => Array.isArray(v) && v.length === 4 && v.every((n, k) => Number.isInteger(n) && n >= 0 && n <= LISTS[k].length);
export const sameLook = (a: Look, b: Look): boolean => a.every((n, k) => n === b[k]);

/** What guest `i` finds on a rail at place `n`. */
export function nameOf(i: number, rail: number, n: number): string {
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
  return n - 2 === i || notHis(i, n);
}
/** The next thing along a rail for guest `i`. */
export function turned(i: number, look: Look, rail: number, by: -1 | 1): Look {
  const many = LISTS[rail].length + 1, to = [...look] as [number, number, number, number];
  do to[rail] = (to[rail] + by + many) % many; while (passed(i, rail, to[rail]));
  return to;
}

/** Guest `i` in these clothes, ready to be built. */
export function dressed(i: number, look: Look = CAME_AS): CharacterSpec {
  const own = guest(i), [hat, clothes, gloves, shoes] = look;
  if (sameLook(look, CAME_AS)) return own;
  // The figure under the clothes stays their own.
  const { bust: _, ...suit } = !clothes ? own.wear : woman(i) ? guest(clothes - 1).wear : mens(guest(clothes - 1).wear);
  const wear: Wear = { ...suit };
  if (own.wear.bust) wear.bust = own.wear.bust;
  const mitts = gloves ? GLOVES[gloves - 2]?.wear : own.wear.gloves, lasts = shoes && !notHis(i, shoes) ? (shoes > 1 ? guest(shoes - 2).wear.shoes : undefined) : own.wear.shoes;
  delete wear.gloves; delete wear.shoes;
  if (mitts) wear.gloves = mitts;
  if (lasts) wear.shoes = lasts;
  const spec: CharacterSpec = { ...own, wear };
  if (hat) {
    const on = hat > 1 ? HATS[hat - 2].make(own) : null;
    delete spec.furMask;
    if (on) spec.furMask = on.mask;
    spec.dress = (rig, mats) => own.dress?.(rig, mats, on);
  }
  // Skirts and long coats hang on bones of their own.
  if ((wear.skirt || wear.jacket?.long) && !own.bones.some((b) => b.name === 'between')) {
    const { ankle, shin, thigh, hipWidth } = own.legs;
    spec.bones = [...own.bones, ...skirtBones(hipWidth, ankle + shin + thigh, ankle + shin)];
  }
  return spec;
}
