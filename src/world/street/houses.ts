import {
  BoxGeometry, BufferGeometry, CanvasTexture, Float32BufferAttribute, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, SRGBColorSpace,
  Vector3, type Material,
} from 'three';
import { seeded } from '../../core/math';
import { add, turned, worldUV } from '../../render/geometry';
import type { Materials } from '../../render/materials/library';
import { GROUND } from './weather';

/** A box from corner to corner, its texture laid by position so that courses run on across pieces. */
export function block(parent: Group, mat: Material, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, cast = true): Mesh {
  const geo = new BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  return add(parent, worldUV(geo), mat, { cast });
}

/** A hipped roof over a rectangle `w` by `d`, `h` high to its ridge, which runs along x. The slates' courses run level round it. Origin at the eaves' middle. */
export function hipRoof(w: number, d: number, h: number): BufferGeometry {
  const a = w / 2, b = d / 2, r = Math.max(0.01, a - b);
  const e = [[-a, 0, b], [a, 0, b], [a, 0, -b], [-a, 0, -b]].map(([x, y, z]) => new Vector3(x, y, z));
  const left = new Vector3(-r, h, 0), right = new Vector3(r, h, 0);
  const pos: number[] = [], nor: number[] = [], uv: number[] = [];
  for (const face of [[e[0], e[1], right, left], [e[1], e[2], right], [e[2], e[3], left, right], [e[3], e[0], left]]) {
    const along = face[1].clone().sub(face[0]).normalize();
    const n = along.clone().cross(face[2].clone().sub(face[0])).normalize(), up = n.clone().cross(along);
    for (let i = 1; i + 1 < face.length; i++) for (const p of [face[0], face[i], face[i + 1]]) {
      const from = p.clone().sub(face[0]);
      pos.push(p.x, p.y, p.z); nor.push(n.x, n.y, n.z); uv.push(from.dot(along) / 2, from.dot(up) / 2);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  return g;
}

/** A chimney stack `w` wide with its pots, from `y0` to `y1`. */
export function chimney(parent: Group, brick: Material, stone: Material, clay: Material, x: number, z: number, y0: number, y1: number, w: number, pots: number): void {
  block(parent, brick, x - w / 2, x + w / 2, y0, y1, z - 0.32, z + 0.32);
  block(parent, brick, x - w / 2 - 0.05, x + w / 2 + 0.05, y1 - 0.26, y1 - 0.12, z - 0.37, z + 0.37);
  block(parent, stone, x - w / 2 - 0.08, x + w / 2 + 0.08, y1, y1 + 0.09, z - 0.4, z + 0.4);
  for (let i = 0; i < pots; i++) add(parent, turned([[0.12, 0], [0.13, 0.08], [0.105, 0.12], [0.095, 0.42], [0.125, 0.45], [0.125, 0.5], [0.09, 0.5]], 10), clay, { x: x + (i - (pots - 1) / 2) * 0.31, y: y1 + 0.09, z });
}

/** How a room looks from the street through its window. */
export type Inside = 'open' | 'nets' | 'drawn' | 'blind' | 'dark';

/** Paints what is behind a window: lamplight on a papered wall between tied-back curtains, or the curtains drawn, or the night on dark glass. */
export function paintInside(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, kind: Inside, seed: number, cloth: [number, number, number] = [96, 34, 22]): void {
  const r = seeded(seed);
  g.save();
  g.beginPath(); g.rect(x, y, w, h); g.clip();
  g.translate(x, y); g.scale(w / 100, h / 150);
  if (kind === 'dark') {
    const sheen = g.createLinearGradient(0, 0, 30, 150);
    sheen.addColorStop(0, '#272b33'); sheen.addColorStop(0.45, '#13161c'); sheen.addColorStop(1, '#1d1a18');
    g.fillStyle = sheen; g.fillRect(0, 0, 100, 150);
    // Curtains behind it, only just there.
    g.fillStyle = '#ffffff09'; g.fillRect(0, 0, 20, 150); g.fillRect(80, 0, 20, 150);
    g.restore();
    return;
  }
  const warm = g.createRadialGradient(50, 62, 6, 50, 72, 112);
  warm.addColorStop(0, '#ffdca0'); warm.addColorStop(0.35, '#eba65a'); warm.addColorStop(0.75, '#a55f2c'); warm.addColorStop(1, '#5e3017');
  g.fillStyle = warm; g.fillRect(0, 0, 100, 150);
  if (kind === 'open' || kind === 'nets') {
    // The far wall: a picture rail, a frame, and a shaded lamp that lights it all.
    g.fillStyle = '#5a2c1455'; g.fillRect(0, 30, 100, 2);
    g.fillStyle = '#4a240f99'; g.fillRect(60, 44, 17, 22); g.fillStyle = '#c98f4f88'; g.fillRect(62.5, 46.5, 12, 17);
    const glow = g.createRadialGradient(38, 74, 1, 38, 74, 34);
    glow.addColorStop(0, '#fff3cfee'); glow.addColorStop(1, '#ffd58a00');
    g.fillStyle = glow; g.fillRect(0, 30, 90, 90);
    g.fillStyle = '#ffedbd'; g.beginPath(); g.moveTo(32, 66); g.lineTo(44, 66); g.lineTo(49, 80); g.lineTo(27, 80); g.fill();
    g.fillStyle = '#4a240f'; g.fillRect(37, 80, 2, 34); g.fillRect(22, 112, 34, 3);
    g.fillStyle = '#4a240faa'; g.fillRect(0, 122, 100, 30);
  }
  if (kind === 'nets') {
    g.fillStyle = '#ffe9c466'; g.fillRect(0, 72, 100, 78);
    for (let i = 0; i < 26; i++) { g.fillStyle = `rgba(120,70,30,${0.05 + r() * 0.12})`; g.fillRect(i * 4, 72, 1.6, 78); }
  }
  if (kind === 'blind') {
    const cream = g.createLinearGradient(0, 0, 0, 84);
    cream.addColorStop(0, '#b87d41'); cream.addColorStop(1, '#e7b06a');
    g.fillStyle = cream; g.fillRect(0, 0, 100, 84);
    g.fillStyle = '#7b4a22'; g.fillRect(0, 82, 100, 2.5); g.fillRect(49.6, 84, 0.8, 10);
  }
  // The curtains, in folds that thin and thicken: lit through from behind, darkest where they gather.
  const [cr, cg, cb] = cloth;
  const curtain = (from: number, wide: (v: number) => number, side: number): void => {
    const folds = 7;
    for (let v = 0; v < 150; v += 2) {
      const full = wide(v / 150);
      for (let i = 0; i < 28; i++) {
        const u = i / 28, fold = 0.5 + 0.5 * Math.sin(u * folds * 6.283 + Math.sin(v * 0.02 + side) * 0.5);
        const lit = 0.35 + fold * 0.9;
        g.fillStyle = `rgb(${cr * lit},${cg * lit},${cb * lit})`;
        g.fillRect(side < 0 ? from + u * full : from - (u + 1 / 28) * full, v, full / 28 + 0.4, 2.3);
      }
    }
  };
  if (kind === 'drawn') { curtain(0, () => 49, -1); curtain(100, () => 48.5, 1); }
  else {
    // Tied back at three fifths of the way down.
    const tied = (v: number): number => (v < 0.62 ? 24 - 13 * Math.pow(v / 0.62, 2.2) : 11 + 6 * (v - 0.62) / 0.38);
    curtain(0, tied, -1); curtain(100, tied, 1);
  }
  g.fillStyle = `rgb(${cr * 0.55},${cg * 0.55},${cb * 0.55})`;
  g.fillRect(0, 0, 100, 9);
  for (let i = 0; i < 12; i++) { g.beginPath(); g.ellipse(4.2 + i * 8.4, 9, 4.2, 5, 0, 0, Math.PI); g.fill(); }
  g.restore();
}

export function canvasTexture(c: HTMLCanvasElement): CanvasTexture {
  const tex = new CanvasTexture(c);
  tex.colorSpace = SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

const CELLS: Inside[] = ['open', 'drawn', 'nets', 'blind', 'drawn', 'dark', 'dark', 'dark'];
/** The neighbours' windows, all in one picture: each a sash with what is behind it. */
function paintWindows(): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 192;
  const g = c.getContext('2d')!;
  const cloths: [number, number, number][] = [[70, 82, 52], [150, 74, 36], [104, 32, 26], [120, 92, 52], [92, 62, 88]];
  CELLS.forEach((kind, i) => {
    const x = i * 128, lit = kind !== 'dark';
    paintInside(g, x, 0, 128, 192, kind, 40 + i, cloths[i % cloths.length]);
    // The sashes: white paint, dark against a lit room. Six panes over six.
    g.fillStyle = lit ? '#6d5138' : '#8d8d8a';
    g.fillRect(x, 0, 9, 192); g.fillRect(x + 119, 0, 9, 192); g.fillRect(x, 0, 128, 9); g.fillRect(x, 181, 128, 11); g.fillRect(x, 92, 128, 8);
    for (const f of [1 / 3, 2 / 3]) g.fillRect(x + 128 * f - 1.5, 0, 3, 192);
    for (const f of [0.25, 0.75]) g.fillRect(x, 192 * f - 1.5, 128, 3);
  });
  return canvasTexture(c);
}

export interface House { x: number; z: number; yaw: number; w: number; seed: number }

/** What the houses across the road and next door are built of, made once for them all. */
export interface Neighbours { add(parent: Group, house: House): void }

export function neighbours(mats: Materials, slate: Material, white: Material): Neighbours {
  const brick = mats.brick as MeshStandardMaterial, { stone } = mats;
  const tint = (from: MeshStandardMaterial, to: number): MeshStandardMaterial => { const m = from.clone(); m.color.set(to); return m; };
  // Brick of three makes, and one house in stucco.
  const walls = [brick, tint(brick, 0xc9b79a), new MeshStandardMaterial({ color: 0x8d8371, roughness: 0.9 }), tint(brick, 0xe0c0a8)];
  const clay = mats.wood(0x7a3a22, 0.2), doors = [0x1c3327, 0x5a1a16, 0x1b2538, 0x17130f].map((c) => mats.wood(c, 0.7));
  const view = new MeshBasicMaterial({ map: paintWindows() });
  view.color.setScalar(0.8);
  const pane = (cell: number, w: number, h: number): BufferGeometry => {
    const g = new PlaneGeometry(w, h), uv = g.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setX(i, (cell + 0.01 + uv.getX(i) * 0.98) / CELLS.length);
    return g;
  };
  return {
    // A house of two floors and an attic, its front at z = 0 looking toward +z.
    add(parent, { x, z, yaw, w, seed }) {
      const g = new Group(), r = seeded(seed), h = w / 2, D = 8.5, EAVES = 6.1 + r() * 0.7, wall = walls[Math.floor(r() * walls.length)];
      block(g, wall, -h, h, GROUND, EAVES, -D, 0);
      block(g, stone, -h - 0.04, h + 0.04, GROUND, 0.1, -D, 0.05);
      if (r() < 0.6) block(g, stone, -h, h, 3.1, 3.24, -0.1, 0.05);
      block(g, white, -h - 0.12, h + 0.12, EAVES - 0.08, EAVES + 0.06, -D - 0.1, 0.16);
      block(g, white, -h - 0.28, h + 0.28, EAVES + 0.06, EAVES + 0.18, -D - 0.26, 0.32);
      const rise = 2.5 + r() * 0.8;
      add(g, hipRoof(w + 0.6, D + 0.6, rise), slate, { y: EAVES + 0.18, z: -D / 2 });
      for (const s of [-1, 1]) chimney(g, wall, stone, clay, s * (h - 0.7), -D / 2 - 0.4, EAVES, EAVES + rise + 0.9, 0.95, 3);
      const door = (r() < 0.5 ? -1 : 1) * w * 0.31, bays = [-w * 0.31, 0, w * 0.31];
      const window = (at: number, y0: number, ww: number, hh: number): void => {
        const cell = r() < 0.4 ? Math.floor(r() * 5) : 5 + Math.floor(r() * 3);
        add(g, pane(cell, ww, hh), view, { x: at, y: y0 + hh / 2, z: 0.012, cast: false, receive: false });
        for (const s of [-1, 1]) block(g, white, at + s * (ww / 2 + 0.035) - 0.035, at + s * (ww / 2 + 0.035) + 0.035, y0, y0 + hh, 0, 0.03, false);
        block(g, stone, at - ww / 2 - 0.16, at + ww / 2 + 0.16, y0 - 0.1, y0, 0, 0.12, false);
        block(g, stone, at - ww / 2 - 0.12, at + ww / 2 + 0.12, y0 + hh, y0 + hh + 0.24, 0, 0.035, false);
      };
      for (const at of bays) {
        window(at, 3.95, 1.1, 1.6);
        if (at !== door) window(at, 0.65, 1.25, 1.9);
      }
      // The door in its white doorcase, over two steps.
      block(g, doors[Math.floor(r() * doors.length)], door - 0.47, door + 0.47, 0, 2.08, 0, 0.03, false);
      for (const s of [-1, 1]) block(g, white, door + s * 0.62 - 0.13, door + s * 0.62 + 0.13, 0, 2.35, 0, 0.14, false);
      block(g, white, door - 0.85, door + 0.85, 2.35, 2.62, 0, 0.18, false);
      block(g, white, door - 0.98, door + 0.98, 2.62, 2.74, 0, 0.42);
      add(g, pane(1, 0.96, 0.24), view, { x: door, y: 2.22, z: 0.05, cast: false, receive: false });
      block(g, stone, door - 0.8, door + 0.8, GROUND, -0.01, 0, 0.7);
      block(g, stone, door - 0.95, door + 0.95, GROUND, -0.18, 0.7, 1.05);
      g.position.set(x, 0, z);
      g.rotation.y = yaw;
      parent.add(g);
    },
  };
}
