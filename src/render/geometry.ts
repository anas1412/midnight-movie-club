import { BoxGeometry, BufferAttribute, BufferGeometry, LatheGeometry, Mesh, Vector2, type Curve, type Material, type Object3D, type Vector3 } from 'three';

export function worldUV<T extends BufferGeometry>(geometry: T, metresPerTile = 1): T {
  const pos = geometry.getAttribute('position');
  if (!geometry.getAttribute('normal')) geometry.computeVertexNormals();
  const { array: way } = geometry.getAttribute('normal'), { array: at } = pos;
  const uv = new Float32Array(pos.count * 2);
  const s = 1 / metresPerTile;
  for (let i = 0; i < pos.count; i++) {
    const ax = Math.abs(way[i * 3]), ay = Math.abs(way[i * 3 + 1]), az = Math.abs(way[i * 3 + 2]);
    const x = at[i * 3], y = at[i * 3 + 1], z = at[i * 3 + 2];
    if (ay >= ax && ay >= az) { uv[i * 2] = x * s; uv[i * 2 + 1] = z * s; }
    else if (ax >= az) { uv[i * 2] = z * s; uv[i * 2 + 1] = y * s; }
    else { uv[i * 2] = x * s; uv[i * 2 + 1] = y * s; }
  }
  geometry.setAttribute('uv', new BufferAttribute(uv, 2));
  return geometry;
}

interface Rounding { ways: Float64Array; sides: Int8Array }
const roundings = new Map<number, Rounding>();
const roundingOf = (segments: number): Rounding => {
  let of = roundings.get(segments);
  if (!of) {
    const parts = segments * 2 + 1, from = new BoxGeometry(1, 1, 1, parts, parts, parts).toNonIndexed().getAttribute('position').array, half = 0.5 / parts;
    of = { ways: new Float64Array(from.length), sides: Int8Array.from(from, Math.sign) };
    for (let i = 0; i < from.length; i += 3) {
      const x = from[i] - of.sides[i] * half, y = from[i + 1] - of.sides[i + 1] * half, z = from[i + 2] - of.sides[i + 2] * half, per = 1 / (Math.sqrt(x * x + y * y + z * z) || 1);
      of.ways[i] = x * per; of.ways[i + 1] = y * per; of.ways[i + 2] = z * per;
    }
    roundings.set(segments, of);
  }
  return of;
};

export function roundedBox(w: number, h: number, d: number, segments: number, radius: number): BufferGeometry {
  const { ways, sides } = roundingOf(segments), r = Math.min(w / 2, h / 2, d / 2, radius), reach = [w * 0.5 - r, h * 0.5 - r, d * 0.5 - r], at = new Float32Array(ways.length);
  for (let i = 0; i < at.length; i++) at[i] = reach[i % 3] * sides[i] + ways[i] * r;
  return new BufferGeometry().setAttribute('position', new BufferAttribute(at, 3)).setAttribute('normal', new BufferAttribute(new Float32Array(ways), 3));
}

export function rbox(w: number, h: number, d: number, radius = 0.015, tile = 1): BufferGeometry {
  const r = Math.min(radius, w / 2 - 1e-4, h / 2 - 1e-4, d / 2 - 1e-4);
  return worldUV(roundedBox(w, h, d, r > 0.04 ? 4 : r > 0.012 ? 2 : 1, r), tile);
}

export function turned(profile: [number, number][], segments = 24): LatheGeometry {
  const onAxis = ([r]: [number, number]): boolean => r < 1e-6;
  if (onAxis(profile[0]) && onAxis(profile[profile.length - 1])) {
    const area = profile.reduce((sum, [r, y], i) => { const [q, z] = profile[(i + 1) % profile.length]; return sum + r * z - q * y; }, 0);
    if (area < 0) profile = [...profile].reverse();
  }
  return new LatheGeometry(profile.map(([r, y]) => new Vector2(r, y)), segments);
}

export function mould(w: number, d: number, profile: [number, number][]): BufferGeometry {
  const pos: number[] = [];
  for (let i = 0; i < profile.length - 1; i++) {
    const [o, y] = profile[i], [p, u] = profile[i + 1];
    for (let side = 0; side < 4; side++) {
      const [a, b] = side % 2 ? [d / 2, w / 2] : [w / 2, d / 2], c = [1, 0, -1, 0][side], s = [0, 1, 0, -1][side];
      const at = (x: number, h: number, z: number): void => { pos.push(x * c + z * s, h, z * c - x * s); };
      at(-a - o, y, b + o); at(a + o, y, b + o); at(a + p, u, b + p);
      at(-a - o, y, b + o); at(a + p, u, b + p); at(-a - p, u, b + p);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.computeVertexNormals();
  return worldUV(g);
}

export function finer(g: BufferGeometry, times: number): BufferGeometry {
  const uv = g.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * times, uv.getY(i) * times);
  return g;
}

export function frame(w: number, h: number, profile: [number, number][]): BufferGeometry {
  return worldUV(mould(w, h, profile).rotateX(Math.PI / 2));
}

export function drawn(curve: Curve<Vector3>, side: Vector3, radius: (u: number, a: number) => number, steps: number, round: number): BufferGeometry {
  const pos: number[] = [], uv: number[] = [], idx: number[] = [], long = curve.getLength();
  for (let i = 0; i <= steps; i++) {
    const u = i / steps, at = curve.getPointAt(u), to = curve.getTangentAt(u), up = to.clone().cross(side).normalize();
    for (let j = 0; j <= round; j++) {
      const a = (j / round) * Math.PI * 2, r = radius(u, a), c = Math.cos(a) * r, s = Math.sin(a) * r;
      pos.push(at.x + side.x * c + up.x * s, at.y + side.y * c + up.y * s, at.z + side.z * c + up.z * s);
      uv.push((j / round) * r * Math.PI * 2, u * long);
    }
  }
  for (let i = 0; i < steps; i++) for (let j = 0; j < round; j++) {
    const a = i * (round + 1) + j, b = a + 1, c = a + round + 1, d = c + 1;
    idx.push(a, b, c, b, d, c);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

export interface Place {
  x?: number; y?: number; z?: number;
  rx?: number; ry?: number; rz?: number;
  cast?: boolean; receive?: boolean;
}

export function add(parent: Object3D, geometry: BufferGeometry, material: Material, p: Place = {}): Mesh {
  const m = new Mesh(geometry, material);
  m.position.set(p.x ?? 0, p.y ?? 0, p.z ?? 0);
  m.rotation.set(p.rx ?? 0, p.ry ?? 0, p.rz ?? 0);
  m.castShadow = p.cast ?? true;
  m.receiveShadow = p.receive ?? true;
  parent.add(m);
  return m;
}

export function drape(width: number, height: number, folds: number, depth = 0.06, gather = 0.25): BufferGeometry {
  const sx = folds * 10, sy = 8;
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  for (let j = 0; j <= sy; j++) {
    const t = j / sy;
    for (let i = 0; i <= sx; i++) {
      const s = i / sx;
      const phase = s * folds * Math.PI * 2;
      const flare = 1 - gather + gather * t;
      pos.push((s - 0.5) * width * flare, -t * height, Math.sin(phase) * depth * (0.5 + 0.5 * t) + Math.sin(phase * 0.37 + 1) * depth * 0.3);
      uv.push(s * width * 2.2, t * height);
    }
  }
  for (let j = 0; j < sy; j++) for (let i = 0; i < sx; i++) {
    const a = j * (sx + 1) + i, b = a + 1, c = a + sx + 1, d = c + 1;
    idx.push(a, c, b, b, c, d);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
