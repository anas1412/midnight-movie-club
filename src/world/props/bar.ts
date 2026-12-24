import { CylinderGeometry, Group, MeshStandardMaterial, SphereGeometry, TorusGeometry, Vector3, type Material } from 'three';
import { seeded } from '../../core/math';
import { add, finer, frame, mould, rbox, turned } from '../../render/geometry';
import type { Materials } from '../../render/materials/library';
import { pad, piping } from '../../render/upholstery';
import { PALETTE, type Prop } from '../prop';

/** Bottles, by their outlines from the foot up: a tall one, a square-shouldered one, a squat decanter, a champagne bottle. */
const BOTTLES: [number, number][][] = [
  [[0, 0], [0.036, 0], [0.038, 0.006], [0.038, 0.19], [0.032, 0.215], [0.015, 0.245], [0.0135, 0.29], [0.016, 0.292], [0.016, 0.304], [0.0125, 0.306], [0.0125, 0.32], [0, 0.32]],
  [[0, 0], [0.042, 0], [0.044, 0.006], [0.044, 0.165], [0.036, 0.186], [0.0155, 0.2], [0.014, 0.245], [0.018, 0.247], [0.018, 0.262], [0.013, 0.264], [0.013, 0.278], [0, 0.278]],
  [[0, 0], [0.04, 0], [0.056, 0.016], [0.061, 0.045], [0.053, 0.085], [0.03, 0.115], [0.016, 0.135], [0.0155, 0.165], [0.023, 0.173], [0.01, 0.177], [0.021, 0.195], [0.021, 0.212], [0, 0.226]],
  [[0, 0], [0.041, 0], [0.043, 0.006], [0.043, 0.14], [0.037, 0.185], [0.019, 0.235], [0.0165, 0.27], [0.02, 0.273], [0.02, 0.3], [0.022, 0.305], [0.017, 0.318], [0, 0.32]],
];

/** Dark coloured glass, lit through a little by the lamp behind it. */
export const glassware = (() => {
  let made: { bottles: Material[]; crystal: Material } | null = null;
  return (): { bottles: Material[]; crystal: Material } => made ??= {
    bottles: [[0x11331d, 0x06180b], [0x6b340e, 0x331402], [0x4a0f12, 0x1f0304], [0x39463f, 0x070a08]].map(([color, emissive]) => new MeshStandardMaterial({ color, emissive, roughness: 0.12, metalness: 0.1, envMapIntensity: 3.5 })),
    crystal: new MeshStandardMaterial({ color: 0xcdd6d0, roughness: 0.08, metalness: 0.15, transparent: true, opacity: 0.17, envMapIntensity: 5, depthWrite: false }),
  };
})();

export const TUMBLER: [number, number][] = [[0, 0.008], [0.028, 0.008], [0.033, 0.078], [0.035, 0.078], [0.031, 0], [0, 0]];
export const COUPE: [number, number][] = [[0, 0], [0.03, 0], [0.03, 0.003], [0.005, 0.009], [0.0035, 0.07], [0.012, 0.079], [0.036, 0.094], [0.045, 0.116]];

/** A bottle of one kind on its foot, with a paper label and a foil or cork. */
export function bottle(mats: Materials, g: Group, kind: number, glass: Material, x: number, y: number, z: number, turn = 0): void {
  const shape = BOTTLES[kind], tall = shape[shape.length - 1][1], r = Math.max(...shape.map(([a]) => a));
  add(g, turned(shape, 14), glass, { x, y, z });
  if (kind === 2) return;
  add(g, new CylinderGeometry(r + 0.0008, r + 0.0008, 0.07, 10, 1, true, -1, 2), mats.paper, { x, y: y + 0.09, z, ry: turn, cast: false });
  if (kind === 3) add(g, turned([[0.0205, tall - 0.075], [0.0212, tall - 0.045], [0.023, tall - 0.014], [0.0175, tall + 0.001], [0, tall + 0.002]], 12), mats.brass, { x, y, z, cast: false });
  else add(g, new CylinderGeometry(0.011, 0.01, 0.018, 8), mats.wood(PALETTE.oak, 0.1), { x, y: y + tall + 0.005, z, cast: false });
}

/** How wide the bar is, how deep its counter, and how high. */
export const BAR = { w: 2.4, d: 0.5, h: 1.04 };

/**
 * The house bar: a panelled counter with a brass rail for the feet, shelves of bottles over it under a cornice,
 * and what it takes to mix a drink. Its back is on the wall at z = 0; faces +Z.
 */
export function bar(mats: Materials): Prop {
  const g = new Group(), { w: W, d: D, h: H } = BAR;
  const wood = mats.wood(PALETTE.mahogany, 0.9), dark = mats.wood(PALETTE.walnut, 0.9), brass = mats.brass, { bottles, crystal } = glassware();

  // The counter's front: four panels between flat pilasters, on a plinth, under a deep moulded top.
  add(g, rbox(W - 0.06, H - 0.04, D - 0.06, 0.004), wood, { y: (H - 0.04) / 2, z: (D - 0.06) / 2 });
  add(g, mould(W - 0.06, D - 0.06, [[0.022, 0], [0.022, 0.11], [0.014, 0.124], [0.004, 0.13], [-0.01, 0.132]]), dark, { z: (D - 0.06) / 2 });
  add(g, mould(W - 0.06, D - 0.06, [[0, H - 0.1], [0.01, H - 0.09], [0.014, H - 0.07], [0.036, H - 0.056], [0.046, H - 0.045], [0.052, H - 0.03], [0.052, H - 0.008], [0.044, H], [-0.22, H]]), dark, { z: (D - 0.06) / 2 });
  const face = D - 0.06, n = 4, pw = (W - 0.12) / n;
  for (let i = 0; i <= n; i++) {
    const x = (i - n / 2) * pw;
    add(g, rbox(0.07, H - 0.26, 0.022, 0.004), dark, { x, y: 0.55, z: face + 0.006, cast: false });
    for (const y of [0.17, 0.9]) add(g, rbox(0.084, 0.05, 0.032, 0.005), dark, { x, y, z: face + 0.006, cast: false });
    if (i === n) break;
    add(g, frame(pw - 0.24, H - 0.42, [[0.022, 0], [0.022, 0.01], [0.012, 0.016], [0.003, 0.008], [0, -0.003]]), dark, { x: x + pw / 2, y: 0.54, z: face, cast: false });
    add(g, rbox(pw - 0.32, H - 0.5, 0.014, 0.007), wood, { x: x + pw / 2, y: 0.54, z: face + 0.004, cast: false });
  }
  add(g, new CylinderGeometry(0.017, 0.017, W - 0.02, 12).rotateZ(Math.PI / 2), brass, { y: 0.2, z: D + 0.1 });
  for (const x of [-W / 2 + 0.09, 0, W / 2 - 0.09]) {
    add(g, new CylinderGeometry(0.009, 0.009, 0.15, 8).rotateX(Math.PI / 2), brass, { x, y: 0.2, z: D + 0.03, cast: false });
    add(g, turned([[0, 0], [0.024, 0], [0.024, 0.006], [0.012, 0.012]], 14), brass, { x, y: 0.2, z: face + 0.016, rx: Math.PI / 2, cast: false });
  }
  for (const s of [-1, 1]) add(g, new SphereGeometry(0.023, 12, 8), brass, { x: s * (W / 2 - 0.01), y: 0.2, z: D + 0.1, cast: false });

  // The back: a panelled board, two uprights and a middle one, three shelves and a cornice with a lamp behind it.
  const TOP = 2.3, DEEP = 0.23;
  add(g, rbox(W - 0.1, TOP - H, 0.02, 0.002), dark, { y: (H + TOP) / 2, z: 0.012 });
  for (const x of [-W / 2 + 0.07, -0.4, 0.4, W / 2 - 0.07]) {
    add(g, rbox(0.05, TOP - H, DEEP, 0.004), wood, { x, y: (H + TOP) / 2, z: DEEP / 2 });
    for (const s of [-1, 1]) add(g, turned([[0.007, H + 0.06], [0.007, TOP - 0.08]], 6), wood, { x: x + s * 0.011, z: DEEP + 0.001, cast: false });
  }
  add(g, rbox(W - 0.06, 0.05, DEEP + 0.02, 0.004), wood, { y: TOP - 0.02, z: DEEP / 2 });
  add(g, mould(W - 0.06, DEEP + 0.02, [[0, TOP - 0.05], [0.008, TOP - 0.03], [0.012, TOP], [0.022, TOP + 0.014], [0.042, TOP + 0.034], [0.06, TOP + 0.046], [0.066, TOP + 0.052], [0.066, TOP + 0.07], [-0.11, TOP + 0.071]]), wood, { z: DEEP / 2 });
  const SHELVES = [H + 0.44, H + 0.83], bays = [[-W / 2 + 0.095, -0.425], [-0.375, 0.375], [0.425, W / 2 - 0.095]];
  for (const y of SHELVES) for (const [a, b] of bays) {
    add(g, rbox(b - a, 0.022, DEEP - 0.03, 0.007), wood, { x: (a + b) / 2, y: y - 0.011, z: DEEP / 2 - 0.01 });
    add(g, new CylinderGeometry(0.0035, 0.0035, b - a, 5).rotateZ(Math.PI / 2), brass, { x: (a + b) / 2, y: y + 0.035, z: DEEP - 0.03, cast: false });
  }
  // The strip of light under the cornice.
  add(g, rbox(W - 0.24, 0.012, 0.03, 0.004), mats.glow(0xffc27a, 1.5), { y: TOP - 0.052, z: DEEP - 0.05, cast: false, receive: false });

  // Bottles in the outer bays, never two alike side by side; glasses in the middle one, standing in rows.
  const r = seeded(1933);
  let last = -1;
  for (const y of SHELVES) for (const [a, b] of [bays[0], bays[2]]) {
    for (let x = a + 0.06; x < b - 0.045; x += 0.092 + r() * 0.03) {
      let kind = Math.floor(r() * 4);
      if (kind === last) kind = (kind + 1) % 4;
      last = kind;
      bottle(mats, g, kind, kind === 3 ? bottles[0] : bottles[Math.floor(r() * 4)], x, y, 0.1 + r() * 0.02, r() * 0.7 - 0.35);
    }
  }
  for (const [y, shape, gap] of [[SHELVES[0], TUMBLER, 0.092], [SHELVES[1], COUPE, 0.105]] as const) for (let x = -0.32; x < 0.33; x += gap) for (const z of [0.06, 0.145]) add(g, turned([...shape] as [number, number][], 16), crystal, { x, y: y + 0.001, z, cast: false });

  // On the counter: the shaker, a siphon, an ice bucket with a bottle in it, a tray with two drinks poured, a bowl of lemons.
  add(g, turned([[0, 0], [0.034, 0], [0.036, 0.006], [0.044, 0.12], [0.045, 0.135], [0.04, 0.15], [0.026, 0.175], [0.024, 0.2], [0.018, 0.212], [0, 0.216]], 22), brass, { x: 0.22, y: H, z: 0.27 });
  add(g, turned([[0, 0], [0.046, 0], [0.05, 0.012], [0.05, 0.15], [0.034, 0.19], [0.022, 0.205], [0.022, 0.215], [0, 0.215]], 18), bottles[3], { x: -0.24, y: H, z: 0.2 });
  add(g, turned([[0.02, 0.21], [0.024, 0.215], [0.024, 0.245], [0.012, 0.262], [0, 0.264]], 14), brass, { x: -0.24, y: H, z: 0.2, cast: false });
  add(g, rbox(0.014, 0.014, 0.08, 0.005), brass, { x: -0.24, y: H + 0.238, z: 0.245, rx: 0.3, cast: false });
  add(g, turned([[0, 0.004], [0.05, 0.004], [0.052, 0], [0.066, 0.004], [0.084, 0.16], [0.09, 0.166], [0.086, 0.17], [0.078, 0.16], [0.062, 0.02]], 24), brass, { x: 0.82, y: H, z: 0.25 });
  for (const s of [-1, 1]) add(g, new TorusGeometry(0.02, 0.004, 6, 14), brass, { x: 0.82 + s * 0.09, y: H + 0.12, z: 0.25, ry: 0, cast: false });
  const chilled = new Group();
  chilled.position.set(0.82, H + 0.035, 0.25); chilled.rotation.z = -0.28;
  bottle(mats, chilled, 3, bottles[0], 0, 0, 0, 0);
  g.add(chilled);
  for (let i = 0; i < 9; i++) add(g, rbox(0.028, 0.028, 0.028, 0.005), crystal, { x: 0.8 + (i % 3) * 0.028 - 0.03, y: H + 0.155 + (i % 2) * 0.008, z: 0.215 + Math.floor(i / 3) * 0.034, ry: i, rx: i * 0.4, cast: false });
  add(g, turned([[0, 0.004], [0.13, 0.004], [0.14, 0.012], [0.146, 0.012], [0.138, 0], [0, 0]], 32), brass, { x: -0.72, y: H, z: 0.27 });
  for (const [dx, dz] of [[-0.05, 0.02], [0.055, -0.02]]) {
    add(g, turned([[0, 0.012], [0.029, 0.012], [0.0315, 0.05], [0, 0.05]], 16), bottles[1], { x: -0.72 + dx, y: H + 0.004, z: 0.27 + dz, cast: false });
    add(g, turned(TUMBLER, 16), crystal, { x: -0.72 + dx, y: H + 0.005, z: 0.27 + dz, cast: false });
  }
  add(g, turned([[0, 0.012], [0.05, 0.014], [0.09, 0.05], [0.094, 0.05], [0.05, 0.006], [0.035, 0], [0, 0]], 24), dark, { x: 0.52, y: H, z: 0.31 });
  const lemon = turned([[0, -0.036], [0.008, -0.033], [0.022, -0.018], [0.026, 0], [0.022, 0.018], [0.008, 0.033], [0, 0.036]], 14).rotateZ(Math.PI / 2);
  for (const [dx, dy, dz, a] of [[-0.034, 0.045, 0.01, 0.3], [0.03, 0.045, 0.024, 2], [0.006, 0.045, -0.036, 1.1], [0, 0.082, 0.004, 0.7]]) add(g, lemon, mats.felt(0xd9a520), { x: 0.52 + dx, y: H + dy, z: 0.31 + dz, ry: a });
  return { object: g, boxes: [{ x: 0, z: D / 2 - 0.02, w: W, d: D + 0.04, h: H }], seats: [] };
}

/** A bar stool: a buttoned leather seat on a turned brass column, with a ring for the feet. The sitter faces +Z. */
export function stool(mats: Materials): Prop {
  const g = new Group(), hide = mats.leather(PALETTE.oxblood), brass = mats.brass, SEAT = 0.72;
  add(g, turned([[0, 0], [0.17, 0], [0.176, 0.006], [0.17, 0.014], [0.09, 0.026], [0.04, 0.045], [0.026, 0.075], [0.022, 0.1], [0.022, 0.3], [0.03, 0.31], [0.03, 0.33], [0.019, 0.34], [0.019, SEAT - 0.12], [0.05, SEAT - 0.09], [0.1, SEAT - 0.08], [0, SEAT - 0.08]], 28), brass);
  add(g, new TorusGeometry(0.135, 0.009, 8, 36).rotateX(Math.PI / 2), brass, { y: 0.29 });
  for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + 0.6; add(g, new CylinderGeometry(0.006, 0.006, 0.13, 6).rotateZ(Math.PI / 2), brass, { x: Math.cos(a) * 0.075, y: 0.3, z: -Math.sin(a) * 0.075, ry: a, cast: false }); }
  add(g, finer(turned([[0, SEAT - 0.085], [0.158, SEAT - 0.085], [0.17, SEAT - 0.07], [0.176, SEAT - 0.045], [0.17, SEAT - 0.016], [0.145, SEAT - 0.001], [0.09, SEAT + 0.006], [0.03, SEAT + 0.001], [0, SEAT - 0.004]], 32), 6), hide);
  add(g, new TorusGeometry(0.168, 0.006, 6, 40).rotateX(Math.PI / 2), brass, { y: SEAT - 0.08, cast: false });
  return { object: g, boxes: [{ x: 0, z: 0, w: 0.34, d: 0.34, h: SEAT }], seats: [{ x: 0, y: SEAT, z: 0, tail: 1, width: 0.24, front: 0.17, arm: 0, open: 0.176 }] };
}

/** A low mahogany table to sit round, longer along Z: a tray with a decanter and four glasses, and somebody's books. */
export function lowTable(mats: Materials): Prop {
  const g = new Group(), wood = mats.wood(PALETTE.mahogany, 0.9), { bottles, crystal } = glassware(), W = 0.5, D = 1.1, TOP = 0.42;
  add(g, rbox(W, 0.03, D, 0.01), wood, { y: TOP - 0.015 });
  add(g, rbox(W - 0.1, 0.06, D - 0.1, 0.004), wood, { y: TOP - 0.058 });
  add(g, rbox(W - 0.14, 0.018, D - 0.14, 0.005), wood, { y: 0.13 });
  const leg = turned([[0, 0], [0.014, 0], [0.024, 0.014], [0.026, 0.034], [0.016, 0.056], [0.021, 0.1], [0.026, 0.13], [0.022, 0.2], [0.017, 0.29], [0.026, 0.305], [0.026, 0.33], [0.022, 0.34], [0.022, TOP - 0.03]], 16);
  for (const x of [-1, 1]) for (const z of [-1, 1]) add(g, leg, wood, { x: x * (W / 2 - 0.07), z: z * (D / 2 - 0.07) });
  // The tray, with a glass toward each side.
  const at = -0.16;
  add(g, turned([[0, 0.002], [0.168, 0.002], [0.176, 0.016], [0.182, 0.016], [0.174, 0], [0, 0]], 40), mats.brass, { y: TOP, z: at });
  bottle(mats, g, 2, bottles[1], 0, TOP + 0.003, at, 0.4);
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + (i * Math.PI) / 2, x = Math.sin(a) * 0.115, z = at + Math.cos(a) * 0.115;
    add(g, turned([[0, 0.012], [0.029, 0.012], [0.0315, 0.045], [0, 0.045]], 16), bottles[1], { x, y: TOP + 0.002, z, cast: false });
    add(g, turned(TUMBLER, 16), crystal, { x, y: TOP + 0.003, z, cast: false });
  }
  for (const [i, [w, h, d, colour, turn]] of ([[0.17, 0.032, 0.24, PALETTE.green, 0.25], [0.15, 0.026, 0.21, PALETTE.mustard, -0.1]] as const).entries())
    add(g, rbox(w, h, d, 0.004), mats.leather(colour), { x: 0.05, y: TOP + (i ? 0.045 : 0.016), z: 0.27, ry: turn });
  return { object: g, boxes: [{ x: 0, z: 0, w: W, d: D, h: TOP }], seats: [] };
}

/** A round table with cards dealt on it, chips, and a drink apiece. */
export function cardTable(mats: Materials): Prop {
  const g = new Group(), wood = mats.wood(PALETTE.mahogany, 0.9), { bottles, crystal } = glassware(), TOP = 0.7, R = 0.38;
  add(g, turned([[0, 0.05], [0.05, 0.05], [0.058, 0.07], [0.046, 0.1], [0.036, 0.14], [0.05, 0.22], [0.056, 0.28], [0.044, 0.36], [0.03, 0.44], [0.028, 0.56], [0.044, 0.6], [0.06, 0.63], [0.2, 0.655], [0, 0.656]], 24), wood);
  for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + Math.PI / 4; add(g, pad(0.24, 0.05, 0.045, 0.012, 0, (p) => { const k = p.x / 0.24 + 0.5; p.y += 0.05 * (1 - k) ** 1.5; }, 1, 0.03), wood, { x: Math.cos(a) * 0.14, y: 0.027, z: -Math.sin(a) * 0.14, ry: a }); }
  add(g, turned([[0, 0.655], [R - 0.03, 0.655], [R - 0.004, 0.662], [R, 0.676], [R - 0.002, 0.694], [R - 0.012, TOP + 0.004], [R - 0.03, TOP], [R - 0.034, TOP - 0.004], [0, TOP - 0.004]], 48), wood);
  add(g, new CylinderGeometry(R - 0.034, R - 0.034, 0.006, 48), mats.felt(PALETTE.green), { y: TOP - 0.001, cast: false });
  const y = TOP + 0.003, red = mats.felt(0x9c1f1f), black = mats.felt(PALETTE.soot), card = rbox(0.058, 0.0012, 0.086, 0.0004);
  const lay = (x: number, z: number, a: number, up: Material | null, lift = 0): void => {
    const c = new Group();
    c.position.set(x, y + lift, z); c.rotation.y = a;
    add(c, card, mats.paper, { cast: false });
    // Face up, a pip in the middle and one at each corner; face down, a coloured back.
    if (up) for (const [px, pz, s] of [[0, 0, 0.011], [-0.021, -0.033, 0.005], [0.021, 0.033, 0.005]]) add(c, new CylinderGeometry(s, s, 0.0006, 4), up, { x: px, y: 0.0009, z: pz, cast: false });
    else add(c, rbox(0.05, 0.0006, 0.078, 0.0002), red, { y: 0.0009, cast: false });
    g.add(c);
  };
  [-0.3, -0.1, 0.1, 0.3].forEach((a, i) => { lay(Math.sin(a) * 0.2, -0.2 + (1 - Math.cos(a)) * 0.2, Math.PI - a, null, i * 0.0014); lay(-Math.sin(a) * 0.2, 0.2 - (1 - Math.cos(a)) * 0.2, -a, null, i * 0.0014); });
  for (let i = 0; i < 5; i++) lay((i - 2) * 0.067, 0.005, 0.03 * (i % 2 ? 1 : -1), i % 2 ? black : red);
  const chip = new CylinderGeometry(0.0165, 0.0165, 0.0042, 16);
  for (const [x, z, n, m] of [[0.24, 0.13, 7, red], [0.262, 0.09, 4, black], [-0.24, -0.13, 5, red], [-0.27, -0.095, 8, mats.felt(PALETTE.mustard)]] as [number, number, number, Material][]) for (let i = 0; i < n; i++) add(g, chip, m, { x: x + Math.sin(i * 2.3) * 0.0012, y: y + 0.0022 + i * 0.0046, z, cast: false });
  for (const [x, z] of [[-0.2, 0.2], [0.2, -0.2]]) {
    add(g, turned([[0, 0.012], [0.029, 0.012], [0.031, 0.04], [0, 0.04]], 16), bottles[1], { x, y, z, cast: false });
    add(g, turned(TUMBLER, 16), crystal, { x, y, z, cast: false });
  }
  return { object: g, boxes: [{ x: 0, z: 0, w: 0.7, d: 0.7, h: TOP }], seats: [] };
}

/**
 * A bentwood café chair: the back and rear legs one long steamed hoop with a second inside it, a round padded seat.
 * It stands at a table, so it is sat on from its side: `from` says which.
 */
export function bentwood(mats: Materials, from: 1 | -1): Prop {
  const g = new Group(), wood = mats.wood(PALETTE.walnut, 0.9), SEAT = 0.45;
  const hoop = (w: number, top: number, foot: number, lean: number): [number, number, number][] => Array.from({ length: 25 }, (_, i) => {
    const t = i / 24, s = t < 0.5 ? -1 : 1, u = Math.abs(t - 0.5) * 2, a = Math.min(1, (1 - u) / 0.42) * Math.PI / 2;
    const y = u > 0.58 ? foot + ((1 - u) / 0.42) * (top - 0.2 - foot) : top - 0.2 + 0.2 * Math.sin(((0.58 - u) / 0.58) * Math.PI / 2);
    return [s * (u > 0.58 ? w : w * Math.cos(((0.58 - u) / 0.58) * Math.PI / 2)) * (0.9 + 0.1 * Math.sin(a)), y, -0.17 - Math.max(0, y - SEAT) * lean - (y < SEAT ? (SEAT - y) * 0.16 : 0)];
  });
  const tube = (p: [number, number, number][], r: number): void => { add(g, piping(p.map(([x, y, z]) => new Vector3(x, y, z)), false, r, 0.035), wood); };
  tube(hoop(0.175, 0.9, 0, 0.2), 0.0135);
  tube(hoop(0.115, 0.79, SEAT - 0.01, 0.2), 0.0095);
  for (const s of [-1, 1]) add(g, turned([[0, 0], [0.011, 0], [0.012, 0.02], [0.016, SEAT - 0.05], [0, SEAT - 0.05]], 10), wood, { x: s * 0.145, z: 0.13, rz: s * 0.06, rx: -0.07 });
  add(g, new TorusGeometry(0.135, 0.008, 6, 32).rotateX(Math.PI / 2), wood, { y: 0.2, z: -0.02 });
  add(g, new TorusGeometry(0.195, 0.0165, 8, 36).rotateX(Math.PI / 2), wood, { y: SEAT - 0.03 });
  add(g, finer(turned([[0, SEAT - 0.045], [0.18, SEAT - 0.045], [0.186, SEAT - 0.02], [0.17, SEAT - 0.004], [0.1, SEAT + 0.004], [0, SEAT + 0.005]], 32), 6), mats.leather(PALETTE.oxblood));
  return { object: g, boxes: [{ x: 0, z: -0.02, w: 0.42, d: 0.44, h: 0.9 }], seats: [{ x: 0, y: SEAT, z: 0.01, tail: from, width: 0.24, front: 0.19, arm: 0, open: 0.212, from: [from * 0.72, 0] }] };
}
