import { BufferAttribute, BufferGeometry, CatmullRomCurve3, CircleGeometry, CylinderGeometry, Group, Mesh, MeshPhysicalMaterial, OctahedronGeometry, SphereGeometry, TorusGeometry, Vector3, type Object3D } from 'three';
import { seeded } from '../core/math';
import { add, drawn, rbox, turned } from '../render/geometry';
import type { Materials } from '../render/materials/library';
import { Steam } from '../render/steam';
import { bottle, COUPE, glassware, TUMBLER } from '../world/props/bar';

export interface Drink {
  name: string;
  of: string;
  glass: 'tumbler' | 'coupe' | 'cup' | 'demi' | 'mug';
  color: number;
  clear: number;
  ice?: boolean;
  with?: 'orange' | 'lemon' | 'lime' | 'cherry';
  shaken?: boolean;
  hot?: boolean;
  top?: number;
  draught?: boolean;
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
  { name: 'Espresso', of: 'Short and strong', glass: 'demi', color: 0x2c1509, clear: 0, hot: true, top: 0xa8692f },
  { name: 'Cappuccino', of: 'Coffee, hot milk, foam', glass: 'cup', color: 0x8d5c36, clear: 0, hot: true, top: 0xf0e0c6 },
  { name: 'Hot Chocolate', of: 'With whipped cream', glass: 'cup', color: 0x47220f, clear: 0, hot: true, top: 0xfbf4e6 },
  { name: 'Tea', of: 'With a slice of lemon', glass: 'cup', color: 0xa8501a, clear: 0.55, hot: true, with: 'lemon' },
  { name: 'Draught Beer', of: 'Cold and golden, from the tap', glass: 'mug', color: 0xd98700, clear: 0.3, draught: true },
];
export const SIPS = 5;

const INSIDE: Record<Drink['glass'], [number, number][]> = {
  tumbler: [[0.0275, 0.009], [0.0325, 0.07]],
  coupe: [[0.004, 0.0805], [0.022, 0.087], [0.034, 0.0945], [0.0405, 0.106]],
  cup: [[0.016, 0.009], [0.031, 0.024], [0.0365, 0.044], [0.038, 0.056]],
  demi: [[0.013, 0.007], [0.0235, 0.018], [0.0275, 0.034], [0.0285, 0.042]],
  mug: [[0.034, 0.02], [0.0372, 0.026], [0.038, 0.102]],
};
export const GRIP: Record<Drink['glass'], number> = { tumbler: 0.04, coupe: 0.041, cup: 0.034, demi: 0.026, mug: 0.066 };
export const RIM: Record<Drink['glass'], number> = { tumbler: 0.078, coupe: 0.116, cup: 0.064, demi: 0.049, mug: 0.125 };
export const HELD: Record<Drink['glass'], number> = { tumbler: 0.033, coupe: 0.0045, cup: 0.0375, demi: 0.029, mug: 0.0095 };
export const MOUTH: Record<Drink['glass'], number> = { tumbler: 0.035, coupe: 0.045, cup: 0.041, demi: 0.031, mug: 0.0415 };
export const HANDLE: Record<Drink['glass'], number> = { tumbler: 0, coupe: 0, cup: 0, demi: 0, mug: 0.072 };

const MUG: [number, number][] = [[0, 0.018], [0.033, 0.018], [0.0378, 0.025], [0.0385, 0.123], [0.04, 0.125], [0.0415, 0.123], [0.0415, 0.03], [0.0425, 0.02], [0.0425, 0.004], [0.039, 0], [0, 0]];
function mug(): Group {
  const g = new Group(), { crystal } = glassware(), out = HANDLE.mug;
  add(g, turned(MUG, 40), crystal);
  add(g, turned([[0, 0.003], [0.037, 0.003], [0.0395, 0.006], [0.0395, 0.014], [0.034, 0.0165], [0, 0.0165]], 40), crystal, { cast: false });
  const loop = new CatmullRomCurve3([[0.0405, 0.11], [0.053, 0.111], [0.066, 0.106], [out, 0.093], [out, 0.066], [out - 0.001, 0.042], [0.064, 0.029], [0.052, 0.024], [0.0405, 0.025]].map(([x, y]) => new Vector3(x, y, 0)));
  add(g, drawn(loop, new Vector3(0, 0, 1), () => 0.0072, 44, 14), crystal);
  return g;
}
const FOAM = 0.021, BUBBLES = 44;

export const CHINA: Record<'cup' | 'demi', [number, number][]> = {
  cup: [[0, 0.004], [0.018, 0.004], [0.019, 0], [0.0225, 0], [0.0225, 0.006], [0.0335, 0.022], [0.0385, 0.042], [0.0405, 0.063], [0.0398, 0.064], [0.039, 0.063], [0.037, 0.043], [0.0315, 0.023], [0.016, 0.0085], [0, 0.008]],
  demi: [[0, 0.003], [0.014, 0.003], [0.015, 0], [0.018, 0], [0.018, 0.005], [0.0255, 0.017], [0.0295, 0.034], [0.0308, 0.048], [0.0301, 0.049], [0.0294, 0.048], [0.028, 0.034], [0.024, 0.0175], [0.013, 0.0068], [0, 0.0064]],
};
export function china(mats: Materials, kind: 'cup' | 'demi'): Group {
  const g = new Group(), white = glassware().milk, k = kind === 'cup' ? 1 : 0.76;
  add(g, turned(CHINA[kind], 32), white);
  add(g, new TorusGeometry(0.0158 * k, 0.0031 * k, 8, 20, 3.9).rotateZ(-1.95).scale(-1, 1.12, 1), white, { x: -0.0425 * k, y: 0.036 * k, cast: false });
  add(g, new TorusGeometry(MOUTH[kind] - 0.0012, 0.0007, 6, 40).rotateX(Math.PI / 2), mats.brass, { y: RIM[kind] - 0.0012, cast: false });
  return g;
}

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

const [BEAD, BEAD_OUT] = (() => { const g = new OctahedronGeometry(1, 0); return ['position', 'normal'].map((of) => g.getAttribute(of).array as Float32Array); })();

export class Glass {
  readonly group = new Group();
  private pool: Mesh | null = null;
  private floating = new Group();
  readonly look: MeshPhysicalMaterial;
  private shown = -1;
  private head: Mesh | null = null;
  private steam: Steam | null = null;
  private foam: Mesh | null = null;
  private bubbles: { mesh: Mesh; from: readonly { turn: number; phase: number; pace: number; size: number }[] } | null = null;

  constructor(mats: Materials, readonly drink: Drink) {
    const { crystal } = glassware(), tall = drink.glass === 'tumbler';
    if (drink.glass === 'cup' || drink.glass === 'demi') this.group.add(china(mats, drink.glass));
    else if (drink.glass === 'mug') this.group.add(mug());
    else add(this.group, turned([...(tall ? TUMBLER : COUPE)] as [number, number][], 24), crystal);
    this.look = new MeshPhysicalMaterial({ color: drink.color, roughness: 0.12, clearcoat: 0.6, transparent: drink.clear > 0.1, opacity: 1 - drink.clear * 0.45, envMapIntensity: 1.2 });
    if (drink.draught) this.look.emissive.set(0x6a3a00);
    if (drink.ice) for (const [i, [x, z]] of [[-0.011, 0.006], [0.012, -0.007]].entries()) add(this.floating, rbox(0.021, 0.021, 0.021, 0.004), crystal, { x, y: -0.006 + i * 0.005, z, ry: i * 0.9 + 0.3, rx: 0.25, cast: false });
    if (drink.with === 'cherry') add(this.floating, new SphereGeometry(0.0085, 14, 10), mats.leather(RIND.cherry), { x: 0.01, y: -0.001, cast: false });
    else if (drink.with) {
      const slice = new Group(), r = 0.0175, top = RIM[drink.glass], out = MOUTH[drink.glass] - 0.0015;
      slice.position.set(out, top + 0.004, 0); slice.rotation.set(0, 0.35, 0.15);
      add(slice, new TorusGeometry(r, 0.0022, 6, 24), mats.felt(RIND[drink.with]), { cast: false });
      add(slice, new CylinderGeometry(r, r, 0.003, 24).rotateX(Math.PI / 2), mats.felt(drink.with === 'orange' ? 0xf0a040 : drink.with === 'lime' ? 0xc4d98a : 0xf3e08a), { cast: false });
      this.group.add(slice);
    }
    if (drink.top !== undefined) {
      const cream = drink.name === 'Hot Chocolate', face = cream ? turned([[0, 0.016], [0.004, 0.0135], [0.009, 0.0115], [0.0105, 0.0095], [0.0175, 0.0085], [0.0195, 0.005], [0.027, 0.0035], [0.0285, 0.0005], [0.026, -0.002]].reverse() as [number, number][], 26) : new CircleGeometry(1, 32).rotateX(-Math.PI / 2);
      this.head = add(this.group, face, mats.felt(drink.top), { cast: false });
    }
    if (drink.hot) { this.steam = new Steam(0.13, 0.026, 0.13, 4); this.group.add(this.steam.group); }
    if (drink.draught) {
      this.foam = add(this.group, new BufferGeometry(), glassware().foam, { cast: false });
      const r = seeded(1933), drops = new BufferGeometry();
      drops.setAttribute('position', new BufferAttribute(new Float32Array(BUBBLES * BEAD.length), 3)); drops.setAttribute('normal', new BufferAttribute(new Float32Array(BUBBLES * BEAD.length).map((_, i) => BEAD_OUT[i % BEAD.length]), 3));
      const mesh = add(this.group, drops, glassware().milk, { cast: false }); mesh.frustumCulled = false;
      this.bubbles = { mesh, from: Array.from({ length: BUBBLES }, (_, i) => ({ turn: i * 2.4 + r() * 0.5, phase: r(), pace: 0.16 + r() * 0.16, size: 0.0005 + r() * 0.0006 })) };
    }
    this.group.add(this.floating);
    this.fill(1); this.rise(0);
  }

  fill(left: number): void {
    const k = Math.round(Math.max(0, Math.min(1, left)) * 40) / 40;
    if (k === this.shown) return;
    this.shown = k;
    this.pool?.geometry.dispose();
    const shape = turned(liquid(this.drink.glass, k), 24);
    if (this.pool) this.pool.geometry = shape;
    else { this.pool = new Mesh(shape, this.look); this.group.add(this.pool); }
    this.pool.visible = k > 0.03;
    const line = liquid(this.drink.glass, k), [wide, high] = line[line.length - 2];
    if (this.head) {
      this.head.position.y = high + 0.0006; this.head.visible = k > 0.08;
      if (this.drink.name === 'Hot Chocolate') this.head.scale.setScalar(Math.min(1, wide / 0.031) * (0.45 + 0.55 * k)); else this.head.scale.set(wide * 0.995, 1, wide * 0.995);
    }
    if (this.steam) this.steam.group.position.y = high;
    if (this.foam) {
      const thick = FOAM * (0.3 + 0.7 * k), r = wide + 0.0002;
      this.foam.geometry.dispose();
      this.foam.geometry = turned([[0, high - 0.001], [r, high - 0.001], [r, high + thick - 0.003], [r - 0.003, high + thick], [r * 0.55, high + thick + 0.0022], [0, high + thick + 0.003]], 32);
      this.foam.visible = k > 0.03;
    }
    const p = INSIDE[this.drink.glass], low = p[0][1];
    this.floating.position.y = Math.max(low + 0.013, low + (p[p.length - 1][1] - low) * k);
    if (this.drink.with === 'cherry') this.floating.position.y = Math.max(low + 0.008, this.floating.position.y);
  }

  private rise(t: number): void {
    if (!this.bubbles) return;
    const { mesh, from } = this.bubbles, at = mesh.geometry.getAttribute('position') as BufferAttribute, line = liquid(this.drink.glass, this.shown), [wide, high] = line[line.length - 2], low = INSIDE[this.drink.glass][0][1] + 0.006;
    mesh.visible = high > low + 0.004;
    if (!mesh.visible) return;
    from.forEach(({ turn, phase, pace, size }, i) => {
      const up = (phase + t * pace) % 1, y = low + (high - low) * up, r = wide - 0.0004, big = size * (0.7 + 0.6 * up), x = Math.cos(turn) * r, z = Math.sin(turn) * r;
      for (let k = 0; k < BEAD.length; k += 3) at.setXYZ((i * BEAD.length + k) / 3, x + BEAD[k] * big, y + BEAD[k + 1] * big, z + BEAD[k + 2] * big);
    });
    at.needsUpdate = true;
  }

  tick(t: number): void { this.steam?.tick(t, Math.max(0, this.shown) ** 0.5); this.rise(t); }

  dispose(): void { this.steam?.dispose(); this.foam?.geometry.dispose(); this.bubbles?.mesh.geometry.dispose(); this.pool?.geometry.dispose(); this.look.dispose(); this.group.removeFromParent(); }
}

export interface Vessel { group: Group; tall: number; grip: number; r: number; cap: Object3D | null }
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
