import { CatmullRomCurve3, CylinderGeometry, Group, TorusGeometry, TubeGeometry, Vector3, type BufferGeometry } from 'three';
import { add, frame, mould, rbox, turned } from '../../render/geometry';
import type { Materials } from '../../render/materials/library';
import { pad } from '../../render/upholstery';
import { PALETTE } from '../prop';

// The hall's smaller pieces: the stand with the guest book, the card over the telephone, the lantern.

/** How far the lectern's desk is tipped toward whoever stands before it, radians, and how high its middle is. */
export const DESK = { slope: 0.45, y: 1.02 };

/** An open page: rising from the gutter at x = 0, over, and down to its fore-edge at +x. */
const page = (w: number, d: number, thick: number): BufferGeometry => pad(w, thick, d, 0.002, 0, (p) => {
  const u = (p.x / w + 0.5), k = p.y / thick + 0.5;
  p.y = k * (0.004 + thick * Math.sin(Math.min(1, u * 1.9 + 0.12) * Math.PI * 0.5) * (1 - 0.45 * u * u));
  p.x = u * w;
}, 1, [0.02, 0.02, 0.3]);

/** A walnut lectern on a turned column, the guest book open on its desk, with a pen in its well. */
export function lectern(mats: Materials, g: Group, x = 0, z = 0): void {
  const walnut = mats.wood(PALETTE.walnut, 0.9), hide = mats.leather(PALETTE.oxblood), brass = mats.brass;
  // A square moulded plinth on four bun feet, and a column with a carved-looking swell.
  for (const a of [-1, 1]) for (const b of [-1, 1]) add(g, turned([[0, 0], [0.026, 0.002], [0.034, 0.018], [0.026, 0.036], [0, 0.038]], 14), walnut, { x: x + a * 0.16, z: z + b * 0.16 });
  add(g, rbox(0.4, 0.05, 0.4, 0.006), walnut, { x, y: 0.06, z });
  add(g, mould(0.4, 0.4, [[0, 0.085], [-0.008, 0.092], [-0.03, 0.1], [-0.05, 0.122], [-0.06, 0.128], [-0.2, 0.129]]), walnut, { x, z });
  add(g, turned([[0, 0.125], [0.085, 0.125], [0.092, 0.135], [0.092, 0.15], [0.066, 0.162], [0.05, 0.185], [0.044, 0.215], [0.058, 0.23], [0.058, 0.242], [0.04, 0.256], [0.05, 0.3], [0.066, 0.37], [0.068, 0.42], [0.054, 0.5], [0.04, 0.58], [0.034, 0.68], [0.032, 0.78],
    [0.046, 0.79], [0.05, 0.802], [0.046, 0.814], [0.034, 0.824], [0.036, 0.85], [0.06, 0.888], [0.088, 0.91], [0.088, 0.93], [0, 0.96]], 28), walnut, { x, z });
  // Two shaped brackets under the desk.
  for (const s of [-1, 1]) add(g, rbox(0.2, 0.035, 0.09, 0.015), walnut, { x: x + s * 0.12, y: 0.945, z, rz: s * 0.18 });
  const top = new Group();
  top.position.set(x, DESK.y, z + 0.02);
  top.rotation.x = DESK.slope;
  g.add(top);
  add(top, rbox(0.62, 0.03, 0.46, 0.006), walnut, { y: 0.004 });
  add(top, mould(0.6, 0.44, [[0.004, -0.034], [0.012, -0.028], [0.014, -0.012], [0.022, -0.006], [0.024, 0.006], [0.018, 0.014], [0.008, 0.017]]), walnut);
  // The ledge that keeps the book from sliding off, with a bead along it.
  add(top, rbox(0.62, 0.034, 0.022, 0.008), walnut, { y: 0.03, z: 0.222 });
  add(top, new CylinderGeometry(0.004, 0.004, 0.6, 6), brass, { y: 0.036, z: 0.2345, rz: Math.PI / 2, cast: false });
  // The book: hide boards with brass corners, the leaves under the open pages, a ribbon down the gutter.
  add(top, rbox(0.57, 0.009, 0.39, 0.003), hide, { y: 0.0235 });
  for (const s of [-1, 1]) {
    for (const e of [-1, 1]) add(top, rbox(0.035, 0.011, 0.035, 0.002), brass, { x: s * 0.27, y: 0.0235, z: e * 0.18, cast: false });
    add(top, page(0.265, 0.36, 0.024), mats.paper, { y: 0.028, ry: s < 0 ? Math.PI : 0, cast: false });
  }
  add(top, rbox(0.007, 0.0015, 0.41, 0.0005), mats.felt(PALETTE.oxblood), { y: 0.0375, z: 0.012, cast: false });
}

/** The frame round the card of telephone numbers, its middle at the origin, facing +z off the wall. */
export function phoneCard(mats: Materials, g: Group, x = 0, y = 0, z = 0): void {
  const wood = mats.wood(PALETTE.mahogany, 0.9);
  add(g, frame(0.36, 0.44, [[0.046, 0], [0.046, 0.012], [0.038, 0.022], [0.026, 0.024], [0.018, 0.034], [0.008, 0.034], [0, 0.028]]), wood, { x, y, z });
  add(g, frame(0.36, 0.44, [[0.004, 0.0345], [0, 0.037], [-0.006, 0.031]]), mats.brass, { x, y, z, cast: false });
  add(g, rbox(0.37, 0.45, 0.01, 0.003), mats.paper, { x, y, z: z + 0.026, cast: false });
  // Hung by a brass ring from the rail.
  add(g, new TorusGeometry(0.012, 0.003, 6, 16), mats.brass, { x, y: y + 0.278, z: z + 0.012, cast: false });
}

/** A six-sided brass lantern on a chain, the light's own place at y = -0.7. Hangs from the origin. */
export function hallLantern(mats: Materials, g: Group): void {
  const { brass } = mats, SIDES = 6, WIDE = 0.128, FOOT = 0.102, TOP = -0.55, BASE = -0.86;
  add(g, turned([[0, -0.034], [0.02, -0.032], [0.028, -0.022], [0.06, -0.016], [0.07, -0.006], [0.068, 0]], 24), brass, { cast: false });
  for (let i = 0; i < 11; i++) add(g, new TorusGeometry(0.0115, 0.0028, 5, 10).scale(0.72, 1.2, 1), brass, { y: -0.046 - i * 0.0215, ry: (i % 2) * Math.PI / 2, cast: false });
  // The smoke cap under the chain's last ring, the crown it stands over, and six scrolls between the two.
  add(g, turned([[0.012, -0.274], [0.018, -0.282], [0.012, -0.292], [0.03, -0.3], [0.072, -0.32], [0.076, -0.33], [0.066, -0.33], [0.02, -0.316], [0.008, -0.4], [0.008, -0.5]].reverse() as [number, number][], 24), brass, { cast: false });
  for (let i = 0; i < SIDES; i++) {
    const a = (i / SIDES) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), at = (r: number, y: number): Vector3 => new Vector3(c * r, y, s * r);
    add(g, new TubeGeometry(new CatmullRomCurve3([at(0.012, -0.39), at(0.03, -0.365), at(0.062, -0.38), at(0.068, -0.43), at(0.09, -0.49), at(WIDE + 0.004, -0.53)]), 14, 0.0055, 6), brass, { cast: false });
    // The bars at the corners, from the crown down to the base, each ending in a little ball.
    add(g, new TubeGeometry(new CatmullRomCurve3([at(WIDE, TOP), at(FOOT, BASE)]), 1, 0.006, 6), brass, { cast: false });
    add(g, turned([[0, 0], [0.008, 0.003], [0.01, 0.012], [0.005, 0.02], [0, 0.021]], 8), brass, { x: c * (WIDE + 0.004), y: TOP + 0.016, z: s * (WIDE + 0.004), cast: false });
  }
  const ring = (r: number, y: number, h: number): void => { add(g, new CylinderGeometry(r + 0.008, r + 0.008, h, SIDES).rotateY(Math.PI / 6 * 3), brass, { y, cast: false }); };
  ring(WIDE, TOP, 0.022); ring(WIDE - 0.012, TOP + 0.014, 0.01); ring(FOOT, BASE, 0.02);
  // Amber glass, lit from inside, and the bright candle at its heart showing through.
  add(g, new CylinderGeometry(WIDE - 0.004, FOOT - 0.004, TOP - BASE, SIDES, 1, true).rotateY(Math.PI / 6 * 3), mats.glow(0xffb45e, 1.15), { y: (TOP + BASE) / 2, cast: false, receive: false });
  add(g, turned([[0, -0.955], [0.007, -0.95], [0.011, -0.938], [0.006, -0.927], [0.016, -0.915], [0.05, -0.89], [0.07, -0.875], [0.07, -0.868], [0, -0.868]], 18), brass, { cast: false });
}
