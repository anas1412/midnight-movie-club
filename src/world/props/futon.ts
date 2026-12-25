import { ExtrudeGeometry, Group, Shape, Vector3 } from 'three';
import { add, turned, worldUV } from '../../render/geometry';
import type { Materials } from '../../render/materials/library';
import { buttoned, buttons, facing, horseshoe, nails, onShell, outline, pad, piping, plan, rim, rolled, shell, stud } from '../../render/upholstery';
import { PALETTE, type Prop } from '../prop';

/** Metres of hide to a repeat of its grain. */
const HIDE = 0.17;

/** Turned bun feet, on brass castor cups. */
const FOOT: [number, number][] = [[0, 0], [0.024, 0], [0.026, 0.022], [0.032, 0.026], [0.043, 0.05], [0.044, 0.07], [0.034, 0.092], [0.028, 0.1], [0.04, 0.115], [0.042, 0.13]];

/**
 * A two-seat Chesterfield in oxblood hide: arms and back rolled over at one height and buttoned deep in
 * diamonds, two loose cushions, brass nails round the fronts, turned feet. Faces +Z.
 */
export function futon(mats: Materials): Prop {
  const g = new Group();
  const hide = mats.leather(0x6b1d17), wood = mats.wood(PALETTE.mahogany, 0.8), brass = mats.brass;
  const FRONT = 0.44, BACK = -0.27, HALF = 0.885, CORNER = 0.13, FOOT_Y = 0.13, ACROSS = 0.19, UP = 0.125, FROM = 0.2;
  const line = plan(horseshoe(HALF, FRONT, BACK, CORNER), ACROSS / 8), length = line[line.length - 1].s;
  const roll = rolled(0.3, 0.745, FOOT_Y, 0.082, 0.02, UP / 6), section = (): typeof roll.points => roll.points;
  const deep = buttoned(ACROSS, UP, FROM, 4, 0.026);
  // The stuffing dies away toward the ends of the arms, whose facings are flat, and past the roll.
  const ease = (s: number): number => Math.min(1, s / 0.05, (length - s) / 0.05);
  const press = (s: number, t: number): number => deep(s, t) * ease(s) * Math.max(0, Math.min(1, (roll.inside + 0.16 - t) / 0.08));
  add(g, shell(line, section, press, HIDE), hide);
  for (const [s, t] of buttons(ACROSS, UP, FROM, 4, length)) { const p = onShell(line, section, s, t); stud(g, hide, p.at, p.face, 0.013, 0.55); }

  // The front of each arm: a flat facing in the shape of the roll, corded, with nails round it.
  for (const side of [1, -1] as const) {
    add(g, facing(roll.points, side, HIDE), hide, { x: side * HALF, z: FRONT, cast: false });
    const edge = roll.points.map(([o, y]) => new Vector3(side * (HALF + o), y, FRONT));
    add(g, piping(edge), hide, { cast: false });
    const mid = new Vector3(side * (HALF + 0.09), 0.5, FRONT), inset = roll.points.filter((_, i) => i % 2 === 0).map(([o, y]) => new Vector3(side * (HALF + o), y, FRONT).lerp(mid, 0.001));
    nails(g, brass, inset.map((p) => { const d = new Vector3(side * (HALF + 0.102), Math.max(0.2, Math.min(0.663, p.y)), FRONT).sub(p); return p.clone().addScaledVector(d, Math.min(1, 0.019 / d.length())); }), new Vector3(0, 0, 1), 0.032);
  }

  // The front rail under the cushions, its ends behind the arms' facings.
  add(g, pad(HALF * 2 + 0.08, 0.15, 0.1, 0.03, 0.006, undefined, HIDE), hide, { y: 0.215, z: FRONT - 0.052 });
  nails(g, brass, [new Vector3(-HALF + 0.03, 0.155, FRONT + 0.001), new Vector3(HALF - 0.03, 0.155, FRONT + 0.001)], new Vector3(0, 0, 1), 0.032);
  // The frame it all stands on, in the sofa's own outline: it closes the underside, and shows as a thin line under the hide.
  const hem = roll.points[roll.points.length - 1][0], base = new Shape();
  outline(line, hem - 0.016).forEach(([x, z], i) => { const y = -Math.min(z, FRONT - 0.016); if (i) base.lineTo(x, y); else base.moveTo(x, y); });
  base.closePath();
  add(g, worldUV(new ExtrudeGeometry(base, { depth: 0.045, bevelEnabled: false }).rotateX(-Math.PI / 2)), wood, { y: FOOT_Y - 0.012 });
  // Nails along the foot of the hide, all the way round the outside.
  for (const p of plan(outline(line, hem), 0.032)) if (p.z < FRONT - 0.01) stud(g, brass, new Vector3(p.x, 0.155, p.z), new Vector3(p.nx, 0, p.nz), 0.0075);
  // The feet: in front under the middle of each arm, behind in from the round of the corner.
  const foot = turned(FOOT, 16), broad = Math.max(...FOOT.map(([r]) => r)), inset = (CORNER + hem - broad - 0.03) * Math.SQRT1_2;
  for (const s of [-1, 1]) {
    add(g, foot, wood, { x: s * (HALF + hem / 2), z: FRONT - broad - 0.025 });
    add(g, foot, wood, { x: s * (HALF - CORNER + inset), z: BACK + CORNER - inset });
  }

  // Two cushions, crowned and corded, so the seam between them reads as two places.
  const w = 0.868, h = 0.15, d = 0.7, r = 0.04;
  for (const x of [-0.44, 0.44]) {
    add(g, pad(w, h, d, r, 0.02, undefined, HIDE), hide, { x, y: 0.348, z: 0.108 });
    for (const up of [1, -1] as const) add(g, piping(rim(w, h, d, r, up), true, 0.006, 0.05), hide, { x, y: 0.348, z: 0.108, cast: false });
  }
  // One velvet pillow in the middle, clear of both sitters, whose tails go to the outside: full in the middle, thin at the corners.
  add(g, pad(0.42, 0.42, 0.17, 0.004, 0, (p) => {
    const u = p.x / 0.21, v = p.y / 0.21;
    p.z *= 0.06 + 0.94 * Math.max(0, (1 - u * u) * (1 - v * v)) ** 0.42;
    p.x *= 1 - 0.09 * (1 - v * v); p.y *= 1 - 0.09 * (1 - u * u);
  }, 1, [0.03, 0.03, 0.5]), mats.velvet(PALETTE.mustard), { x: 0, y: 0.6, z: -0.13, rx: -0.4, rz: 0.1 });
  return {
    object: g,
    boxes: [{ x: 0, z: 0, w: 2.16, d: 1.0, h: 0.78 }],
    seats: [{ x: -0.5, y: 0.43, z: -0.02, tail: -1, width: 0.36, front: 0.47, arm: 0.17, leather: true }, { x: 0.5, y: 0.43, z: -0.02, tail: 1, width: 0.36, front: 0.47, arm: 0.17, leather: true }],
  };
}
