import { BufferAttribute, type BufferGeometry } from 'three';

export type Sides = Record<string, { array: Float32Array; itemSize: number }>;
export interface Joined { sides: Sides; index: Uint16Array | Uint32Array }

export function join(sides: Sides, index?: ArrayLike<number>): Joined {
  const held = Object.values(sides), bits = held.map(({ array: a }) => new Uint32Array(a.buffer, a.byteOffset, a.byteLength / 4)), sizes = held.map((a) => a.itemSize);
  const count = held[0].array.length / sizes[0], size = 2 ** Math.ceil(Math.log2(Math.max(8, count * 2))), table = new Int32Array(size).fill(-1), kept = new Uint32Array(count), goes = new Uint32Array(count);
  let many = 0;
  for (let i = 0; i < count; i++) {
    let h = 0;
    for (let a = 0; a < bits.length; a++) for (let c = 0, n = sizes[a]; c < n; c++) { h = Math.imul(h ^ bits[a][i * n + c], 0x9e3779b1); h ^= h >>> 15; }
    for (h &= size - 1; ; h = (h + 1) & (size - 1)) {
      const k = table[h];
      if (k < 0) { table[h] = many; kept[many] = i; goes[i] = many++; break; }
      let same = true;
      for (let a = 0; same && a < bits.length; a++) for (let c = 0, n = sizes[a]; c < n; c++) if (bits[a][i * n + c] !== bits[a][kept[k] * n + c]) { same = false; break; }
      if (same) { goes[i] = k; break; }
    }
  }
  const corners = index ? index.length : count, joined = many > 65535 ? new Uint32Array(corners) : new Uint16Array(corners);
  for (let i = 0; i < corners; i++) joined[i] = goes[index ? index[i] : i];
  return {
    index: joined,
    sides: Object.fromEntries(Object.entries(sides).map(([name, { array, itemSize: n }]) => {
      const to = new Float32Array(many * n);
      for (let i = 0; i < many; i++) for (let c = 0; c < n; c++) to[i * n + c] = array[kept[i] * n + c];
      return [name, { array: to, itemSize: n }];
    })),
  };
}

export function wearJoined(geometry: BufferGeometry, { sides, index }: Joined): BufferGeometry {
  for (const [name, { array, itemSize }] of Object.entries(sides)) geometry.setAttribute(name, new BufferAttribute(array, itemSize));
  return geometry.setIndex(new BufferAttribute(index, 1));
}

export function weld(geometry: BufferGeometry): BufferGeometry {
  const sides = Object.fromEntries(Object.entries(geometry.attributes).map(([name, a]) => [name, { array: a.array as Float32Array, itemSize: a.itemSize }]));
  return wearJoined(geometry, join(sides, geometry.index?.array));
}
