import { BoxGeometry, CylinderGeometry, ExtrudeGeometry, Group, Shape } from 'three';
import { add, frame, mould, rbox, turned, worldUV } from '../../render/geometry';
import type { Materials } from '../../render/materials/library';
import { pad, piping, rim } from '../../render/upholstery';
import { PALETTE, type Prop } from '../prop';

/** An upright piano with its lid up, music on the desk and brass sconces on its front. Its back is on the wall at z = 0; faces +Z. */
export function piano(mats: Materials): Prop {
  const g = new Group(), W = 1.46, D = 0.36, H = 1.26, KEYS = 0.72;
  const case_ = mats.wood(PALETTE.walnut, 1), dark = mats.wood(PALETTE.soot, 1), brass = mats.brass, ivory = mats.paper, ebony = mats.bakelite;
  add(g, rbox(W, H - 0.04, D, 0.006), case_, { y: (H - 0.04) / 2 + 0.03, z: D / 2 });
  add(g, mould(W, D, [[0.016, 0.02], [0.016, 0.1], [0.008, 0.112], [0, 0.116]]), case_, { z: D / 2 });
  add(g, mould(W, D, [[0, H - 0.07], [0.008, H - 0.056], [0.01, H - 0.042], [0.026, H - 0.034], [0.034, H - 0.02], [0.034, H - 0.006], [0.028, H], [-0.17, H + 0.001]]), case_, { z: D / 2 });
  // Three panels over the keys, the middle one pierced for the sound, and one long one below them.
  for (const [x, w] of [[-0.5, 0.34], [0, 0.5], [0.5, 0.34]]) {
    add(g, frame(w, 0.27, [[0.016, 0], [0.016, 0.008], [0.008, 0.012], [0, 0.004], [0, -0.004]]), case_, { x, y: 1.0, z: D, cast: false });
    if (x) add(g, rbox(w - 0.04, 0.23, 0.01, 0.005), case_, { x, y: 1.0, z: D + 0.001, cast: false });
    else {
      add(g, rbox(w - 0.004, 0.266, 0.004, 0.001), mats.felt(PALETTE.oxblood), { x, y: 1.0, z: D, cast: false });
      for (let i = -7; i <= 7; i++) add(g, turned([[0.004, -0.133], [0.0055, -0.07], [0.008, -0.06], [0.0055, -0.05], [0.004, 0], [0.0055, 0.05], [0.008, 0.06], [0.0055, 0.07], [0.004, 0.133]], 6), case_, { x: x + i * 0.0325, y: 1.0, z: D + 0.005, cast: false });
    }
  }
  add(g, frame(1.16, 0.38, [[0.018, 0], [0.018, 0.009], [0.009, 0.014], [0, 0.005], [0, -0.004]]), case_, { y: 0.39, z: D, cast: false });
  add(g, rbox(1.1, 0.32, 0.01, 0.005), case_, { y: 0.39, z: D + 0.001, cast: false });

  // The key bed, its scrolled cheeks, and the fall board standing open behind the keys.
  const REACH = 0.26, z0 = D;
  add(g, rbox(W, 0.055, REACH + 0.02, 0.01), case_, { y: KEYS - 0.055, z: z0 + REACH / 2 });
  add(g, rbox(1.24, 0.026, 0.03, 0.006), case_, { y: KEYS - 0.012, z: z0 + REACH - 0.02 });
  const cheek = new Shape();
  cheek.moveTo(0, -0.03).lineTo(REACH - 0.02, -0.03).bezierCurveTo(REACH + 0.02, -0.02, REACH + 0.015, 0.05, REACH - 0.03, 0.05).bezierCurveTo(REACH - 0.1, 0.05, 0.1, 0.06, 0.05, 0.14).lineTo(0, 0.17);
  cheek.closePath();
  for (const s of [-1, 1]) add(g, worldUV(new ExtrudeGeometry(cheek, { depth: 0.07, bevelEnabled: true, bevelSize: 0.005, bevelThickness: 0.005, bevelSegments: 1, curveSegments: 8 }).translate(0, 0, -0.035).rotateY(-Math.PI / 2)), case_, { x: s * (W / 2 - 0.045), y: KEYS, z: z0 });
  add(g, rbox(1.3, 0.13, 0.014, 0.004), case_, { y: KEYS + 0.085, z: z0 + 0.026, rx: -0.16 });
  add(g, rbox(0.2, 0.016, 0.002, 0.0005), brass, { y: KEYS + 0.09, z: z0 + 0.034, rx: -0.16, cast: false });
  // Fifty-two white keys and thirty-six black, in their twos and threes.
  const n = 52, kw = 1.224 / n;
  for (let i = 0; i < n; i++) {
    add(g, new BoxGeometry(kw - 0.0012, 0.016, 0.15), ivory, { x: (i - (n - 1) / 2) * kw, y: KEYS + 0.006, z: z0 + 0.155, cast: false });
    // Up from the bottom A: A# C# D# F# G#.
    if (i < n - 1 && [0, 2, 3, 5, 6].includes(i % 7)) add(g, new BoxGeometry(0.012, 0.018, 0.095), ebony, { x: (i - n / 2 + 1) * kw, y: KEYS + 0.021, z: z0 + 0.125, cast: false });
  }
  add(g, rbox(1.226, 0.004, 0.012, 0.001), mats.felt(PALETTE.oxblood), { y: KEYS + 0.014, z: z0 + 0.074, cast: false });
  // Turned legs under the key bed, on brass castors; two pedals.
  for (const s of [-1, 1]) {
    add(g, turned([[0, 0.04], [0.026, 0.04], [0.03, 0.05], [0.022, 0.07], [0.03, 0.1], [0.042, 0.2], [0.046, 0.3], [0.036, 0.42], [0.028, 0.52], [0.044, 0.54], [0.044, 0.56], [0.03, 0.575], [0.05, 0.61], [0.05, KEYS - 0.08]], 20), case_, { x: s * (W / 2 - 0.05), z: z0 + REACH - 0.06 });
    add(g, new CylinderGeometry(0.02, 0.02, 0.016, 14).rotateZ(Math.PI / 2), brass, { x: s * (W / 2 - 0.05), y: 0.02, z: z0 + REACH - 0.06 });
    add(g, rbox(0.045, 0.01, 0.13, 0.004), brass, { x: s * 0.07, y: 0.055, z: z0 + 0.075, rx: 0.1, cast: false });
  }
  // Sheet music on its desk: ruled staves with a scatter of notes.
  add(g, rbox(0.5, 0.012, 0.03, 0.003), case_, { y: 0.9, z: D + 0.03 });
  for (const s of [-1, 1]) {
    const p = new Group();
    p.position.set(s * 0.108, 1.032, D + 0.034); p.rotation.set(-0.08, -s * 0.07, 0);
    add(p, rbox(0.212, 0.262, 0.0015, 0.0005), ivory, { cast: false });
    for (let k = 0; k < 5; k++) {
      for (let l = 0; l < 5; l++) add(p, new BoxGeometry(0.18, 0.0007, 0.0004), dark, { y: 0.1 - k * 0.049 - l * 0.0042, z: 0.0013, cast: false });
      for (let j = 0; j < 9; j++) { const y = 0.1 - k * 0.049 - ((j * 7 + k * 3) % 5) * 0.0042, x = -0.078 + j * 0.019; add(p, new BoxGeometry(0.0052, 0.0038, 0.0006), dark, { x, y, z: 0.0014, cast: false }); add(p, new BoxGeometry(0.0008, 0.014, 0.0004), dark, { x: x + 0.0022, y: y + 0.007, z: 0.0014, cast: false }); }
    }
    g.add(p);
  }
  // A metronome and a stack of music on the lid.
  add(g, new CylinderGeometry(0.022, 0.062, 0.2, 4).rotateY(Math.PI / 4), mats.wood(PALETTE.mahogany, 0.9), { x: 0.5, y: H + 0.1, z: 0.17 });
  add(g, rbox(0.006, 0.16, 0.002, 0.0005), brass, { x: 0.5, y: H + 0.105, z: 0.205, rx: -0.14, rz: 0.12, cast: false });
  for (let i = 0; i < 4; i++) add(g, rbox(0.24, 0.008, 0.3, 0.002), i % 2 ? ivory : mats.felt([PALETTE.navy, 0, PALETTE.oxblood][i] ?? PALETTE.green), { x: -0.42, y: H + 0.005 + i * 0.0085, z: 0.18, ry: Math.PI / 2 + (i - 1.5) * 0.09 });
  return { object: g, boxes: [{ x: 0, z: 0.31, w: W + 0.04, d: 0.62, h: H }], seats: [] };
}

/** The piano's stool: a velvet cushion on four turned legs. The sitter faces +Z, and comes to it from their left. */
export function pianoStool(mats: Materials): Prop {
  const g = new Group(), wood = mats.wood(PALETTE.walnut, 0.9), cover = mats.velvet(PALETTE.green), SEAT = 0.48;
  for (const x of [-1, 1]) for (const z of [-1, 1]) add(g, turned([[0, 0], [0.014, 0], [0.018, 0.012], [0.012, 0.03], [0.018, 0.1], [0.024, 0.2], [0.022, 0.28], [0.014, 0.32], [0.024, 0.336], [0.024, 0.4], [0, 0.4]], 14), wood, { x: x * 0.18, z: z * 0.12 });
  add(g, rbox(0.42, 0.05, 0.3, 0.008), wood, { y: 0.385 });
  add(g, pad(0.44, 0.085, 0.32, 0.034, 0.012), cover, { y: SEAT - 0.044 });
  add(g, piping(rim(0.44, 0.085, 0.32, 0.034, 1), true, 0.005), cover, { y: SEAT - 0.044, cast: false });
  return { object: g, boxes: [{ x: 0, z: 0, w: 0.44, d: 0.32, h: SEAT }], seats: [{ x: 0, y: SEAT, z: -0.01, tail: 1, width: 0.3, front: 0.17, arm: 0, open: 0.23, from: [0.72, 0] }] };
}
