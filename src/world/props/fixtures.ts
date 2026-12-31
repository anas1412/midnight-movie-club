import { type BufferGeometry, CatmullRomCurve3, CircleGeometry, CylinderGeometry, ExtrudeGeometry, Group, MeshStandardMaterial, Path, PlaneGeometry, Shape, TorusGeometry, TubeGeometry, Vector3, type Mesh, type Texture } from 'three';
import { loadPhotos } from '../../render/photos';
import { add, drape, mould, rbox, turned, worldUV } from '../../render/geometry';
import type { Materials } from '../../render/materials/library';
import { mergeStatic } from '../../render/merge';
import { CINEMA_WINDOW, DOOR, DOORWAY } from '../layout';
import { PALETTE } from '../prop';
import { streetView } from '../street/window';

export interface FrontDoor {
  object: Group;
  outside: Group;
  setOpen(t: number): void;
}

export const SWING = 2.6;

function raised(w: number, h: number, rise: number, slope: number): BufferGeometry {
  const a = w / 2 - slope, b = h / 2 - slope, face = new Shape().moveTo(-a, -b).lineTo(a, -b).lineTo(a, b).lineTo(-a, b).lineTo(-a, -b);
  return worldUV(new ExtrudeGeometry(face, { depth: 0.001, bevelEnabled: true, bevelSize: slope, bevelThickness: rise, bevelSegments: 1 }).translate(0, 0, -0.0015));
}

export function frontDoor(mats: Materials): FrontDoor {
  const g = new Group();
  const frame = mats.wood(PALETTE.walnut), leaf = mats.wood(PALETTE.mahogany, 0.8);
  const W = DOOR.w, H = DOOR.h, T = 0.045, depth = DOORWAY.depth;
  for (const s of [-1, 1]) add(g, rbox(0.13, H + 0.1, 0.07, 0.015), frame, { x: s * (W / 2 + 0.065), y: (H + 0.1) / 2, z: 0.035 });
  add(g, rbox(W + 0.34, 0.15, 0.085, 0.015), frame, { y: H + 0.075, z: 0.0425 });
  add(g, rbox(W + 0.44, 0.04, 0.11, 0.012), frame, { y: H + 0.17, z: 0.055 });
  const lining = W + 0.05, STOP = 0.014, shut = -0.0125 - T;
  const slope = (length: number): BufferGeometry => new ExtrudeGeometry(new Shape().moveTo(0, 0).lineTo(STOP, 0).lineTo(0, STOP).lineTo(0, 0), { depth: length, bevelEnabled: false });
  for (const s of [-1, 1]) {
    add(g, rbox(0.03, H + 0.03, depth, 0.004), frame, { x: s * (W / 2 + 0.015), y: (H + 0.03) / 2, z: -depth / 2 });
    const jamb = slope(H).rotateX(s > 0 ? Math.PI / 2 : -Math.PI / 2);
    add(g, worldUV(s > 0 ? jamb.rotateZ(Math.PI) : jamb), frame, { x: s * W / 2, z: shut });
  }
  add(g, rbox(lining + 0.01, 0.03, depth, 0.004), frame, { y: H + 0.015, z: -depth / 2 });
  add(g, worldUV(slope(W).rotateZ(-Math.PI / 2).rotateY(Math.PI / 2)), frame, { x: -W / 2, y: H, z: shut });
  add(g, rbox(lining, 0.02, depth + 0.03, 0.006), frame, { y: 0.01, z: -depth / 2 + 0.015 });

  const hinge = new Group();
  hinge.position.set(W / 2, 0, -0.0125);
  hinge.userData.dynamic = true;
  g.add(hinge);
  const FOOT = 0.022, tall = H - 0.002 - FOOT, middle = FOOT + tall / 2;
  add(hinge, rbox(W - 0.004, tall, T / 2, 0.003), leaf, { x: -W / 2, y: middle, z: -T / 4 });
  const paint = mats.wood(0x16342a, 0.95);
  add(hinge, rbox(W - 0.004, tall, T / 2, 0.003), paint, { x: -W / 2, y: middle, z: -T * 0.75 });
  for (const s of [-1, 1]) for (const [y, h] of [[1.84, 0.28], [1.34, 0.56], [0.5, 0.62]] as const) {
    add(hinge, raised(0.36, h, 0.009, 0.012), paint, { x: -W / 2 + s * 0.2, y, z: -T, ry: Math.PI });
    add(hinge, raised(0.3, h - 0.06, 0.019, 0.026), paint, { x: -W / 2 + s * 0.2, y, z: -T, ry: Math.PI });
  }
  add(hinge, raised(0.27, 0.08, 0.008, 0.008), mats.brass, { x: -W / 2, y: 0.925, z: -T, ry: Math.PI });
  add(hinge, raised(0.2, 0.04, 0.013, 0.01), mats.brass, { x: -W / 2, y: 0.925, z: -T, ry: Math.PI });
  add(hinge, turned([[0, 0], [0.032, 0], [0.034, 0.008], [0.018, 0.02], [0, 0.026]], 20), mats.brass, { x: -W / 2, y: 1.72, z: -T, rx: -Math.PI / 2 });
  add(hinge, new TorusGeometry(0.046, 0.0075, 10, 28), mats.brass, { x: -W / 2, y: 1.672, z: -T - 0.02 });
  for (const [y, h] of [[1.5, 0.86], [0.56, 0.72]] as const) for (const s of [-1, 1]) {
    add(hinge, raised(0.34, h, 0.015, 0.014), leaf, { x: -W / 2 + s * 0.205, y });
    add(hinge, raised(0.26, h - 0.08, 0.025, 0.026), leaf, { x: -W / 2 + s * 0.205, y });
  }
  const KNOB_X = -W + 0.055;
  for (const side of [1, -1]) {
    const z = side > 0 ? 0 : -T;
    add(hinge, rbox(0.05, 0.2, 0.008, 0.003), mats.brass, { x: KNOB_X, y: 1.02, z: z + side * 0.003 });
    add(hinge, turned([[0, 0], [0.014, 0], [0.012, 0.03], [0.03, 0.045], [0.032, 0.065], [0, 0.075]], 16), mats.brass, { x: KNOB_X, y: 1.04, z: z + side * 0.006, rx: side * Math.PI / 2 });
  }
  for (const y of [0.25, H - 0.25]) add(hinge, rbox(0.012, 0.1, 0.03, 0.002), mats.brass, { x: -0.004, y, z: -T / 2 });

  const outside = new Group();
  outside.position.set(-W / 2, 0, -T - 0.012);
  outside.rotation.y = Math.PI;
  hinge.add(outside);
  mergeStatic(g);
  return {
    object: g,
    outside,
    setOpen(t) {
      hinge.rotation.y = SWING * Math.min(1, Math.max(0, t));
    },
  };
}

export function nightWindow(mats: Materials, street: Texture): Group {
  const g = new Group();
  const frame = mats.wood(PALETTE.cream, 0.3);
  const { w: W, h: H } = CINEMA_WINDOW;
  add(g, new PlaneGeometry(W, H), streetView(street), { z: 0.004, cast: false, receive: false });
  for (const s of [-1, 1]) {
    add(g, rbox(0.09, H + 0.18, 0.08, 0.012), frame, { x: s * (W / 2 + 0.045), z: 0.04 });
    add(g, rbox(W + 0.18, 0.09, 0.08, 0.012), frame, { y: s * (H / 2 + 0.045), z: 0.04 });
  }
  add(g, rbox(W, 0.05, 0.05, 0.008), frame, { z: 0.045 });
  for (const x of [-W / 6, W / 6]) add(g, rbox(0.03, H, 0.035, 0.006), frame, { x, z: 0.04 });
  for (const y of [-H / 4, H / 4]) add(g, rbox(W, 0.03, 0.035, 0.006), frame, { y, z: 0.04 });
  add(g, rbox(W + 0.34, 0.05, 0.2, 0.012), frame, { y: -H / 2 - 0.11, z: 0.09 });

  const SILL_FRONT = 0.09 + 0.2 / 2, FOLDS = 0.05, HANG = SILL_FRONT + FOLDS / 2 + 0.03;
  const cloth = mats.velvet(PALETTE.green);
  add(g, new CylinderGeometry(0.016, 0.016, W + 0.9, 10), mats.brass, { y: H / 2 + 0.24, z: HANG, rz: Math.PI / 2 });
  for (const s of [-1, 1]) {
    add(g, rbox(0.02, 0.02, HANG, 0.004), mats.brass, { x: s * (W / 2 + 0.4), y: H / 2 + 0.24, z: HANG / 2 });
    add(g, drape(0.5, H + 0.75, 5, FOLDS), cloth, { x: s * (W / 2 + 0.14), y: H / 2 + 0.23, z: HANG });
    add(g, turned([[0, 0], [0.03, 0.01], [0.036, 0.04], [0.02, 0.07], [0, 0.075]], 12), mats.brass, { x: s * (W / 2 + 0.47), y: H / 2 + 0.24, z: HANG, rz: s * -Math.PI / 2 });
  }
  return g;
}

export const PAINTINGS = {
  starrynight: { aspect: 1.2636 }, nightwatch: { aspect: 1.2296 }, wave: { aspect: 1.4866 },
  pearl: { aspect: 0.8445 }, scream: { aspect: 0.8055 }, kiss: { aspect: 0.9961 },
  monalisa: { aspect: 0.6711 }, venus: { aspect: 1.592 }, gothic: { aspect: 0.8289 },
  cards: { aspect: 1.2561, size: 0.78 },
} as const;
export type Painting = keyof typeof PAINTINGS;
export type PaintingImages = Record<Painting, Texture>;
const CANVAS = 0.3, MOULD = 0.055;

export function loadPaintings(base: string): Promise<PaintingImages> {
  return loadPhotos(base, Object.fromEntries((Object.keys(PAINTINGS) as Painting[]).map((name) => [name, `paintings/${name}.jpg`])) as Record<Painting, string>);
}

function canvasSize(which: Painting): { w: number; h: number } {
  const it: { aspect: number; size?: number } = PAINTINGS[which], a = it.aspect;
  if (it.size) return { w: it.size * a, h: it.size };
  return { w: Math.sqrt(CANVAS * a), h: Math.sqrt(CANVAS / a) };
}

export function framed(which: Painting): { w: number; h: number } {
  const { w, h } = canvasSize(which);
  return { w: w + 2 * MOULD, h: h + 2 * MOULD };
}

export function painting(mats: Materials, images: PaintingImages, which: Painting, gilt: boolean): Group {
  const g = new Group();
  const { w: W, h: H } = canvasSize(which), t = MOULD;
  const mould = gilt ? mats.brass : mats.wood(PALETTE.walnut, 0.9);
  for (const s of [-1, 1]) {
    add(g, rbox(t, H + t * 2, 0.04, 0.012), mould, { x: s * (W / 2 + t / 2), z: 0.02 });
    add(g, rbox(W, t, 0.04, 0.012), mould, { y: s * (H / 2 + t / 2), z: 0.02 });
  }
  add(g, new PlaneGeometry(W, H), new MeshStandardMaterial({ map: images[which], roughness: 0.45 }), { z: 0.012, cast: false });
  return g;
}

export interface ProjectorProp {
  object: Group;
  lens: [number, number, number];
  run(level: number, dt: number): void;
}

function reelSide(r: number): ExtrudeGeometry {
  const s = new Shape();
  s.absarc(0, 0, r, 0, Math.PI * 2, false);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2, hole = new Path();
    hole.absarc(Math.cos(a) * r * 0.6, Math.sin(a) * r * 0.6, r * 0.235, 0, Math.PI * 2, true);
    s.holes.push(hole);
  }
  return new ExtrudeGeometry(s, { depth: 0.0025, bevelEnabled: false, curveSegments: 14 });
}

export function projector(mats: Materials): ProjectorProp {
  const g = new Group();
  const wood = mats.wood(PALETTE.walnut, 0.8), brass = mats.brass, black = mats.bakelite;
  const nickel = new MeshStandardMaterial({ color: 0x9a948a, metalness: 1, roughness: 0.38, envMapIntensity: 3 });
  add(g, rbox(0.86, 0.028, 0.5, 0.01), wood, { y: 0.006, z: 0.25 });
  add(g, mould(0.8, 0.44, [[-0.01, -0.05], [0.004, -0.044], [0.008, -0.026], [0.02, -0.018], [0.024, -0.008]]), wood, { z: 0.225 });
  const s = new Shape();
  s.moveTo(0, -0.01); s.lineTo(0.38, -0.01); s.lineTo(0.38, -0.045); s.bezierCurveTo(0.3, -0.05, 0.3, -0.12, 0.21, -0.12); s.bezierCurveTo(0.13, -0.12, 0.14, -0.27, 0.04, -0.29); s.lineTo(0, -0.31); s.closePath();
  for (const x of [-0.3, 0.3]) add(g, worldUV(new ExtrudeGeometry(s, { depth: 0.036, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.004, bevelSegments: 1, curveSegments: 8 }).translate(0, 0, -0.018).rotateY(-Math.PI / 2)), wood, { x });

  add(g, rbox(0.3, 0.045, 0.4, 0.014), black, { y: 0.045, z: 0.25 });
  for (const x of [-0.12, 0.12]) for (const z of [0.09, 0.41]) add(g, new CylinderGeometry(0.014, 0.017, 0.012, 14), nickel, { x, y: 0.022, z, cast: false });
  add(g, rbox(0.085, 0.27, 0.27, 0.022), black, { x: 0.055, y: 0.2, z: 0.24 });
  add(g, rbox(0.006, 0.21, 0.21, 0.003), nickel, { x: 0.099, y: 0.2, z: 0.24, cast: false });
  for (const [y, z] of [[0.265, 0.175], [0.265, 0.305], [0.13, 0.305], [0.2, 0.155]]) {
    add(g, new CylinderGeometry(0.018, 0.018, 0.022, 16), brass, { x: 0.112, y, z, rz: Math.PI / 2, cast: false });
    add(g, new CylinderGeometry(0.006, 0.006, 0.008, 8), black, { x: 0.126, y, z, rz: Math.PI / 2, cast: false });
  }

  const drum = turned([[0, 0.06], [0.082, 0.06], [0.086, 0.068], [0.086, 0.255], [0.078, 0.268], [0.052, 0.276], [0.05, 0.3], [0.07, 0.306], [0.074, 0.318], [0.04, 0.336], [0, 0.34]], 28);
  add(g, drum, black, { x: -0.06, z: 0.2 });
  for (let i = 0; i < 6; i++) add(g, turned([[0.086, 0], [0.095, 0.003], [0.095, 0.006], [0.086, 0.009]], 28), black, { x: -0.06, y: 0.095 + i * 0.024, z: 0.2, cast: false });
  add(g, turned([[0.0865, 0.066], [0.09, 0.069], [0.09, 0.076], [0.0865, 0.079]], 28), nickel, { x: -0.06, z: 0.2, cast: false });
  add(g, rbox(0.1, 0.09, 0.1, 0.01), black, { x: -0.03, y: 0.17, z: 0.31 });

  add(g, turned([[0.038, 0], [0.05, 0], [0.05, 0.02], [0.043, 0.024], [0.043, 0.07], [0.047, 0.074], [0.047, 0.082], [0.044, 0.086], [0.047, 0.09], [0.047, 0.098], [0.044, 0.102], [0.044, 0.14], [0.056, 0.15], [0.058, 0.192], [0.052, 0.196], [0.05, 0.17]], 28), brass, { y: 0.17, z: 0.358, rx: Math.PI / 2 });
  const lensMat = mats.glow(0xfff1d6, 0);
  add(g, new CircleGeometry(0.05, 24), lensMat, { y: 0.17, z: 0.535, cast: false, receive: false });
  add(g, new CylinderGeometry(0.007, 0.007, 0.03, 10), nickel, { x: 0.055, y: 0.17, z: 0.45, rz: Math.PI / 2, cast: false });

  const REELS = [[0.52, 0.4, 0.105], [0.42, 0.055, 0.08]];
  const reels: Mesh[] = [];
  for (const [y, z, film] of REELS) {
    const from = new Vector3(0.06, 0.31, z > 0.2 ? 0.31 : 0.16), to = new Vector3(0.06, y, z), mid = from.clone().add(to).multiplyScalar(0.5), arm = add(g, rbox(0.018, from.distanceTo(to) + 0.03, 0.026, 0.006), black);
    arm.position.copy(mid);
    arm.rotation.x = Math.atan2(to.z - from.z, to.y - from.y);
    add(g, new CylinderGeometry(0.009, 0.009, 0.1, 10), nickel, { x: 0.105, y, z, rz: Math.PI / 2, cast: false });
    const reel = add(g, new CylinderGeometry(film, film, 0.017, 36), black, { x: 0.13, y, z, ry: Math.PI / 2 });
    reel.geometry.rotateX(Math.PI / 2);
    reel.userData.dynamic = true;
    for (const side of [-1, 1]) add(reel, reelSide(0.132), nickel, { z: side * 0.0105 - 0.00125 });
    add(reel, new CylinderGeometry(0.02, 0.02, 0.03, 14), brass, { rx: Math.PI / 2, cast: false });
    reels.push(reel);
  }
  const film = (pts: [number, number][]): void => { add(g, new TubeGeometry(new CatmullRomCurve3(pts.map(([y, z]) => new Vector3(0, y, z))), 14, 0.008, 4).scale(0.5, 1, 1).translate(0.116, 0, 0), black, { cast: false }); };
  film([[0.45, 0.32], [0.35, 0.29], [0.284, 0.305], [0.2, 0.335], [0.12, 0.325]]);
  film([[0.115, 0.3], [0.13, 0.2], [0.2, 0.138], [0.3, 0.08], [0.36, 0.07]]);

  return {
    object: g,
    lens: [0, 0.17, 0.56],
    run(level, dt) {
      lensMat.color.setRGB(1, 0.94, 0.82).multiplyScalar(8 * level);
      reels.forEach((r, i) => (r.rotation.x += dt * level * (i ? 5 : -5)));
    },
  };
}
