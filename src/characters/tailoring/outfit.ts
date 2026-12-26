import { BufferAttribute, BufferGeometry, Vector3 } from 'three';
import type { V3 } from '../sdf';
import { Cloth, type Cover } from './cloth';
import { Cutter, mix, type Button } from './cutter';
import type { Figure } from './form';
import { flower, jacket, jersey, LAYER, necklace, neckwear, scarf, shirt, skirt, trousers, waistcoat } from './garments';
import type { Fabric, Wear } from './wear';

/** A guest's clothes, made up: one mesh for each cloth, and what they leave bare. */
export interface Outfit {
  meshes: { fabric: Fabric; geometry: BufferGeometry }[];
  buttons: { bone: string; at: V3; out: V3; size: number; color: number }[];
  /** Height of the trouser hem, how far down the arm the sleeves end (null for bare arms), and the height of the collar's foot. */
  bare: { hem: number; sleeve: number | null; collar: number };
}

function joined(parts: BufferGeometry[]): BufferGeometry {
  if (parts.length === 1) return parts[0];
  const out = new BufferGeometry();
  for (const name of Object.keys(parts[0].attributes)) {
    const arrays = parts.map((g) => g.getAttribute(name).array as Float32Array), all = new Float32Array(arrays.reduce((n, a) => n + a.length, 0));
    let at = 0;
    for (const a of arrays) { all.set(a, at); at += a.length; }
    out.setAttribute(name, new BufferAttribute(all, parts[0].getAttribute(name).itemSize));
  }
  const index: number[] = [];
  let base = 0;
  for (const g of parts) { for (let i = 0; i < g.index!.count; i++) index.push(g.index!.getX(i) + base); base += g.getAttribute('position').count; }
  out.setIndex(new BufferAttribute(new Uint32Array(index), 1));
  return out;
}

/** Cuts, sews and fits everything in `wear` to a measured guest. */
export function dressUp(fig: Figure, wear: Wear, cell: number): Outfit {
  const t = new Cutter(fig, cell), buttons: Button[] = [];
  // Each garment's cloths are finished on their own, knowing what goes on over them, then joined with others of the same cloth.
  const pieces: { fabric: Fabric; cloth: Cloth; layer: number }[] = [], covers: { layer: number; cover: Cover }[] = [];
  const bolt = (layer: number) => (fabric: Fabric): Cloth => { const cloth = new Cloth(); pieces.push({ fabric, cloth, layer }); return cloth; };
  let sleeve: number | null = null;

  let hem = 0;
  const legs = bolt(1), lower = (made: { hem: number; cover: number }): void => { hem = made.hem; covers.push({ layer: 1, cover: (s) => s < made.cover - 0.012 }); };
  if (wear.trousers) lower(trousers(t, wear.shoes ? { ...wear.trousers, clear: true } : wear.trousers, legs(wear.trousers.cloth), wear.trousers.braid ? legs(wear.trousers.braid) : null));
  if (wear.skirt) lower(skirt(t, wear.skirt, legs(wear.skirt.cloth)));
  if (wear.shirt) {
    const on = bolt(0), made = shirt(t, wear.shirt, on(wear.shirt.cloth), buttons, wear.jacket ? t.armLength * wear.jacket.sleeves - 0.008 : null);
    sleeve = made.ends;
  }
  // Shirt buttons that are under something else are never seen, and would only push through it.
  const under = buttons.length, knot = wear.neck?.kind === 'tie' ? fig.form.at(fig.form.level(mix(fig.waist, fig.neck, 0.12)).y) : Infinity;
  let open: ((y: number) => number) | null = null;
  if (wear.beads !== undefined) necklace(t, bolt(4)({ weave: 'pearl', color: wear.beads }));
  if (wear.waistcoat) {
    const on = bolt(2), w = wear.waistcoat;
    const cut = waistcoat(t, w, on(w.cloth), on(w.back), w.lapels ? on(w.lapels) : null, buttons, wear.jacket?.tails ?? false, bolt(4));
    covers.push({ layer: 2, cover: t.cover(cut) });
    open = cut.edge ?? null;
  }
  if (wear.jersey) {
    const on = bolt(2), made = jersey(t, wear.jersey, on(wear.jersey.cloth), on(wear.jersey.rib));
    covers.push({ layer: 2, cover: t.cover(made.cut) });
    open = made.cut.edge ?? null;
    sleeve = made.ends ?? sleeve;
  }
  if (wear.neck) neckwear(t, wear.neck, bolt(1.5)(wear.neck.cloth), buttons, open);
  if (wear.jacket) {
    const on = bolt(3), w = wear.jacket, made = jacket(t, w, on(w.cloth), on(w.facing), w.cuffs ? on(w.cuffs) : null, w.handkerchief ? on(w.handkerchief) : null, buttons, bolt(4));
    covers.push({ layer: 3, cover: t.cover(made.cut) });
    // A long coat's skirts hide what is under them as far down as they are never parted.
    if (wear.jacket.long) covers.push({ layer: 3, cover: (s) => s > fig.hip && s < fig.waist });
    sleeve = Math.max(sleeve ?? 0, made.ends);
  }

  if (wear.pinned) {
    const s = mix(fig.under, fig.neck, 0.3), at = fig.form.level(s);
    flower(t, bolt(4)(wear.pinned), at.a * 0.52, at.y, (wear.jacket ? LAYER.jacket : wear.jersey || wear.waistcoat ? LAYER.waistcoat : LAYER.shirt) + 0.006);
  }
  if (wear.scarf) scarf(t, bolt(4)(wear.scarf), (wear.jacket ? LAYER.jacket + 0.006 : LAYER.waistcoat) + 0.005);

  const byFabric = new Map<string, { fabric: Fabric; parts: BufferGeometry[] }>();
  for (const p of pieces) {
    if (p.cloth.empty) continue;
    const g = p.cloth.finish(fig, covers.filter((c) => c.layer > p.layer && p.layer < 4).map((c) => c.cover)), key = JSON.stringify(p.fabric), same = byFabric.get(key);
    if (same) same.parts.push(g); else byFabric.set(key, { fabric: p.fabric, parts: [g] });
  }
  const v = new Vector3();
  return {
    meshes: [...byFabric.values()].map((f) => ({ fabric: f.fabric, geometry: joined(f.parts) })),
    buttons: buttons.filter((b, i) => !(i < under && b.on && (b.on[0] > knot || covers.some((c) => c.cover(b.on![0], b.on![1]))))).map((b) => {
      const bone = b.w.reduce((a, c) => (c[1] > a[1] ? c : a))[0], back = fig.pose.get(bone)?.clone().invert();
      const at = v.set(...b.at), out = new Vector3(...b.out);
      if (back) { at.applyMatrix4(back); out.transformDirection(back); }
      return { bone, at: at.toArray() as V3, out: out.toArray() as V3, size: b.size, color: b.color };
    }),
    bare: { hem, sleeve, collar: fig.form.level(fig.neck).y },
  };
}
