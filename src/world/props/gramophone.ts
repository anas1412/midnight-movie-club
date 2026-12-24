import { CatmullRomCurve3, CylinderGeometry, DoubleSide, Group, MeshStandardMaterial, RingGeometry, TorusGeometry, TubeGeometry, Vector3, type BufferGeometry, type Mesh } from 'three';
import { add, drawn, frame, mould, rbox, turned } from '../../render/geometry';
import type { Materials } from '../../render/materials/library';
import { PALETTE, type Prop } from '../prop';

export interface GramophoneProp extends Prop {
  record: Mesh;
}

/** How wide the horn is along its length: a long narrow throat, then the flare. */
const FLARE: [number, number][] = [[0, 0.017], [0.25, 0.026], [0.45, 0.042], [0.6, 0.064], [0.72, 0.096], [0.82, 0.142], [0.9, 0.2], [0.96, 0.262], [1, 0.325]];
const PETALS = 11;

/** A morning-glory horn: eleven panels, each a little hollow between two raised seams, and a scalloped mouth. */
function horn(): BufferGeometry {
  // Up behind the case and over, to open toward the room.
  const way = new CatmullRomCurve3([new Vector3(0, 1.0, -0.235), new Vector3(0, 1.1, -0.262), new Vector3(0, 1.22, -0.232), new Vector3(0, 1.33, -0.14), new Vector3(0, 1.41, -0.01), new Vector3(0, 1.455, 0.13)]);
  return drawn(way, new Vector3(1, 0, 0), (u, a) => {
    let i = 1;
    while (i < FLARE.length - 1 && FLARE[i][0] < u) i++;
    const f = (u - FLARE[i - 1][0]) / (FLARE[i][0] - FLARE[i - 1][0]), r = FLARE[i - 1][1] + (FLARE[i][1] - FLARE[i - 1][1]) * f;
    const p = Math.abs(Math.sin((a * PETALS) / 2)), open = Math.max(0, (u - 0.35) / 0.65);
    // Bellied between the seams, and further out in the middle of each petal at the mouth.
    return r * (1 + open * 0.05 * p + open ** 5 * 0.09 * p ** 1.4 - open * 0.018);
  }, 26, PETALS * 6);
}

/** A horn gramophone in a mahogany case, on a cabinet for its records. Faces +Z. */
export function gramophone(mats: Materials): GramophoneProp {
  const g = new Group();
  const cab = mats.wood(PALETTE.walnut, 0.8), box = mats.wood(PALETTE.mahogany, 0.9), brass = mats.brass, nickel = mats.iron;

  // The cabinet: on square tapered legs, two panelled doors with a brass knob each, a moulded top.
  for (const x of [-1, 1]) for (const z of [-1, 1]) add(g, new CylinderGeometry(0.03, 0.017, 0.2, 4, 1).rotateY(Math.PI / 4), cab, { x: x * 0.285, y: 0.1, z: z * 0.265 });
  add(g, rbox(0.64, 0.5, 0.6, 0.006), cab, { y: 0.45 });
  add(g, mould(0.64, 0.6, [[0, 0.19], [0.014, 0.196], [0.014, 0.222], [0.004, 0.232], [0, 0.24]]), cab, { cast: false });
  add(g, mould(0.64, 0.6, [[0, 0.68], [0.01, 0.688], [0.016, 0.7], [0.036, 0.706], [0.04, 0.716], [0.036, 0.73], [-0.32, 0.731]]), cab);
  for (const s of [-1, 1]) {
    add(g, rbox(0.292, 0.41, 0.014, 0.003), cab, { x: s * 0.15, y: 0.46, z: 0.302 });
    add(g, frame(0.19, 0.3, [[0.012, 0], [0.012, 0.006], [0.006, 0.01], [0, 0.004], [0, -0.004]]), cab, { x: s * 0.15, y: 0.46, z: 0.309, cast: false });
    add(g, rbox(0.176, 0.286, 0.006, 0.002), mats.wood(PALETTE.mahogany, 0.9), { x: s * 0.15, y: 0.46, z: 0.31, cast: false });
    add(g, turned([[0, 0], [0.006, 0], [0.005, 0.01], [0.012, 0.016], [0.012, 0.022], [0, 0.026]], 12), brass, { x: s * 0.022, y: 0.47, z: 0.309, rx: Math.PI / 2, cast: false });
  }

  // The case: a deep plinth, a column let into each corner, and a cornice under the lid board.
  const Y = 0.731, S = 0.4;
  add(g, rbox(S, 0.15, S, 0.004), box, { y: Y + 0.085 });
  add(g, mould(S, S, [[0.042, 0], [0.042, 0.02], [0.036, 0.026], [0.022, 0.03], [0.016, 0.04], [0, 0.046]]), box, { y: Y });
  add(g, mould(S, S, [[0, 0.128], [0.012, 0.136], [0.016, 0.146], [0.032, 0.151], [0.035, 0.16], [0.03, 0.17], [-0.2, 0.171]]), box, { y: Y });
  const column = turned([[0.016, 0.046], [0.016, 0.054], [0.011, 0.06], [0.012, 0.09], [0.011, 0.118], [0.016, 0.122], [0.016, 0.13]], 10);
  for (const x of [-1, 1]) for (const z of [-1, 1]) add(g, column, box, { x: x * S * 0.5, y: Y, z: z * S * 0.5, cast: false });
  add(g, rbox(0.1, 0.034, 0.003, 0.001), brass, { y: Y + 0.088, z: S / 2 + 0.001, cast: false });

  // The turntable, and a twelve-inch record on it.
  const top = Y + 0.171;
  add(g, new CylinderGeometry(0.153, 0.153, 0.014, 40), nickel, { y: top + 0.014, z: 0.02 });
  add(g, new CylinderGeometry(0.151, 0.151, 0.004, 40), mats.felt(PALETTE.green), { y: top + 0.022, z: 0.02, cast: false });
  const shellac = new MeshStandardMaterial({ color: 0x0c0a09, roughness: 0.3, metalness: 0.2, envMapIntensity: 5 });
  const record = add(g, turned([[0, 0.003], [0.05, 0.003], [0.053, 0.0018], [0.144, 0.0018], [0.147, 0.003], [0.15, 0.0015], [0.15, 0], [0, 0]].reverse() as [number, number][], 56), shellac, { y: top + 0.024, z: 0.02 });
  record.userData.dynamic = true;
  // Its bands of grooves, and a label with gilt rings; the bar across it shows it turning.
  for (const r of [0.066, 0.083, 0.1, 0.117, 0.134]) add(record, new RingGeometry(r, r + 0.0011, 56).rotateX(-Math.PI / 2), nickel, { y: 0.0021, cast: false });
  add(record, new CylinderGeometry(0.047, 0.047, 0.001, 32), mats.felt(PALETTE.oxblood), { y: 0.0034, cast: false });
  add(record, new RingGeometry(0.04, 0.0415, 32).rotateX(-Math.PI / 2), brass, { y: 0.0041, cast: false });
  add(record, rbox(0.05, 0.0006, 0.005, 0.0002), brass, { y: 0.0041, z: -0.02, cast: false });
  add(record, rbox(0.032, 0.0006, 0.003, 0.0002), brass, { y: 0.0041, z: 0.021, cast: false });
  add(g, turned([[0, 0], [0.0035, 0], [0.0035, 0.012], [0, 0.015]], 8), nickel, { y: top + 0.026, z: 0.02, cast: false });

  // The back bracket carries the horn's elbow; the tone arm swings under it, its sound box on the record.
  const pipe = (pts: number[][], r: number, seg = 14): BufferGeometry => new TubeGeometry(new CatmullRomCurve3(pts.map(([x, y, z]) => new Vector3(x, y, z))), seg, r, 10);
  add(g, rbox(0.075, 0.13, 0.02, 0.006), brass, { y: Y + 0.095, z: -S / 2 - 0.012 });
  add(g, pipe([[0, Y + 0.1, -S / 2 - 0.02], [0, Y + 0.17, -S / 2 - 0.062], [0, Y + 0.235, -S / 2 - 0.05]], 0.013), brass);
  add(g, turned([[0.024, 0], [0.028, 0.004], [0.028, 0.016], [0.021, 0.02], [0.021, 0.05], [0.026, 0.054], [0.026, 0.062], [0.016, 0.066]], 16), brass, { y: 0.948, z: -0.235 });
  add(g, pipe([[0, 0.965, -0.235], [0.03, 0.972, -0.2], [0.082, 0.97, -0.12], [0.1, 0.962, -0.05], [0.098, 0.95, -0.02]], 0.0115, 18), brass);
  const sound = new Group();
  sound.position.set(0.098, top + 0.055, -0.004);
  sound.rotation.set(0.35, 0.2, 0);
  g.add(sound);
  add(sound, new CylinderGeometry(0.029, 0.029, 0.012, 24), nickel, { rx: Math.PI / 2 });
  add(sound, new TorusGeometry(0.027, 0.0035, 6, 24), brass, { z: 0.007, cast: false });
  add(sound, new CylinderGeometry(0.0013, 0.0008, 0.03, 5), nickel, { y: -0.036, z: 0.006, cast: false });

  const metal = (brass as MeshStandardMaterial).clone();
  metal.side = DoubleSide;
  add(g, horn(), metal);

  // The crank, bent down to a turned handle.
  add(g, new CylinderGeometry(0.014, 0.014, 0.006, 16), brass, { x: S / 2 + 0.003, y: Y + 0.09, z: 0.04, rz: Math.PI / 2, cast: false });
  add(g, pipe([[S / 2, Y + 0.09, 0.04], [S / 2 + 0.07, Y + 0.09, 0.04], [S / 2 + 0.082, Y + 0.084, 0.045], [S / 2 + 0.084, Y + 0.05, 0.075], [S / 2 + 0.09, Y + 0.03, 0.092]], 0.0052, 16), nickel);
  add(g, turned([[0, 0], [0.009, 0.002], [0.013, 0.02], [0.01, 0.044], [0.012, 0.052], [0, 0.056]], 12), box, { x: S / 2 + 0.086, y: Y + 0.03, z: 0.092, rz: -Math.PI / 2 });

  return { object: g, boxes: [{ x: 0, z: 0, w: 0.76, d: 0.76, h: 1.75 }], seats: [], record };
}
