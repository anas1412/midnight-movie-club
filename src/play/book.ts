import { BufferGeometry, Float32BufferAttribute, Group } from 'three';
import { add, rbox } from '../render/geometry';
import type { Materials } from '../render/materials/library';
import { BOOKS } from './books';

/** An open book's size: each page's width, its height, and how thick each half of it is. */
export const PAGE = { w: 0.118, h: 0.172, thick: 0.011 };

/** The top of one half of an open book, from the fold out: it rises from the gutter and falls to the edge. `side` is 1 for the right-hand page. */
export function leaf(side: 1 | -1, w = PAGE.w, h = PAGE.h, thick = PAGE.thick, steps = 12): BufferGeometry {
  const pos: number[] = [], uv: number[] = [], index: number[] = [];
  const high = (u: number): number => thick * (0.35 + 0.65 * Math.sin(Math.PI * Math.min(1, 0.12 + u * 0.75)) ** 0.7);
  for (let i = 0; i <= steps; i++) for (const v of [0, 1]) {
    const u = i / steps;
    pos.push(side * u * w, high(u), (0.5 - v) * h);
    uv.push(side > 0 ? u : 1 - u, v);
  }
  for (let i = 0; i < steps; i++) { const a = i * 2; if (side > 0) index.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); else index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/** A book open on its back at the origin, as it is held: its foot is toward -z, where its reader is. */
export function openBook(mats: Materials, which: number): Group {
  const g = new Group(), cover = mats.leather(BOOKS[which]?.color ?? 0x5e1a15), lying = new Group();
  lying.rotation.y = Math.PI;
  for (const s of [1, -1] as const) {
    add(lying, rbox(PAGE.w + 0.005, 0.0035, PAGE.h + 0.008, 0.001), cover, { x: s * (PAGE.w / 2 + 0.002), y: -0.002 });
    add(lying, rbox(PAGE.w - 0.002, PAGE.thick * 0.6, PAGE.h - 0.002, 0.002), mats.paper, { x: s * PAGE.w / 2, y: PAGE.thick * 0.3, cast: false });
    add(lying, leaf(s), mats.paper, { cast: false });
    // Lines of print, too small to read from across the room.
    for (let i = 0; i < 9; i++) add(lying, rbox(PAGE.w * (i === 8 ? 0.4 : 0.7), 0.0006, 0.0022, 0.0002), mats.felt(0x5a4632), { x: s * PAGE.w * (i === 8 ? 0.4 : 0.52), y: PAGE.thick + 0.0003, z: -PAGE.h * 0.36 + i * 0.0145, cast: false });
  }
  g.add(lying);
  return g;
}
