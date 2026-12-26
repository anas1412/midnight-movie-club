import { CylinderGeometry, Group, Mesh, MeshPhysicalMaterial, SphereGeometry, TorusGeometry, type Object3D } from 'three';
import { add, rbox, turned } from '../render/geometry';
import type { Materials } from '../render/materials/library';
import { bottle, COUPE, glassware, TUMBLER } from '../world/props/bar';

/** What the bar serves. Every browser knows a drink by its place in this list: new ones go at the end. */
export interface Drink {
  name: string;
  /** What is in it, for the bar's card and its book. */
  of: string;
  glass: 'tumbler' | 'coupe';
  color: number;
  /** How clear it is: 1 is water, 0 is milk. */
  clear: number;
  ice?: boolean;
  /** What hangs on the rim or lies in it. */
  with?: 'orange' | 'lemon' | 'lime' | 'cherry';
  /** Mixed in the shaker before it is poured. */
  shaken?: boolean;
}

export const DRINKS: readonly Drink[] = [
  { name: 'Old Fashioned', of: 'Whiskey, sugar, bitters', glass: 'tumbler', color: 0xb0561a, clear: 0.7, ice: true, with: 'orange' },
  { name: 'French 75', of: 'Gin, lemon, champagne', glass: 'coupe', color: 0xf0d27a, clear: 0.85, with: 'lemon', shaken: true },
  { name: 'Bee\u2019s Knees', of: 'Gin, honey, lemon', glass: 'coupe', color: 0xe8a92c, clear: 0.6, with: 'lemon', shaken: true },
  { name: 'Mary Pickford', of: 'Rum, pineapple, grenadine', glass: 'coupe', color: 0xe0566a, clear: 0.5, with: 'cherry', shaken: true },
  { name: 'Aviation', of: 'Gin, cherry, violet', glass: 'coupe', color: 0x9a8fd0, clear: 0.7, with: 'cherry', shaken: true },
  { name: 'Gin Rickey', of: 'Gin, lime, soda', glass: 'tumbler', color: 0xdcebc0, clear: 0.92, ice: true, with: 'lime' },
  { name: 'Ginger Ale', of: 'No alcohol', glass: 'tumbler', color: 0xd9a04a, clear: 0.8, ice: true, with: 'lemon' },
  { name: 'Glass of Milk', of: 'For the Cat, mostly', glass: 'tumbler', color: 0xf6f0e2, clear: 0 },
];
/** How many sips there are in a glass. */
export const SIPS = 5;

/** The inside of each glass, from the bottom up: how wide it is at a height. */
const INSIDE: Record<Drink['glass'], [number, number][]> = {
  tumbler: [[0.0275, 0.009], [0.0325, 0.07]],
  coupe: [[0.004, 0.0805], [0.022, 0.087], [0.034, 0.0945], [0.0405, 0.106]],
};
/** How high each is held: where the hand goes round it. A coupe by its stem, the bowl resting on the hand. */
export const GRIP: Record<Drink['glass'], number> = { tumbler: 0.04, coupe: 0.041 };
export const RIM: Record<Drink['glass'], number> = { tumbler: 0.078, coupe: 0.116 };
/** How far out the glass is where it is held, and at the rim. */
export const HELD: Record<Drink['glass'], number> = { tumbler: 0.033, coupe: 0.0045 };
export const MOUTH: Record<Drink['glass'], number> = { tumbler: 0.035, coupe: 0.045 };

/** The outline of what is left in a glass, `left` of it. */
export function liquid(glass: Drink['glass'], left: number): [number, number][] {
  const p = INSIDE[glass], low = p[0][1], y = low + (p[p.length - 1][1] - low) * Math.max(0.02, Math.min(1, left)), out: [number, number][] = [[0, low]];
  for (let i = 0; i < p.length; i++) {
    if (p[i][1] < y) { out.push(p[i]); continue; }
    const a = p[Math.max(0, i - 1)], b = p[i], k = b[1] === a[1] ? 0 : (y - a[1]) / (b[1] - a[1]);
    out.push([a[0] + (b[0] - a[0]) * k, y]);
    break;
  }
  out.push([0, y]);
  return out;
}

const RIND = { orange: 0xd9731a, lemon: 0xe8c32a, lime: 0x6f9a2c, cherry: 0x7a0f1c };

/** A drink in its glass, standing on its foot at the origin. */
export class Glass {
  readonly group = new Group();
  private pool: Mesh | null = null;
  private floating = new Group();
  readonly look: MeshPhysicalMaterial;
  private shown = -1;

  constructor(mats: Materials, readonly drink: Drink) {
    const { crystal } = glassware(), tall = drink.glass === 'tumbler';
    add(this.group, turned([...(tall ? TUMBLER : COUPE)] as [number, number][], 24), crystal);
    this.look = new MeshPhysicalMaterial({ color: drink.color, roughness: 0.12, clearcoat: 0.6, transparent: drink.clear > 0.1, opacity: 1 - drink.clear * 0.45, envMapIntensity: 1.2 });
    if (drink.ice) for (const [i, [x, z]] of [[-0.011, 0.006], [0.012, -0.007]].entries()) add(this.floating, rbox(0.021, 0.021, 0.021, 0.004), crystal, { x, y: -0.006 + i * 0.005, z, ry: i * 0.9 + 0.3, rx: 0.25, cast: false });
    if (drink.with === 'cherry') add(this.floating, new SphereGeometry(0.0085, 14, 10), mats.leather(RIND.cherry), { x: 0.01, y: -0.001, cast: false });
    else if (drink.with) {
      // A slice, cut to the middle and pushed onto the rim: its rind, and the flesh inside it.
      const slice = new Group(), r = 0.0175, top = RIM[drink.glass], out = tall ? 0.034 : 0.043;
      slice.position.set(out, top + 0.004, 0); slice.rotation.set(0, 0.35, 0.15);
      add(slice, new TorusGeometry(r, 0.0022, 6, 24), mats.felt(RIND[drink.with]), { cast: false });
      add(slice, new CylinderGeometry(r, r, 0.003, 24).rotateX(Math.PI / 2), mats.felt(drink.with === 'orange' ? 0xf0a040 : drink.with === 'lime' ? 0xc4d98a : 0xf3e08a), { cast: false });
      this.group.add(slice);
    }
    this.group.add(this.floating);
    this.fill(1);
  }

  /** Leaves `left` of it, 0 to 1. */
  fill(left: number): void {
    const k = Math.round(Math.max(0, Math.min(1, left)) * 40) / 40;
    if (k === this.shown) return;
    this.shown = k;
    this.pool?.geometry.dispose();
    const shape = turned(liquid(this.drink.glass, k), 24);
    if (this.pool) this.pool.geometry = shape;
    else { this.pool = new Mesh(shape, this.look); this.group.add(this.pool); }
    this.pool.visible = k > 0.03;
    // The ice sinks with it, and lies on the bottom of an empty glass.
    const p = INSIDE[this.drink.glass], low = p[0][1];
    this.floating.position.y = Math.max(low + 0.013, low + (p[p.length - 1][1] - low) * k);
    if (this.drink.with === 'cherry') this.floating.position.y = Math.max(low + 0.008, this.floating.position.y);
  }

  dispose(): void { this.pool?.geometry.dispose(); this.look.dispose(); this.group.removeFromParent(); }
}

/** What a drink is poured from: the shaker, a bottle off the shelf or the milk. Stands on its foot at the origin. */
export interface Vessel { group: Group; /** How high its mouth is, where a hand goes round it and how thick it is there. */ tall: number; grip: number; r: number; /** The shaker's cap, off while it pours. */ cap: Object3D | null }
export function vesselOf(mats: Materials, d: Drink): Vessel {
  const group = new Group();
  if (d.shaken) {
    add(group, turned([[0, 0], [0.034, 0], [0.036, 0.006], [0.044, 0.12], [0.045, 0.135], [0.04, 0.15], [0.026, 0.175], [0.021, 0.177], [0, 0.172]], 24), mats.brass);
    const cap = new Group();
    add(cap, turned([[0.0275, 0.172], [0.025, 0.2], [0.018, 0.212], [0, 0.216]], 24), mats.brass);
    group.add(cap);
    return { group, tall: 0.177, grip: 0.118, r: 0.0435, cap };
  }
  if (d.clear === 0) {
    add(group, turned([[0, 0], [0.034, 0], [0.036, 0.005], [0.036, 0.12], [0.02, 0.17], [0.019, 0.195], [0.023, 0.2], [0.023, 0.208], [0.018, 0.21], [0, 0.2]], 20), glassware().milk);
    return { group, tall: 0.21, grip: 0.075, r: 0.036, cap: null };
  }
  const kind = d.color === 0xb0561a ? 1 : 0;
  bottle(mats, group, kind, glassware().bottles[kind], 0, 0, 0, 0, true);
  return { group, tall: kind ? 0.262 : 0.304, grip: kind ? 0.085 : 0.1, r: kind ? 0.044 : 0.038, cap: null };
}
