import { BoxGeometry, BufferGeometry, ExtrudeGeometry, Float32BufferAttribute, Group, Shape, type Material } from 'three';
import { seeded } from '../../core/math';
import { add, frame, mould, rbox, turned, worldUV } from '../../render/geometry';
import type { Materials } from '../../render/materials/library';
import { PALETTE, type Prop } from '../prop';

/** Metres of hide to a repeat of its grain, and how many flats a rounded spine is made of, each side of its middle. */
const HIDE = 0.14, FLATS = 3;
/** The line of a book's rounded spine, seen from above, toward +z: `proud` stands off it. */
const round = (w: number, d: number, proud = 0): [number, number][] => Array.from({ length: FLATS * 2 + 1 }, (_, i) => {
  const a = i / FLATS - 1, bulge = Math.min(0.009, w * 0.24);
  return [a * (w / 2 + proud), d / 2 - bulge + bulge * Math.sqrt(1 - a * a * 0.96) + proud];
});

/** A book's boards: square at the back, rounded at the spine. */
function boards(w: number, d: number, h: number): BufferGeometry {
  const s = new Shape();
  s.moveTo(-w / 2, d / 2); s.lineTo(w / 2, d / 2);
  for (const [x, z] of round(w, d).reverse()) s.lineTo(x, -z);
  s.closePath();
  return worldUV(new ExtrudeGeometry(s, { depth: h, bevelEnabled: false }).rotateX(-Math.PI / 2), HIDE);
}

/** Something laid across a spine, seen only from in front: rows of [height, how proud]. */
function across(w: number, d: number, rows: [number, number][]): BufferGeometry {
  const pos: number[] = [];
  for (let j = 0; j < rows.length - 1; j++) {
    const [y, p] = rows[j], [u, q] = rows[j + 1], a = round(w, d, p), b = round(w, d, q);
    for (let i = 0; i < a.length - 1; i++) pos.push(a[i][0], y, a[i][1], a[i + 1][0], y, a[i + 1][1], b[i + 1][0], u, b[i + 1][1], a[i][0], y, a[i][1], b[i + 1][0], u, b[i + 1][1], b[i][0], u, b[i][1]);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return worldUV(g, HIDE);
}

/** A book standing on its foot, spine to +z: raised bands across it, a title in a gilt-ruled label. */
function book(mats: Materials, g: Group, cover: Material, label: Material, bands: number, w: number, h: number, d: number, x: number, y: number, z: number, lean: number): void {
  const b = new Group();
  b.position.set(x, y, z); b.rotation.z = lean;
  g.add(b);
  add(b, boards(w, d, h), cover);
  // The pages, a little lower than the boards.
  add(b, new BoxGeometry(w * 0.7, 0.002, d - 0.02), mats.paper, { y: h + 0.0004, cast: false });
  const rule = (at: number): void => { add(b, across(w, d, [[at, 0.0009], [at + 0.0022, 0.0009]]), mats.brass, { cast: false }); };
  for (let i = 1; i <= bands; i++) { const y = (h * i) / (bands + 1); add(b, across(w, d, [[y - 0.0035, 0], [y, 0.0024], [y + 0.0035, 0]]), cover, { cast: false }); }
  const up = bands ? (h * (bands - 1)) / (bands + 1) : h * 0.66, tall = bands ? h / (bands + 1) : h * 0.15;
  add(b, across(w, d, [[up + 0.006, 0.0005], [up + tall - 0.006, 0.0005]]), label, { cast: false });
  rule(up + 0.007); rule(up + tall - 0.009);
  if (h > 0.2) { rule(h * 0.045); rule(h * 0.955); }
}

/** A library bookcase: a moulded cornice, fluted uprights, two bays of shelves, panelled cupboards below. Its books come from a fixed seed, so they never change. Faces +Z. */
export function bookshelf(mats: Materials): Prop {
  const g = new Group();
  const wood = mats.wood(PALETTE.walnut, 0.8), W = 1.7, BACK = -0.18, UPPER = 0.31, LOWER = 0.385, SILL = 0.74, TOP = 2.08;
  const zu = BACK + UPPER / 2, zl = BACK + LOWER / 2;

  // The base: cupboards on a plinth, under a moulded sill.
  add(g, rbox(W, SILL - 0.02, LOWER - 0.015, 0.004), wood, { y: SILL / 2, z: zl });
  add(g, mould(W, LOWER, [[0.014, 0], [0.014, 0.085], [0.009, 0.098], [0.002, 0.104], [-0.01, 0.106]]), wood, { z: zl });
  add(g, mould(W, LOWER, [[-0.008, SILL - 0.04], [0.004, SILL - 0.034], [0.01, SILL - 0.022], [0.022, SILL - 0.018], [0.026, SILL - 0.008], [0.022, SILL], [-0.19, SILL]]), wood, { z: zl });
  const front = zl + LOWER / 2 - 0.0075;
  for (let i = 0; i < 4; i++) {
    const x = (i - 1.5) * 0.412;
    add(g, rbox(0.4, SILL - 0.17, 0.016, 0.003), wood, { x, y: 0.405, z: front });
    add(g, frame(0.27, 0.43, [[0.014, 0], [0.014, 0.007], [0.007, 0.012], [0, 0.005], [0, -0.004]]), wood, { x, y: 0.405, z: front + 0.008, cast: false });
    add(g, rbox(0.23, 0.39, 0.009, 0.0045), wood, { x, y: 0.405, z: front + 0.008, cast: false });
    add(g, turned([[0, 0], [0.007, 0], [0.006, 0.01], [0.014, 0.018], [0.013, 0.026], [0, 0.03]], 12), mats.brass, { x: x + (i % 2 ? -1 : 1) * 0.177, y: 0.44, z: front + 0.007, rx: Math.PI / 2, cast: false });
  }

  // The upper part: a dark back, uprights faced with reeds, shelves with rounded fronts, and the cornice.
  add(g, rbox(W - 0.04, TOP - SILL, 0.012, 0.002), mats.wood(PALETTE.soot, 0.1), { y: (SILL + TOP) / 2, z: BACK + 0.008 });
  for (const x of [-W / 2 + 0.032, 0, W / 2 - 0.032]) {
    add(g, rbox(0.05, TOP - SILL, UPPER - 0.012, 0.003), wood, { x, y: (SILL + TOP) / 2, z: zu - 0.006 });
    for (const y of [SILL + 0.035, TOP - 0.075]) add(g, rbox(0.066, 0.07, 0.026, 0.004), wood, { x, y, z: zu + UPPER / 2 - 0.008, cast: false });
    for (const s of [-1, 0, 1]) add(g, turned([[0.0085, SILL + 0.07], [0.0085, TOP - 0.11]], 6), wood, { x: x + s * 0.017, z: zu + UPPER / 2 - 0.013, cast: false });
  }
  add(g, rbox(W, 0.05, UPPER, 0.004), wood, { y: TOP - 0.02, z: zu });
  add(g, mould(W, UPPER, [[0, TOP - 0.045], [0.006, TOP - 0.03], [0.012, TOP - 0.024], [0.014, TOP], [0.022, TOP + 0.012], [0.036, TOP + 0.03], [0.056, TOP + 0.044], [0.062, TOP + 0.05], [0.062, TOP + 0.066], [0.056, TOP + 0.072], [-0.15, TOP + 0.073]]), wood, { z: zu });

  const rnd = seeded(1925), pick = <T,>(from: T[]): T => from[Math.floor(rnd() * from.length)];
  const hides = [0x5e1a15, 0x24402f, 0x222a40, 0x6e4726, 0x3a2519, 0x5c4a30].map((c) => mats.leather(c)), labels = [mats.leather(0x2a100d), mats.leather(0x1c140f)];
  const shelves = 4, gap = (TOP - 0.045 - SILL) / shelves;
  for (let r = 0; r < shelves; r++) for (const bay of [-1, 1]) {
    const base = SILL + r * gap, x0 = bay < 0 ? -W / 2 + 0.062 : 0.03, x1 = bay < 0 ? -0.03 : W / 2 - 0.062;
    if (r) add(g, rbox(x1 - x0 + 0.01, 0.022, UPPER - 0.04, 0.008), wood, { x: (x0 + x1) / 2, y: base - 0.011, z: zu - 0.008 });
    // Shelved as a library is: whole sets in one binding, odd volumes between them, a leaning one or a pile where a row runs out.
    let x = x0 + 0.004;
    while (x < x1 - 0.03) {
      const room = x1 - x, set = rnd() < 0.55, n = set ? 3 + Math.floor(rnd() * 6) : 1 + Math.floor(rnd() * 3);
      if (room < 0.17 && rnd() < 0.6) {
        // Lying on their sides, the largest at the bottom.
        let y = base;
        for (let i = 0; i < 3; i++) {
          const t = 0.026 + rnd() * 0.018, h = Math.min(room - 0.012, 0.2) - i * 0.012;
          if (h < 0.1) break;
          book(mats, g, pick(hides), pick(labels), 4, t, h, 0.165 - i * 0.01, x + h + 0.004, y + t / 2, zu + 0.02, Math.PI / 2);
          y += t;
        }
        break;
      }
      const cover = pick(hides), label = pick(labels), bands = rnd() < 0.75 ? 4 : 0;
      const w0 = 0.026 + rnd() * 0.022, h0 = gap * (0.66 + rnd() * 0.2), d = 0.17 + rnd() * 0.035;
      for (let i = 0; i < n; i++) {
        const own = !set, w = own ? 0.022 + rnd() * 0.03 : w0, h = own ? gap * (0.58 + rnd() * 0.3) : h0;
        if (x + w > x1 - 0.004) { x = x1; break; }
        book(mats, g, own ? pick(hides) : cover, own ? pick(labels) : label, bands, w, h, d, x + w / 2, base, zu + UPPER / 2 - 0.045 - d / 2 + (own ? rnd() * 0.012 : 0), 0);
        x += w + 0.0012;
      }
      if (rnd() < 0.22 && x1 - x > 0.14) {
        // The last one leans on the row.
        const w = 0.028, h = gap * 0.72, tilt = 0.2;
        book(mats, g, pick(hides), pick(labels), 4, w, h, 0.18, x + w / 2 + Math.sin(tilt) * h, base + Math.sin(tilt) * w * 0.5, zu + 0.01, tilt);
        x += w + Math.sin(tilt) * h + 0.02;
      }
    }
  }
  return { object: g, boxes: [{ x: 0, z: 0, w: W + 0.1, d: 0.46, h: TOP + 0.07 }], seats: [] };
}

/** A little round table with books on it: a pile lying on their sides, one propped open on its face. */
export function bookTable(mats: Materials): Prop {
  const g = new Group(), wood = mats.wood(PALETTE.mahogany, 0.9), TOP = 0.54;
  add(g, turned([[0, 0.1], [0.018, 0.1], [0.03, 0.115], [0.032, 0.15], [0.02, 0.17], [0.016, 0.2], [0.026, 0.26], [0.028, 0.3], [0.016, 0.38], [0.014, 0.46], [0.024, 0.49], [0.05, 0.515], [0, 0.516]], 20), wood);
  add(g, turned([[0, 0.515], [0.17, 0.516], [0.194, 0.521], [0.2, 0.53], [0.197, TOP + 0.006], [0.19, TOP + 0.008], [0.184, TOP], [0, TOP]], 40), wood);
  for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2; add(g, rbox(0.2, 0.022, 0.03, 0.008), wood, { x: Math.cos(a) * 0.09, y: 0.075, z: -Math.sin(a) * 0.09, ry: a, rz: -0.55 }); }
  let y = TOP;
  for (const [hide, t, h, d, turn] of [[0x24402f, 0.036, 0.215, 0.155, 0.15], [0x5e1a15, 0.028, 0.2, 0.145, -0.2], [0x222a40, 0.033, 0.19, 0.14, 0.32], [0x6e4726, 0.022, 0.175, 0.125, 0.05]] as const) {
    const lying = new Group();
    lying.position.set(-0.045, 0, -0.03); lying.rotation.y = turn;
    book(mats, lying, mats.leather(hide), mats.leather(0x1c140f), 4, t, h, d, h / 2, y + t / 2, 0, Math.PI / 2);
    g.add(lying);
    y += t;
  }
  // One left open on its face, to keep the place.
  for (const s of [-1, 1]) add(g, rbox(0.105, 0.005, 0.15, 0.002), mats.leather(0x3a2519), { x: 0.09 + s * 0.047 * 0.72, y: TOP + 0.022, z: 0.095, rz: -s * 0.36, ry: 0 });
  return { object: g, boxes: [{ x: 0, z: 0, w: 0.4, d: 0.4, h: TOP }], seats: [] };
}
