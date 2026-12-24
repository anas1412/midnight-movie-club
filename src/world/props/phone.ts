import { CatmullRomCurve3, CylinderGeometry, ExtrudeGeometry, Group, Path, Shape, TubeGeometry, Vector3 } from 'three';
import { add, drawn, turned } from '../../render/geometry';
import type { Materials } from '../../render/materials/library';
import { PALETTE, type Prop } from '../prop';

/** A dial's finger wheel: a disc with ten holes three quarters of the way round. */
function wheel(r: number): ExtrudeGeometry {
  const s = new Shape();
  s.absarc(0, 0, r, 0, Math.PI * 2, false);
  for (let i = 0; i < 10; i++) {
    const a = 1.15 + i * 0.5, hole = new Path();
    hole.absarc(Math.cos(a) * r * 0.72, Math.sin(a) * r * 0.72, r * 0.165, 0, Math.PI * 2, true);
    s.holes.push(hole);
  }
  return new ExtrudeGeometry(s, { depth: 0.002, bevelEnabled: false, curveSegments: 10 });
}

/** A tripod table with a dial candlestick telephone: the receiver on its hook, a cloth cord down to the foot. */
export function phoneTable(mats: Materials): Prop {
  const g = new Group();
  const wood = mats.wood(PALETTE.mahogany, 0.9);
  // The column stands on three curved legs; the round top has a raised rim.
  add(g, turned([[0, 0.15], [0.02, 0.15], [0.034, 0.158], [0.044, 0.175], [0.046, 0.235], [0.036, 0.25], [0.024, 0.262], [0.03, 0.28], [0.052, 0.325], [0.05, 0.36], [0.028, 0.4], [0.02, 0.43], [0.027, 0.44], [0.027, 0.45], [0.019, 0.46], [0.024, 0.58], [0.029, 0.65], [0.04, 0.662], [0.04, 0.676], [0.1, 0.69], [0, 0.691]], 24), wood);
  add(g, turned([[0, 0.688], [0.24, 0.69], [0.282, 0.694], [0.296, 0.702], [0.3, 0.712], [0.296, 0.722], [0.287, 0.724], [0.281, 0.718], [0.276, 0.713], [0, 0.713]], 48), wood);
  for (let i = 0; i < 3; i++) {
    const a = Math.PI / 2 + (i * Math.PI * 2) / 3, x = Math.cos(a), z = Math.sin(a);
    const way = new CatmullRomCurve3([[0.03, 0.2], [0.09, 0.205], [0.15, 0.15], [0.19, 0.075], [0.225, 0.028], [0.268, 0.016]].map(([o, y]) => new Vector3(x * o, y, z * o)));
    add(g, drawn(way, new Vector3(-z, 0, x), (u, b) => (0.026 - 0.013 * u + 0.012 * Math.max(0, (u - 0.8) / 0.2)) * Math.sqrt(Math.max(0.0001, 1 - Math.max(0, (u - 0.9) / 0.1) ** 2)) * (1 - 0.22 * Math.abs(Math.cos(b))), 20, 10), wood);
  }

  const phone = new Group();
  phone.position.set(0.02, 0.713, 0.02);
  phone.rotation.y = 0.45;
  g.add(phone);
  const black = mats.bakelite, brass = mats.brass;
  // The foot swells forward to carry the dial; the stem rises to the mouthpiece on its fork.
  add(phone, turned([[0, 0], [0.072, 0], [0.076, 0.006], [0.075, 0.014], [0.068, 0.022], [0.056, 0.032], [0.036, 0.046], [0.022, 0.06], [0.017, 0.075], [0.016, 0.08], [0.0155, 0.205], [0.02, 0.21], [0.02, 0.219], [0.014, 0.224], [0.012, 0.25], [0, 0.252]], 32), black);
  add(phone, turned([[0.0225, 0], [0.0225, 0.005], [0.017, 0.007]], 24), brass, { y: 0.083, cast: false });
  const dial = new Group();
  dial.position.set(0, 0.042, 0.052);
  dial.rotation.x = -0.72;
  phone.add(dial);
  add(dial, new CylinderGeometry(0.041, 0.046, 0.026, 32), black, { z: -0.009, rx: Math.PI / 2 });
  add(dial, new CylinderGeometry(0.038, 0.038, 0.002, 32), mats.paper, { z: 0.005, rx: Math.PI / 2, cast: false });
  add(dial, wheel(0.036), black, { z: 0.0075, cast: false });
  add(dial, new CylinderGeometry(0.0125, 0.0125, 0.002, 20), mats.paper, { z: 0.0105, rx: Math.PI / 2, cast: false });
  add(dial, turned([[0.0125, 0], [0.0148, 0.001], [0.0148, 0.003], [0.0125, 0.0035]], 20), brass, { z: 0.0085, rx: Math.PI / 2, cast: false });
  add(dial, new CylinderGeometry(0.0022, 0.0022, 0.02, 6), brass, { x: 0.031, y: -0.017, z: 0.013, rz: 1.05, cast: false });

  // The transmitter: a flared cup on a round back, tipped up to whoever speaks.
  const cup = new Group();
  cup.position.set(0, 0.268, 0.004);
  cup.rotation.x = Math.PI / 2 - 0.3;
  phone.add(cup);
  add(cup, turned([[0, -0.024], [0.02, -0.022], [0.031, -0.014], [0.034, -0.002], [0.033, 0.006], [0.02, 0.01], [0.015, 0.015], [0.015, 0.024], [0.02, 0.036], [0.029, 0.048], [0.0315, 0.0505], [0.029, 0.051], [0.019, 0.039], [0.011, 0.028], [0, 0.026]], 28), black);
  add(cup, turned([[0.0345, -0.004], [0.036, -0.002], [0.036, 0.003], [0.0335, 0.005]], 28), brass, { cast: false });

  // The hook, out to the side, and the receiver hanging in it.
  const wire = (pts: number[][], r: number, seg: number): TubeGeometry => new TubeGeometry(new CatmullRomCurve3(pts.map(([x, y, z]) => new Vector3(x, y, z))), seg, r, 6);
  for (const s of [-1, 1]) add(phone, wire([[-0.012, 0.18, 0], [-0.03, 0.18, s * 0.006], [-0.042, 0.182, s * 0.017], [-0.06, 0.184, s * 0.017], [-0.068, 0.19, s * 0.016]], 0.0026, 12), brass, { cast: false });
  add(phone, turned([[0, 0], [0.024, 0.001], [0.027, 0.006], [0.026, 0.014], [0.018, 0.024], [0.0135, 0.04], [0.0125, 0.075], [0.0145, 0.105], [0.0175, 0.112], [0.0175, 0.119], [0.012, 0.123], [0.009, 0.134], [0, 0.136]], 24), black, { x: -0.052, y: 0.076, rz: 0.03 });
  add(phone, wire([[-0.056, 0.208, 0], [-0.062, 0.228, -0.008], [-0.085, 0.2, -0.03], [-0.098, 0.12, -0.042], [-0.105, 0.03, -0.046], [-0.1, 0.004, -0.05], [-0.07, 0.004, -0.075], [-0.03, 0.005, -0.082], [-0.01, 0.008, -0.068]], 0.0032, 40), mats.felt(PALETTE.soot), { cast: false });
  return { object: g, boxes: [{ x: 0, z: 0, w: 0.62, d: 0.62, h: 0.9 }], seats: [] };
}
