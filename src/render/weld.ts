import { BufferAttribute, type BufferGeometry } from 'three';

export function weld(geometry: BufferGeometry): BufferGeometry {
  const names = Object.keys(geometry.attributes), held = names.map((name) => geometry.getAttribute(name) as BufferAttribute);
  const bits = held.map(({ array: a }) => new Uint32Array(a.buffer, a.byteOffset, a.byteLength / 4)), sizes = held.map((a) => a.itemSize);
  const count = held[0].count, size = 2 ** Math.ceil(Math.log2(Math.max(8, count * 2))), table = new Int32Array(size).fill(-1), kept = new Uint32Array(count), goes = new Uint32Array(count);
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
  const index = geometry.index, corners = index ? index.count : count, joined = many > 65535 ? new Uint32Array(corners) : new Uint16Array(corners);
  for (let i = 0; i < corners; i++) joined[i] = goes[index ? index.getX(i) : i];
  held.forEach((from, a) => {
    const n = sizes[a], to = new Float32Array(many * n);
    for (let i = 0; i < many; i++) for (let c = 0; c < n; c++) to[i * n + c] = from.array[kept[i] * n + c];
    geometry.setAttribute(names[a], new BufferAttribute(to, n));
  });
  return geometry.setIndex(new BufferAttribute(joined, 1));
}
