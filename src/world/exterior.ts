import {
  BoxGeometry, ConeGeometry, CylinderGeometry, ExtrudeGeometry, Group, IcosahedronGeometry, MeshBasicMaterial, MeshStandardMaterial, Path, PlaneGeometry,
  Shape, SphereGeometry, SpotLight, type BufferGeometry, type Material, type PointLight, Vector3,
} from 'three';
import { seeded } from '../core/math';
import { add, rbox, turned, worldUV } from '../render/geometry';
import { markNoSolid } from '../render/layers';
import type { BakeLight } from '../render/lightmap';
import type { Materials } from '../render/materials/library';
import { mergeStatic } from '../render/merge';
import { CINEMA_WINDOW, DOORWAY, FACADE, WALL } from './layout';
import { block, canvasTexture, chimney, hipRoof, neighbours, paintInside, type House, type Inside } from './street/houses';
import { bareTree } from './street/trees';
import { GROUND, halos, LAMP_HEIGHT, lampLights, lamplit, LAMPS, sky, wet } from './street/weather';

/** The room's inside face of the door wall, and the street face of the brick front laid against it. */
const INNER = 4, BACK = INNER + WALL, FRONT = BACK + FACADE;
/** The house: its width either side of the door, the height of its eaves and of the roof over them, and how far back it goes. */
const HALF = 5.3, EAVES = 6.6, RISE = 2.9, DEPTH = 4.3, SIDE = 0.3;
/** The garden: its front wall, where the pavement starts, and its two sides. The left one runs along the side street. */
const GATE_Z = 11.2, LEFT = -7.9, RIGHT = 7.6, FAR_BACK = -15;
/** The two roads, between their kerbs. */
const ROAD = { z0: 13.4, z1: 20.2 }, SIDE_ROAD = { x0: -16.3, x1: -9.8 };
/** How far off the ground goes: past here there is only fog. */
const END = 75;

/** Where the street's things stand, for the camera to frame. */
export const STREET = {
  /** The name plate's middle, on the wall left of the door; and the line on it a guest's name is written on. */
  plate: { x: -1.3, y: 1.42, z: FRONT },
  nameLine: { x: -1.3, y: 1.28, z: FRONT + 0.02, w: 0.5, h: 0.11 },
  /** The door's knob, by which the way in is offered. */
  knob: { x: 0.4, y: 1.04, z: BACK },
  front: FRONT,
  ground: GROUND,
  /** The garden gate, out on the pavement. */
  gate: { x: 0, z: GATE_Z },
};

export interface Exterior {
  group: Group;
  /** The house and its garden, seen close; and the streets and the houses along them, seen from further off. Each is baked at its own fineness. */
  near: Group;
  far: Group;
  show(shown: boolean): void;
  /** Writes a guest's name on the plate by the door, with the writing mark after `caret` letters (-1 for none). */
  writeName(name: string, caret: number): void;
  /** The street lamps and the lit windows as lights, put in the scene: for the bake only. */
  attachLamps(): BakeLight[];
}

interface Rect { x0: number; x1: number; y0: number; y1: number }

/** The parts of a wall left once `holes` are cut out of it: strips between the holes' edges, each split round the holes in it. */
export function wallPieces(wall: Rect, holes: Rect[]): Rect[] {
  const xs = [...new Set([wall.x0, wall.x1, ...holes.flatMap((h) => [h.x0, h.x1])])].filter((x) => x >= wall.x0 && x <= wall.x1).sort((a, b) => a - b);
  const out: Rect[] = [];
  for (let i = 0; i + 1 < xs.length; i++) {
    const x0 = xs[i], x1 = xs[i + 1], mid = (x0 + x1) / 2;
    const cuts = holes.filter((h) => h.x0 < mid && h.x1 > mid).sort((a, b) => a.y0 - b.y0);
    let y = wall.y0;
    for (const h of cuts) {
      if (h.y0 > y) out.push({ x0, x1, y0: y, y1: h.y0 });
      y = Math.max(y, h.y1);
    }
    if (y < wall.y1) out.push({ x0, x1, y0: y, y1: wall.y1 });
  }
  return out;
}

/**
 * The house name on enamel, and under it the guest's own, in the same gilt letters over a ruled line.
 * It is painted on the plate, not laid over the picture, so it has the plate's light and lies as the
 * plate does. `caret` is how many letters stand before the writing mark; -1 for none.
 */
function paintNamePlate(c: HTMLCanvasElement, name: string, caret: number): void {
  c.width = 768; c.height = 640;
  const g = c.getContext('2d')!;
  const enamel = g.createLinearGradient(0, 0, 0, 640);
  enamel.addColorStop(0, '#173a2c'); enamel.addColorStop(1, '#0c2219');
  g.fillStyle = '#b8923f'; g.fillRect(0, 0, 768, 640);
  g.fillStyle = enamel; g.fillRect(14, 14, 740, 612);
  g.strokeStyle = '#d9b25a'; g.lineWidth = 4; g.strokeRect(34, 34, 700, 572);
  g.lineWidth = 1.5; g.strokeRect(46, 46, 676, 548);
  g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  const letters = (text: string, y: number, font: string, spacing: string): void => {
    g.font = font;
    (g as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = spacing;
    g.fillStyle = '#05100b'; g.fillText(text, 384 + 2, y + 3);
    g.fillStyle = '#e2bd62'; g.fillText(text, 384, y);
  };
  letters('MIDNIGHT', 178, '700 100px Georgia, serif', '8px');
  letters('MOVIE CLUB', 286, '700 80px Georgia, serif', '6px');
  g.strokeStyle = '#d9b25a'; g.lineWidth = 2;
  g.beginPath(); g.moveTo(200, 330); g.lineTo(568, 330); g.stroke();
  g.fillStyle = '#d9b25a'; g.beginPath(); g.moveTo(384, 322); g.lineTo(392, 330); g.lineTo(384, 338); g.lineTo(376, 330); g.fill();
  letters('Type your name here', 392, 'italic 400 40px Georgia, serif', '1px');
  // The name stands clear of the line, tails of its letters and all; a long one is written smaller to keep to it.
  const LINE = 546, BASE = 520, WIDE = 540;
  g.lineWidth = 2.5; g.beginPath(); g.moveTo(384 - WIDE / 2, LINE); g.lineTo(384 + WIDE / 2, LINE); g.stroke();
  const font = (size: number): string => `700 ${size}px Georgia, serif`;
  (g as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = '2px';
  g.font = font(80);
  const size = Math.min(80, (80 * (WIDE - 20)) / Math.max(1, g.measureText(name).width));
  letters(name, BASE, font(size), '2px');
  if (caret >= 0) {
    const all = g.measureText(name).width, before = g.measureText([...name].slice(0, caret).join('')).width;
    g.fillStyle = '#e2bd62'; g.fillRect(384 - all / 2 + before, BASE - 58, 4, 68);
  }
}

/** A clipped ball of box or a shrub let grow: a round lump, uneven by `rough`. */
function bush(rough: number, seed: number): BufferGeometry {
  const g = new IcosahedronGeometry(1, 5), p = g.getAttribute('position'), r = seeded(seed);
  const waves = Array.from({ length: 7 }, () => [r() * 5 + 2, r() * 5 + 2, r() * 5 + 2, r() * 6.283]);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const k = 1 + rough * waves.reduce((s, [a, b, c, d]) => s + Math.sin(x * a + y * b + z * c + d), 0) / 3;
    p.setXYZ(i, x * k, y * k, z * k);
  }
  g.computeVertexNormals();
  return g;
}

/**
 * The house from the street at night, on its corner: a brick front of about 1925 with white sashes
 * and a white doorcase, a garden behind railings, and the two streets it stands on, lamplit and
 * wet, going off into the fog (street/weather.ts). Built round the rooms' own doorway and window,
 * so walking out of the door is walking out onto the step, and the cinema's window is seen from outside.
 */
export function buildExterior(mats: Materials, porch: PointLight): Exterior {
  const group = new Group(), near = new Group(), far = new Group();
  group.add(near, far);
  const { brick, stone } = mats;
  // Oil paint, many coats of it: no grain shows through.
  const white = new MeshStandardMaterial({ color: 0xcfc9ba, roughness: 0.5, envMapIntensity: 1.2 });
  const slate = new MeshStandardMaterial({ ...mats.maps('slates'), color: 0x84878c, envMapIntensity: 0.9 });
  const leaf = new MeshStandardMaterial({ ...mats.maps('leaves'), color: 0x9aa888 });
  const lawn = new MeshStandardMaterial({ ...mats.maps('leaves'), color: 0x56613f });
  const soil = new MeshStandardMaterial({ ...mats.maps('leaves'), color: 0x3a2c22 });
  const setts = wet(new MeshStandardMaterial({ ...mats.maps('setts'), color: 0x585a5e }), 0.4);
  const paving = wet(new MeshStandardMaterial({ ...mats.maps('flags'), color: 0x7d776c }), 0.22);
  const iron = lamplit(0x24262a), bark = lamplit(0x2b241e);
  const lead = new MeshStandardMaterial({ color: 0x4a4d52, roughness: 0.6, metalness: 0.3 });

  // ---- The house ----------------------------------------------------------------------------
  // What shows in each is what is behind it: curtains drawn in the bar and the cinema, the stairs, and the projector's wall in the middle upstairs.
  const windows: { x: number; y0: number; w: number; h: number; inside: Inside }[] = [
    { x: -3.25, y0: 0.55, w: 1.3, h: 2.1, inside: 'drawn' }, { x: 3.25, y0: 0.55, w: 1.3, h: 2.1, inside: 'nets' },
    { x: -3.25, y0: 4.15, w: 1.2, h: 1.7, inside: 'drawn' }, { x: 0, y0: 4.15, w: 1.2, h: 1.7, inside: 'dark' }, { x: 3.25, y0: 4.15, w: 1.2, h: 1.7, inside: 'drawn' },
  ];
  // The brick stops short of an opening's top and bottom, where the stone sill and arch show instead.
  const SHORT = 0.01;
  const holes: Rect[] = [
    { x0: -DOORWAY.w / 2, x1: DOORWAY.w / 2, y0: GROUND, y1: DOORWAY.h },
    ...windows.map((w) => ({ x0: w.x - w.w / 2, x1: w.x + w.w / 2, y0: w.y0 - SHORT, y1: w.y0 + w.h + SHORT })),
  ];
  for (const p of wallPieces({ x0: -HALF, x1: HALF, y0: GROUND, y1: EAVES }, holes)) block(near, brick, p.x0, p.x1, p.y0, p.y1, BACK, FRONT);
  // The sides and back. The left side has the cinema's window in it, and one like it below.
  const cw = CINEMA_WINDOW, sideWindows = [{ y: cw.y, inside: 'open' as Inside }, { y: 1.6, inside: 'drawn' as Inside }];
  for (const p of wallPieces({ x0: -DEPTH, x1: BACK, y0: GROUND, y1: EAVES }, sideWindows.map(({ y }) => ({ x0: cw.z - cw.w / 2, x1: cw.z + cw.w / 2, y0: y - cw.h / 2 - SHORT, y1: y + cw.h / 2 + SHORT })))) {
    block(near, brick, -HALF, -HALF + SIDE, p.y0, p.y1, p.x0, p.x1);
  }
  block(near, brick, HALF - SIDE, HALF, GROUND, EAVES, -DEPTH, BACK);
  block(near, brick, -HALF, HALF, GROUND, EAVES, -DEPTH - 0.2, -DEPTH);
  // Dressed stone: the plinth and the band between the floors, all the way round, and the corners.
  for (const [x0, x1] of [[-HALF - 0.04, -DOORWAY.w / 2 - 0.4], [DOORWAY.w / 2 + 0.4, HALF + 0.04]]) block(near, stone, x0, x1, GROUND, 0.04, BACK, FRONT + 0.04);
  block(near, stone, -HALF - 0.04, HALF + 0.04, 3.42, 3.58, BACK, FRONT + 0.05);
  for (const s of [-1, 1]) {
    const x0 = s < 0 ? -HALF - 0.05 : HALF, x1 = s < 0 ? -HALF : HALF + 0.05;
    block(near, stone, x0, x1, GROUND, 0.04, -DEPTH, FRONT + 0.04);
    block(near, stone, x0, x1, 3.42, 3.58, -DEPTH, FRONT + 0.05);
    for (let y = 0.04, i = 0; y < EAVES - 0.4; y += 0.36, i++) {
      if (y + 0.35 > 3.42 && y < 3.58) continue;
      const w = i % 2 ? 0.3 : 0.48;
      block(near, stone, s > 0 ? HALF - w : -HALF - 0.025, s > 0 ? HALF + 0.025 : -HALF + w, y + 0.01, y + 0.35, FRONT - (i % 2 ? 0.48 : 0.3), FRONT + 0.025, false);
    }
  }
  // A white timber cornice under the eaves, on blocks, and the slates over it.
  // It goes round on top of the walls only: right across, it would lie under the cinema's ceiling.
  const eave = (out: number, y0: number, y1: number): void => {
    for (const [z0, z1] of [[BACK, FRONT + out], [-DEPTH - 0.2 - out, -DEPTH]]) block(near, white, -HALF - out, HALF + out, y0, y1, z0, z1);
    for (const [x0, x1] of [[-HALF - out, -HALF + SIDE], [HALF - SIDE, HALF + out]]) block(near, white, x0, x1, y0, y1, -DEPTH, BACK);
  };
  eave(0.05, EAVES - 0.22, EAVES); eave(0.16, EAVES, EAVES + 0.07); eave(0.42, EAVES + 0.17, EAVES + 0.3);
  for (let x = -HALF - 0.1; x <= HALF + 0.11; x += 0.36) block(near, white, x - 0.055, x + 0.055, EAVES + 0.07, EAVES + 0.17, FRONT, FRONT + 0.36, false);
  for (let z = -DEPTH; z < FRONT; z += 0.36) block(near, white, -HALF - 0.36, -HALF, EAVES + 0.07, EAVES + 0.17, z - 0.055, z + 0.055, false);
  const roofDepth = DEPTH + 0.2 + FRONT + 0.96, roofZ = (FRONT - DEPTH - 0.2) / 2, roofY = EAVES + 0.3;
  add(near, hipRoof(HALF * 2 + 0.96, roofDepth, RISE), slate, { y: roofY, z: roofZ });
  const clay = mats.wood(0x7a3a22, 0.2);
  for (const s of [-1, 1]) chimney(near, brick, stone, clay, s * (HALF - 0.75), -0.6, EAVES, roofY + RISE + 0.9, 1.1, 4);
  // Two dormers standing out of the front slope.
  const glazed: Material[] = [];
  const pane = (inside: Inside, seed: number, w: number, h: number, bright: number): Material => {
    const c = document.createElement('canvas');
    c.width = 256; c.height = Math.round((256 * h) / w);
    paintInside(c.getContext('2d')!, 0, 0, c.width, c.height, inside, seed, inside === 'drawn' ? [128, 40, 26] : [44, 74, 44]);
    const m = new MeshBasicMaterial({ map: canvasTexture(c) });
    m.color.setScalar(bright);
    glazed.push(m);
    return m;
  };
  /** A sash window in white paint, six panes over six, set back in its opening: origin at the sill's middle, facing +z. */
  const sash = (w: number, h: number, inside: Inside, seed: number): Group => {
    const g = new Group(), T = 0.055, mid = h / 2;
    add(g, new PlaneGeometry(w, h), pane(inside, seed, w, h, inside === 'dark' ? 0.7 : 0.72), { y: mid, z: 0.02, cast: false, receive: false });
    for (const s of [-1, 1]) {
      add(g, rbox(T, h, 0.09, 0.008), white, { x: s * (w / 2 - T / 2), y: mid, z: 0.06, cast: false });
      add(g, rbox(w, T + (s < 0 ? 0.025 : 0), 0.09, 0.008), white, { y: s < 0 ? T / 2 + 0.01 : h - T / 2, z: 0.06, cast: false });
    }
    // The upper sash stands in front of the lower one, as they slide past each other.
    add(g, rbox(w - T, 0.045, 0.05, 0.006), white, { y: mid, z: 0.065, cast: false });
    for (const f of [1 / 3, 2 / 3]) {
      add(g, rbox(0.02, mid, 0.03, 0.005), white, { x: (f - 0.5) * w, y: h * 0.75, z: 0.06, cast: false });
      add(g, rbox(0.02, mid, 0.03, 0.005), white, { x: (f - 0.5) * w, y: h * 0.25, z: 0.045, cast: false });
    }
    for (const f of [0.25, 0.75]) add(g, rbox(w, 0.02, 0.03, 0.005), white, { y: h * f, z: f > 0.5 ? 0.06 : 0.045, cast: false });
    return g;
  };
  windows.forEach((w, i) => {
    const g = sash(w.w, w.h, w.inside, 11 + i);
    g.position.set(w.x, w.y0, BACK);
    near.add(g);
    const a = w.x - w.w / 2, b = w.x + w.w / 2, top = w.y0 + w.h;
    block(near, stone, a - 0.1, b + 0.1, w.y0 - 0.09, w.y0, BACK, FRONT + 0.09);
    // A flat arch of stone with a proud keystone.
    block(near, stone, a - 0.14, b + 0.14, top, top + 0.28, BACK, FRONT + 0.03);
    block(near, stone, w.x - 0.1, w.x + 0.1, top - 0.03, top + 0.32, BACK, FRONT + 0.06);
  });
  sideWindows.forEach(({ y, inside }, i) => {
    const g = sash(cw.w, cw.h, inside, 31 + i);
    g.position.set(-HALF + FACADE, y - cw.h / 2, cw.z); g.rotation.y = -Math.PI / 2;
    near.add(g);
    block(near, stone, -HALF - 0.09, -HALF + FACADE, y - cw.h / 2 - 0.09, y - cw.h / 2, cw.z - cw.w / 2 - 0.1, cw.z + cw.w / 2 + 0.1);
    block(near, stone, -HALF - 0.03, -HALF + FACADE, y + cw.h / 2, y + cw.h / 2 + 0.28, cw.z - cw.w / 2 - 0.14, cw.z + cw.w / 2 + 0.14);
  });
  for (const s of [-1, 1]) {
    const x = s * 1.75, z = FRONT - 1.15, y0 = roofY + 0.93, y1 = y0 + 1.35;
    block(near, white, x - 0.6, x - 0.42, y0, y1, z - 2.4, z); block(near, white, x + 0.42, x + 0.6, y0, y1, z - 2.4, z);
    block(near, white, x - 0.6, x + 0.6, y0 - 0.3, y0 + 0.1, z - 1.5, z + 0.04);
    const g = sash(0.84, 1.15, s < 0 ? 'drawn' : 'dark', 21 + s);
    g.position.set(x, y0 + 0.1, z - 0.12); near.add(g);
    block(near, white, x - 0.72, x + 0.72, y1 - 0.1, y1 + 0.05, z - 2.4, z + 0.14);
    block(near, lead, x - 0.7, x + 0.7, y1 + 0.05, y1 + 0.09, z - 2.6, z + 0.12);
  }

  // ---- The front door ------------------------------------------------------------------------
  const dw = DOORWAY.w / 2, HEAD = DOORWAY.h + 0.02, ARCH = 0.52;
  // A round-headed surround of white boards, the door in it and a fanlight over the door.
  const board = new Shape();
  board.moveTo(-dw - 0.34, 0).lineTo(-dw - 0.34, HEAD + ARCH + 0.16).lineTo(dw + 0.34, HEAD + ARCH + 0.16).lineTo(dw + 0.34, 0).lineTo(-dw - 0.34, 0);
  const opening = new Path();
  opening.moveTo(-dw, 0.001).lineTo(dw, 0.001).lineTo(dw, HEAD).lineTo(dw, HEAD + 0.06);
  opening.absellipse(0, HEAD + 0.06, dw, ARCH - 0.06, 0, Math.PI, false).lineTo(-dw, 0.001);
  board.holes.push(opening);
  add(near, worldUV(new ExtrudeGeometry(board, { depth: 0.045, bevelEnabled: false, curveSegments: 20 })), white, { z: FRONT });
  block(near, white, -dw, dw, HEAD - 0.03, HEAD + 0.06, FRONT - 0.03, FRONT + 0.05);
  // The fanlight: the hall's lantern behind it, and white bars spreading like a fan.
  const fan = new Shape().moveTo(-dw, 0).lineTo(dw, 0).absellipse(0, 0, dw, ARCH - 0.06, 0, Math.PI, false);
  const fanGlass = new MeshBasicMaterial({ color: 0xffb562 }); fanGlass.color.multiplyScalar(0.5);
  add(near, new ExtrudeGeometry(fan, { depth: 0.004, bevelEnabled: false, curveSegments: 20 }), fanGlass, { y: HEAD + 0.06, z: FRONT + 0.004, cast: false, receive: false });
  for (let i = 1; i < 6; i++) {
    const a = (i / 6) * Math.PI, reach = 1 / Math.hypot(Math.cos(a) / dw, Math.sin(a) / (ARCH - 0.06));
    add(near, rbox(reach, 0.018, 0.02, 0.004), white, { x: Math.cos(a) * reach / 2, y: HEAD + 0.06 + Math.sin(a) * reach / 2, z: FRONT + 0.02, rz: a, cast: false });
  }
  add(near, new CylinderGeometry(0.12, 0.12, 0.025, 20, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateY(-Math.PI / 2), white, { y: HEAD + 0.06, z: FRONT + 0.02, cast: false });
  // Two columns against the wall, carrying an entablature and a pediment over the step.
  const TOP = HEAD + ARCH + 0.16;
  for (const s of [-1, 1]) {
    const x = s * (dw + 0.19), z = FRONT + 0.15;
    block(near, white, x - 0.135, x + 0.135, 0, 0.14, FRONT, z + 0.135);
    add(near, turned([[0.125, 0], [0.125, 0.03], [0.105, 0.05], [0.1, 0.07], [0.102, 0.7], [0.085, TOP - 0.36], [0.085, TOP - 0.33], [0.1, TOP - 0.32], [0.1, TOP - 0.3], [0.088, TOP - 0.28], [0.088, TOP - 0.24], [0.125, TOP - 0.2]], 24), white, { x, y: 0.14, z });
    block(near, white, x - 0.135, x + 0.135, TOP - 0.06, TOP, FRONT, z + 0.135);
  }
  const over = dw + 0.36;
  block(near, white, -over, over, TOP, TOP + 0.13, FRONT, FRONT + 0.31);
  block(near, white, -over + 0.03, over - 0.03, TOP + 0.13, TOP + 0.27, FRONT, FRONT + 0.27);
  for (let x = -over + 0.06; x < over - 0.03; x += 0.075) block(near, white, x - 0.02, x + 0.02, TOP + 0.22, TOP + 0.27, FRONT + 0.27, FRONT + 0.3, false);
  block(near, white, -over - 0.12, over + 0.12, TOP + 0.27, TOP + 0.34, FRONT, FRONT + 0.42);
  const gable = new Shape().moveTo(-over - 0.04, 0).lineTo(over + 0.04, 0).lineTo(0, 0.4);
  add(near, worldUV(new ExtrudeGeometry(gable, { depth: 0.27, bevelEnabled: false })), white, { y: TOP + 0.34, z: FRONT });
  const pitch = Math.atan2(0.4, over + 0.04), rake = Math.hypot(0.4, over + 0.04) + 0.14;
  for (const s of [-1, 1]) add(near, rbox(rake, 0.075, 0.45, 0.008), white, { x: s * (over + 0.1) / 2, y: TOP + 0.34 + 0.225, z: FRONT + 0.225, rz: -s * pitch });

  // A lantern on a scrolled bracket, right of the door: the porch's light burns in it.
  const LX = 1.32, LY = 2.0, LZ = FRONT + 0.21;
  const lantern = new Group();
  lantern.position.set(LX, LY, LZ);
  add(lantern, rbox(0.05, 0.22, 0.02, 0.004), iron, { y: 0.24, z: -0.2 });
  add(lantern, rbox(0.018, 0.018, 0.22, 0.004), iron, { y: 0.3, z: -0.1, cast: false });
  add(lantern, new CylinderGeometry(0.006, 0.006, 0.09, 6), iron, { y: 0.25, cast: false });
  add(lantern, new CylinderGeometry(0.075, 0.05, 0.2, 6, 1), mats.glow(0xffb45e, 1.9), { cast: false });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    add(lantern, new CylinderGeometry(0.005, 0.005, 0.202, 5), iron, { x: Math.sin(a) * 0.065, z: Math.cos(a) * 0.065, rx: Math.cos(a) * 0.123, rz: -Math.sin(a) * 0.123, cast: false });
  }
  add(lantern, turned([[0.092, 0], [0.095, 0.012], [0.05, 0.06], [0.03, 0.07], [0.034, 0.085], [0, 0.11]], 6), iron, { y: 0.1, cast: false });
  add(lantern, turned([[0, -0.04], [0.014, -0.03], [0.012, -0.012], [0.058, 0], [0.058, 0.01], [0, 0.01]], 6), iron, { y: -0.108, cast: false });
  porch.position.set(LX, LY, LZ);
  near.add(lantern);

  // The name plate, screwed to the brick left of the door.
  const plate = document.createElement('canvas');
  paintNamePlate(plate, '', -1);
  const plateFace = canvasTexture(plate);
  const plateMat = new MeshStandardMaterial({ map: plateFace, roughness: 0.32, metalness: 0.15, emissive: 0xffffff, emissiveIntensity: 0.16 });
  plateMat.emissiveMap = plateMat.map;
  add(near, rbox(0.63, 0.527, 0.012, 0.004), mats.brass, { x: STREET.plate.x, y: STREET.plate.y, z: FRONT + 0.006 });
  add(near, new PlaneGeometry(0.62, 0.517), plateMat, { x: STREET.plate.x, y: STREET.plate.y, z: FRONT + 0.0125, cast: false });

  // The step: a landing level with the floor inside, one step down, the mat, and the threshold under the door.
  block(near, stone, -dw, dw, GROUND, 0, BACK - 0.01, FRONT);
  block(near, paving, -1.55, 1.55, GROUND, 0, FRONT, FRONT + 1);
  block(near, paving, -1.3, 1.3, GROUND, -0.17, FRONT + 1, FRONT + 1.36);
  add(near, rbox(0.9, 0.014, 0.52, 0.005), mats.straw, { y: 0.007, z: FRONT + 0.36, cast: false });

  // ---- The garden ----------------------------------------------------------------------------
  const flat = (parent: Group, mat: Material, x0: number, x1: number, z0: number, z1: number, y: number): void => {
    add(parent, worldUV(new PlaneGeometry(x1 - x0, z1 - z0).rotateX(-Math.PI / 2).translate((x0 + x1) / 2, 0, (z0 + z1) / 2), mat === lawn || mat === soil ? 0.7 : 2), mat, { y, cast: false });
  };
  flat(near, lawn, LEFT, RIGHT, FRONT, GATE_Z, GROUND); flat(near, lawn, LEFT, -HALF, FAR_BACK, FRONT, GROUND); flat(near, lawn, HALF, RIGHT, FAR_BACK, FRONT, GROUND); flat(near, lawn, -HALF, HALF, FAR_BACK, -DEPTH, GROUND);
  // The path from the gate, kerbed, and beds under the windows with box and laurel in them.
  flat(near, paving, -0.8, 0.8, FRONT + 1.3, GATE_Z + 0.4, GROUND + 0.02);
  const r = seeded(19);
  for (const s of [-1, 1]) {
    block(near, stone, s * 0.86 - 0.05, s * 0.86 + 0.05, GROUND - 0.05, GROUND + 0.05, FRONT + 1.4, GATE_Z, false);
    flat(near, soil, s < 0 ? -HALF : 1.6, s < 0 ? -1.6 : HALF, FRONT, FRONT + 1.05, GROUND + 0.012);
  }
  const balls = [bush(0.03, 5), bush(0.1, 6), bush(0.14, 7)];
  const plant = (kind: number, x: number, y: number, z: number, w: number, h: number): void => {
    const g = balls[kind].clone().scale(w, h, w).rotateY(r() * 6).translate(x, y, z);
    add(near, worldUV(g, 0.45), leaf);
  };
  // Clipped box along the front of each bed, and looser shrubs behind it at the corners.
  for (const s of [-1, 1]) {
    for (let x = 1.95; x < 5.2; x += 0.52) plant(0, s * x, GROUND + 0.2, FRONT + 0.85, 0.32, 0.27);
    for (const [x, w, h] of [[2.05, 0.38, 0.5], [2.7, 0.3, 0.32], [4.3, 0.36, 0.42], [4.95, 0.5, 0.75]]) plant(1 + Math.floor(r() * 2), s * x, GROUND + h * 0.75, FRONT + 0.4, w, h);
    // A ball of box in a lead pot at each end of the step.
    add(near, turned([[0.17, 0], [0.19, 0.05], [0.17, 0.08], [0.24, 0.4], [0.27, 0.42], [0.27, 0.47], [0.2, 0.47], [0.18, 0.4], [0, 0.4]], 20), lead, { x: s * 1.93, y: GROUND, z: FRONT + 1.25 });
    plant(0, s * 1.93, GROUND + 0.76, FRONT + 1.25, 0.34, 0.34);
  }
  // Laurel hedges behind the railings, and down the side with next door.
  for (const [x0, x1] of [[LEFT + 0.6, -1.9], [1.9, RIGHT - 0.3]]) for (let x = x0 + 0.2; x < x1; x += 0.5) plant(2, x, GROUND + 0.4, GATE_Z - 0.55 + r() * 0.1, 0.46, 0.5 + r() * 0.1);
  for (let z = FAR_BACK; z < GATE_Z - 0.6; z += 0.62) plant(2, RIGHT + 0.15, GROUND + 0.75, z, 0.55, 1 + r() * 0.15);
  plant(2, -6.6, GROUND + 0.7, FRONT + 0.4, 0.75, 1.0); plant(1, -6.3, GROUND + 0.45, 2.6, 0.55, 0.65);

  // The garden's wall, low along the pavements, with railings on it, and the gate standing open between its piers.
  const bar = new BoxGeometry(0.022, 0.86, 0.022), tip = new ConeGeometry(0.024, 0.09, 4);
  /** A run of wall and railings along x or z. */
  const fence = (from: number, to: number, at: number, alongZ: boolean): void => {
    const put = (mat: Material, a: number, b: number, y0: number, y1: number, half: number, cast = true): void => {
      if (alongZ) block(near, mat, at - half, at + half, y0, y1, a, b, cast); else block(near, mat, a, b, y0, y1, at - half, at + half, cast);
    };
    put(brick, from, to, GROUND, 0.1, 0.15);
    put(stone, from, to, 0.1, 0.17, 0.19);
    for (const y of [0.28, 0.94]) put(iron, from, to, y, y + 0.025, 0.014, false);
    for (let a = from + 0.1; a < to; a += 0.145) {
      add(near, bar, iron, { x: alongZ ? at : a, z: alongZ ? a : at, y: 0.6, cast: false });
      add(near, tip, iron, { x: alongZ ? at : a, z: alongZ ? a : at, y: 1.075, cast: false });
    }
  };
  const FENCE = GATE_Z + 0.15;
  fence(LEFT, -1.3, FENCE, false); fence(1.3, RIGHT, FENCE, false);
  fence(FAR_BACK, FENCE, LEFT, true);
  const pier = (x: number, z: number): void => {
    block(near, brick, x - 0.22, x + 0.22, GROUND, 0.92, z - 0.22, z + 0.22);
    block(near, stone, x - 0.27, x + 0.27, 0.92, 1, z - 0.27, z + 0.27);
    add(near, new ConeGeometry(0.34, 0.14, 4).rotateY(Math.PI / 4), stone, { x, y: 1.07, z });
  };
  pier(-1.15, FENCE); pier(1.15, FENCE); pier(LEFT, FENCE);
  for (const s of [-1, 1]) {
    const gate = new Group();
    gate.position.set(s * 0.92, 0, FENCE); gate.rotation.y = s * 1.35;
    for (let i = 0; i < 7; i++) add(gate, new BoxGeometry(0.02, 1.05, 0.02), iron, { x: -s * (0.04 + i * 0.13), y: 0.36, cast: false });
    for (const y of [-0.1, 0.78]) add(gate, new BoxGeometry(0.84, 0.03, 0.03), iron, { x: -s * 0.42, y, cast: false });
    near.add(gate);
  }

  // ---- The streets ---------------------------------------------------------------------------
  const KERB = GROUND - 0.1;
  // Cut into lengths, so that the light on them is kept as fine at the far end as here.
  flat(far, setts, -END, END, ROAD.z0, ROAD.z1, KERB);
  flat(far, setts, SIDE_ROAD.x0, SIDE_ROAD.x1, -END, ROAD.z0, KERB);
  const pavement = (x0: number, x1: number, z0: number, z1: number): void => { flat(far, paving, x0, x1, z0, z1, GROUND + 0.02); };
  pavement(SIDE_ROAD.x1, END, FENCE, ROAD.z0); pavement(SIDE_ROAD.x1, LEFT, -END, FENCE);
  pavement(-END, SIDE_ROAD.x0, 11.6, ROAD.z0); pavement(SIDE_ROAD.x0 - 1.7, SIDE_ROAD.x0, -END, 11.6);
  pavement(-END, END, ROAD.z1, ROAD.z1 + 1.8);
  // Granite kerbs.
  const kerb = (x0: number, x1: number, z0: number, z1: number): void => { block(far, stone, x0, x1, KERB - 0.05, GROUND + 0.022, z0, z1, false); };
  kerb(SIDE_ROAD.x1, END, ROAD.z0 - 0.02, ROAD.z0 + 0.14); kerb(SIDE_ROAD.x1 - 0.14, SIDE_ROAD.x1 + 0.02, -END, ROAD.z0 + 0.14);
  kerb(-END, SIDE_ROAD.x0, ROAD.z0 - 0.02, ROAD.z0 + 0.14); kerb(SIDE_ROAD.x0 - 0.02, SIDE_ROAD.x0 + 0.14, -END, ROAD.z0 + 0.14);
  kerb(-END, END, ROAD.z1 - 0.14, ROAD.z1 + 0.02);
  // Gardens and yards: everything that is not a street.
  flat(far, soil, RIGHT, END, -END, FENCE, GROUND - 0.01); flat(far, soil, -END, SIDE_ROAD.x0 - 1.7, -END, 11.6, GROUND - 0.01);
  flat(far, soil, -END, END, ROAD.z1 + 1.8, END, GROUND - 0.01); flat(far, soil, LEFT, RIGHT, -END, FAR_BACK, GROUND - 0.01);

  // The houses: next door and on along the road; over the side street, facing the cinema's window; and over the main road.
  const street = neighbours(mats, slate, white), HALF_TURN = Math.PI, FACE_EAST = Math.PI / 2;
  const houses: House[] = [
    { x: 14.2, z: 4.3, yaw: 0, w: 10, seed: 3 }, { x: 25.4, z: 4.3, yaw: 0, w: 10, seed: 14 }, { x: 36.6, z: 4.3, yaw: 0, w: 10, seed: 5 },
    { x: -20.3, z: 5, yaw: FACE_EAST, w: 10, seed: 26 }, { x: -20.3, z: -6, yaw: FACE_EAST, w: 10, seed: 8 }, { x: -20.3, z: -17, yaw: FACE_EAST, w: 10, seed: 9 }, { x: -20.3, z: -28, yaw: FACE_EAST, w: 10, seed: 10 }, { x: -20.3, z: -39, yaw: FACE_EAST, w: 10, seed: 31 },
    { x: -30, z: 24.5, yaw: HALF_TURN, w: 10, seed: 12 }, { x: -18.8, z: 24.5, yaw: HALF_TURN, w: 10, seed: 13 }, { x: -7.6, z: 24.5, yaw: HALF_TURN, w: 10, seed: 41 }, { x: 3.6, z: 24.5, yaw: HALF_TURN, w: 10, seed: 15 }, { x: 14.8, z: 24.5, yaw: HALF_TURN, w: 10, seed: 16 }, { x: 26, z: 24.5, yaw: HALF_TURN, w: 10, seed: 17 },
    // One past the end of this garden, its front to the side street.
    { x: -7.6, z: -21.5, yaw: -FACE_EAST, w: 10, seed: 18 }, { x: -7.6, z: -33, yaw: -FACE_EAST, w: 10, seed: 19 },
  ];
  for (const h of houses) street.add(far, h);
  // Their garden walls along the pavements, with hedges behind.
  const garden = (x0: number, x1: number, z0: number, z1: number): void => { block(far, brick, x0, x1, GROUND, 0.28, z0, z1); block(far, stone, x0 - 0.04, x1 + 0.04, 0.28, 0.35, z0 - 0.04, z1 + 0.04, false); };
  for (let z = -44; z < 9; z += 11) garden(-18.3, -18.05, z + 1.2, z + 10.6);
  for (let x = -35; x < 32; x += 11.2) garden(x, x + 9.6, 22.05, 22.3);
  garden(RIGHT + 0.6, 13, 11.2, 11.45); garden(15.4, 24.4, 11.2, 11.45); garden(26.8, 40, 11.2, 11.45);

  // The gas lamps.
  const lampPost = new Group();
  add(lampPost, turned([[0.17, 0], [0.17, 0.12], [0.13, 0.16], [0.12, 0.55], [0.14, 0.58], [0.14, 0.64], [0.07, 0.72], [0.055, 0.9], [0.045, 2.7], [0.07, 2.74], [0.07, 2.79], [0.035, 2.84], [0.03, 3.12], [0.1, 3.16], [0.1, 3.19], [0, 3.19]], 14), iron);
  add(lampPost, rbox(0.6, 0.028, 0.028, 0.008), iron, { y: 2.9, cast: false });
  for (const s of [-1, 1]) add(lampPost, new SphereGeometry(0.032, 10, 8), iron, { x: s * 0.31, y: 2.9, cast: false });
  add(lampPost, new CylinderGeometry(0.2, 0.125, 0.42, 4, 1).rotateY(Math.PI / 4), mats.glow(0xffc98a, 2.1), { y: 3.41, cast: false });
  for (const a of [0, 1, 2, 3]) {
    const s = Math.PI / 4 + (a * Math.PI) / 2, from = 0.125, to = 0.2, m = (from + to) / 2, lean = Math.atan2(to - from, 0.42);
    const arm = new Group(); arm.rotation.y = s;
    add(arm, rbox(0.018, 0.43, 0.018, 0.004), iron, { z: m, y: 3.41, rx: lean, cast: false });
    lampPost.add(arm);
  }
  add(lampPost, new CylinderGeometry(0.09, 0.235, 0.14, 4, 1).rotateY(Math.PI / 4), iron, { y: 3.69, cast: false });
  add(lampPost, turned([[0.07, 0], [0.075, 0.05], [0.1, 0.07], [0.06, 0.12], [0.015, 0.15], [0.02, 0.18], [0, 0.22]], 10), iron, { y: 3.74, cast: false });
  for (const l of LAMPS) { const g = lampPost.clone(); g.position.set(l.x, GROUND + LAMP_HEIGHT - 3.45, l.z); far.add(g); }

  // Bare planes along the pavements and in the gardens: three trees' shapes, stood about.
  const SEEDS = [4, 9, 23], trees = SEEDS.map((seed) => bareTree(seed, 9));
  /** Whether a point is in the house, or within a hand of it. */
  const housed = (x: number, y: number, z: number): boolean => Math.abs(x) < HALF + 0.6 && z > -DEPTH - 0.8 && z < FRONT + 0.6 && y < roofY + RISE;
  const at = new Vector3();
  for (const [kind, x, z, size, turn] of [
    [0, 6.1, 8.6, 0.8, 0.4], [1, -6.9, 8.3, 0.72, 2.2], [2, -17.4, -3.6, 0.95, 1], [0, -17.4, 11, 0.9, 3], [1, -17.4, -19, 1, 5], [2, 9.5, -2, 1.2, 0.3],
    [1, 6, 21.4, 0.95, 4], [2, -9.5, 21.4, 1, 2.6], [0, 17, 21.4, 1, 1.4], [0, 13.5, 9, 0.85, 5.2], [2, -9, -30, 1, 0], [1, -3, -12, 1.25, 1.9],
  ]) {
    // One that reaches the house has been cut back from it, and so has a shape of its own.
    const c = Math.cos(turn) * size, s = Math.sin(turn) * size, cut = (p: Vector3): boolean => housed(x + p.x * c + p.z * s, GROUND + p.y * size, z - p.x * s + p.z * c);
    const by = trees[kind].getAttribute('position'), reaches = Array.from({ length: by.count }, (_, i) => i).some((i) => cut(at.fromBufferAttribute(by, i)));
    const t = add(group, reaches ? bareTree(SEEDS[kind], 9, cut) : trees[kind], bark, { x, y: GROUND, z, ry: turn });
    t.scale.setScalar(size);
    markNoSolid(t);
  }

  const night = sky();
  night.position.y = GROUND;
  group.add(night, halos([{ x: LX, y: LY, z: LZ, size: 0.75 }]));

  mergeStatic(near);
  mergeStatic(far);
  return {
    group, near, far,
    show: (shown) => { group.visible = shown; },
    writeName(name, caret) { paintNamePlate(plate, name, caret); plateFace.needsUpdate = true; },
    attachLamps() {
      // The rooms behind the two lit windows on the ground floor, throwing the sashes' shapes on the grass; and the hall's glow through the fanlight.
      const rooms = [[-3.25, 1.95], [3.25, 1.95], [3.25, 5.3]].map(([x, y]) => {
        const light = new SpotLight(0xffb365, 0, 0, 1.0, 0.6, 2);
        light.position.set(x, y, BACK - 1.1); light.target.position.set(x, y - 0.9, FRONT + 1);
        light.shadow.mapSize.set(1024, 1024);
        Object.assign(light.shadow.camera, { near: 0.1, far: 25 });
        light.shadow.bias = -0.002;
        return { light, intensity: 9 };
      });
      const all: BakeLight[] = [...lampLights(), ...rooms];
      for (const { light } of all) { group.add(light); if ((light as SpotLight).target) group.add((light as SpotLight).target); }
      return all;
    },
  };
}
