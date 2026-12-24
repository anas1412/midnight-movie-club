import { BufferAttribute, BufferGeometry, CatmullRomCurve3, Shape, ShapeGeometry, SphereGeometry, TubeGeometry, Vector3, type Group, type Material } from 'three';
import { add, worldUV } from './geometry';

// What an upholsterer does, as geometry: stuffed pads with a crown, a padded shell carried round a
// chair's back and arms, deep buttoning and fluting pressed into it, piping, and rows of brass nails.

/** A place on a plan: where it is, which way is outwards from the sitter, and how far along the line it is. */
export interface Station { x: number; z: number; nx: number; nz: number; s: number }
/** A point of a cross-section: how far outwards from the plan's line, and how high. */
export type Out = [out: number, y: number];

/** A line on the floor through `points`, resampled every `step`, its outward side on the left of the way it runs. */
export function plan(points: [number, number][], step: number, smooth = false): Station[] {
  const curve = new CatmullRomCurve3(points.map(([x, z]) => new Vector3(x, 0, z)), false, smooth ? 'centripetal' : 'catmullrom', smooth ? 0.5 : 0);
  const length = curve.getLength(), n = Math.max(1, Math.round(length / step)), at = new Vector3(), to = new Vector3();
  curve.arcLengthDivisions = 800; curve.updateArcLengths();
  return Array.from({ length: n + 1 }, (_, i) => {
    curve.getPointAt(i / n, at); curve.getTangentAt(i / n, to);
    return { x: at.x, z: at.z, nx: to.z, nz: -to.x, s: (i / n) * length };
  });
}

/** A U on the floor, open to +z: `half` its half width, from `front` to `back`, its corners rounded by `r`. It runs from the sitter's right (-x) round to their left. */
export function horseshoe(half: number, front: number, back: number, r: number): [number, number][] {
  const out: [number, number][] = [], arc = 6;
  const side = (n: number): void => { for (let i = 0; i < n; i++) out.push([-half, front + ((back + r - front) * i) / n]); };
  side(6);
  for (let i = 0; i <= arc; i++) { const a = (i / arc) * (Math.PI / 2); out.push([-half + r - r * Math.cos(a), back + r - r * Math.sin(a)]); }
  for (let i = 1; i < 8; i++) out.push([-half + r + ((half - r) * 2 * i) / 8, back]);
  return [...out, ...out.slice(0, 6 + arc + 1).reverse().map(([x, z]): [number, number] => [-x, z])];
}

/** The cross-section of a rolled arm or back: up the inside from `foot`, leaning out by `lean`, round a roll of radius `r` whose top is at `top`, and down the outside to `hem`. */
export function rolled(foot: number, top: number, hem: number, r: number, lean: number, fine = 0.022): { points: Out[]; inside: number } {
  const line: Out[] = [], cx = lean + r, cy = top - r, go = (a: Out, b: Out, step: number): void => {
    const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / step));
    for (let i = 0; i < n; i++) line.push([a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n]);
  };
  go([0, foot], [lean, cy], fine);
  // Over the top and three quarters of the way round, tucked in under itself.
  const turns = Math.max(8, Math.round((r * Math.PI * 1.28) / fine));
  for (let i = 0; i <= turns; i++) { const a = Math.PI - (i / turns) * Math.PI * 1.28; line.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); }
  const last = line[line.length - 1], out = last[0] - 0.012;
  go([out, last[1] - 0.03], [out + 0.012, hem], 0.12);
  line.push([out + 0.012, hem]);
  return { points: line, inside: Math.hypot(lean, cy - foot) + (r * Math.PI) / 2 };
}

/** The plan's line `out` from itself, seen from above: the outline of what a shell carries at that distance. */
export function outline(line: Station[], out: number): [number, number][] {
  return line.map((at) => [at.x + at.nx * out, at.z + at.nz * out]);
}

/**
 * Carries a cross-section along a plan. The grain is laid out from the plan's middle, each height of the
 * section by its own length: round a corner the outside is far longer than the plan's line. `press` moves the surface out along its own normal (in, below 0) at a place: metres along the plan, and round the section. */
export function shell(line: Station[], section: (at: Station) => Out[], press?: (s: number, t: number) => number, tile = 1): BufferGeometry {
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  const sections = line.map(section), n = sections[0].length, mid = line.length >> 1;
  /** How far along its own line each point of the section is, at every station, from the middle one. */
  const along = line.map(() => new Float64Array(n));
  const step = (i: number, j: number, k: number): number => {
    const a = line[i], b = line[k], o = sections[i][j][0], p = sections[k][j][0];
    return Math.hypot(b.x + b.nx * p - a.x - a.nx * o, b.z + b.nz * p - a.z - a.nz * o);
  };
  for (let i = mid + 1; i < line.length; i++) for (let j = 0; j < n; j++) along[i][j] = along[i - 1][j] + step(i - 1, j, i);
  for (let i = mid - 1; i >= 0; i--) for (let j = 0; j < n; j++) along[i][j] = along[i + 1][j] - step(i, j, i + 1);
  line.forEach((at, k) => {
    const pts = sections[k];
    let t = 0;
    pts.forEach(([o, y], i) => {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      if (i) t += Math.hypot(o - pts[i - 1][0], y - pts[i - 1][1]);
      // Left of the way the section runs is the side one sees.
      const d = press ? press(at.s, t) : 0, out = o - ((b[1] - a[1]) / l) * d, up = y + ((b[0] - a[0]) / l) * d;
      pos.push(at.x + at.nx * out, up, at.z + at.nz * out);
      uv.push(along[k][i] / tile, t / tile);
    });
  });
  for (let i = 0; i < line.length - 1; i++) for (let j = 0; j < n - 1; j++) {
    const a = i * n + j, b = a + 1, c = a + n, d = c + 1;
    idx.push(a, c, b, b, c, d);
  }
  return finish(pos, uv, idx);
}

function finish(pos: number[], uv: number[] | null, idx: number[]): BufferGeometry {
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  if (uv) g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/**
 * Deep buttoning: diamonds stuffed `high` between buttons `across` apart in rows `up` apart, the first
 * row `from` up the section and `rows` of them. Under the first row the cloth runs down in straight pleats.
 */
export function buttoned(across: number, up: number, from: number, rows: number, high: number): (s: number, t: number) => number {
  const swell = (p: number): number => Math.abs(Math.sin(Math.PI * p));
  return (s, t) => {
    const a = s / across, b = (t - from) / up;
    if (b > rows - 1) return high * 0.9 * swell(a - (rows - 1) / 2) ** 0.4 * Math.max(0, 1 - (b - rows + 1) / 1.6);
    if (b < 0) return high * 0.85 * swell(a) ** 0.4 * Math.min(1, 1 + b * 0.15);
    return high * (swell(a - b / 2) * swell(a + b / 2)) ** 0.42 - 0.004;
  };
}

/** Where buttoned() has its buttons, as places along the plan and round the section. */
export function* buttons(across: number, up: number, from: number, rows: number, length: number): Generator<[number, number]> {
  for (let j = 0; j < rows; j++) for (let s = (j % 2) * across * 0.5; s <= length; s += across) if (s > 0.03 && s < length - 0.03) yield [s, from + j * up];
}

/** The point of a shell at (s, t), and the way its surface faces there. */
export function onShell(line: Station[], section: (at: Station) => Out[], s: number, t: number): { at: Vector3; face: Vector3 } {
  let k = 1;
  while (k < line.length - 1 && line[k].s < s) k++;
  const a = line[k - 1], b = line[k], f = (s - a.s) / (b.s - a.s), mix = (p: number, q: number): number => p + (q - p) * f;
  const w = { x: mix(a.x, b.x), z: mix(a.z, b.z), nx: mix(a.nx, b.nx), nz: mix(a.nz, b.nz), s };
  const pts = section(w);
  let i = 1, run = 0;
  for (; i < pts.length - 1; i++) { const l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); if (run + l >= t) break; run += l; }
  const p = pts[i - 1], q = pts[i], l = Math.hypot(q[0] - p[0], q[1] - p[1]), g = (t - run) / l;
  const o = p[0] + (q[0] - p[0]) * g, y = p[1] + (q[1] - p[1]) * g, fo = -(q[1] - p[1]) / l;
  return { at: new Vector3(w.x + w.nx * o, y, w.z + w.nz * o), face: new Vector3(w.nx * fo, (q[0] - p[0]) / l, w.nz * fo) };
}

/** The outline of a cross-section, closed at its foot, seen from the front end of an arm. `side` 1 is the arm on +x. */
export function facing(points: Out[], side: 1 | -1, tile = 1): BufferGeometry {
  const s = new Shape();
  // Straight down to the hem on the sitter's side too.
  s.moveTo(side * points[0][0], points[points.length - 1][1]);
  for (const [o, y] of points) s.lineTo(side * o, y);
  s.closePath();
  return worldUV(new ShapeGeometry(s), tile);
}

/** A stuffed pad: a box with every edge rounded by `r`, swollen by `crown` in the middle of each face, and then pulled about by `shape`. */
export function pad(w: number, h: number, d: number, r: number, crown = 0, shape?: (p: Vector3) => void, tile = 1, fine: number | [number, number, number] = 0.09): BufferGeometry {
  const half = [w / 2, h / 2, d / 2], R = Math.min(r, ...half.map((v) => v - 1e-4)), K = 3;
  // Places along one axis: close together round the edges, even between them.
  const line = half.map((H, i) => {
    const inner = H - R, n = Math.max(2, Math.round((inner * 2) / (typeof fine === 'number' ? fine : fine[i]))), out: number[] = [];
    for (let i = K; i > 0; i--) out.push(-inner - R * Math.tan((i / K) * (Math.PI / 4)));
    for (let i = 0; i <= n; i++) out.push(-inner + (inner * 2 * i) / n);
    for (let i = 1; i <= K; i++) out.push(inner + R * Math.tan((i / K) * (Math.PI / 4)));
    return out;
  });
  const pos: number[] = [], idx: number[] = [], seen = new Map<string, number>(), p = new Vector3();
  const vertex = (c: number[]): number => {
    const key = c.map((v) => Math.round(v * 1e5)).join();
    const had = seen.get(key);
    if (had !== undefined) return had;
    const core = c.map((v, i) => Math.max(-(half[i] - R), Math.min(half[i] - R, v))), off = c.map((v, i) => v - core[i]), l = Math.hypot(...off) || 1;
    const q = core.map((v, i) => v + (off[i] / l) * R), u = q.map((v, i) => v / half[i]);
    q.forEach((_, i) => { const a = u[(i + 1) % 3], b = u[(i + 2) % 3]; q[i] += crown * u[i] * (1 - a * a) * (1 - b * b); });
    p.set(q[0], q[1], q[2]);
    shape?.(p);
    seen.set(key, pos.length / 3);
    pos.push(p.x, p.y, p.z);
    return pos.length / 3 - 1;
  };
  for (let axis = 0; axis < 3; axis++) for (const side of [-1, 1]) {
    const U = line[(axis + 1) % 3], V = line[(axis + 2) % 3];
    const c = (i: number, j: number): number => { const out = [0, 0, 0]; out[axis] = side * half[axis]; out[(axis + 1) % 3] = U[i]; out[(axis + 2) % 3] = V[j]; return vertex(out); };
    for (let i = 0; i < U.length - 1; i++) for (let j = 0; j < V.length - 1; j++) {
      const q = [c(i, j), c(i + 1, j), c(i + 1, j + 1), c(i, j + 1)];
      if (side > 0) idx.push(q[0], q[1], q[2], q[0], q[2], q[3]); else idx.push(q[0], q[2], q[1], q[0], q[3], q[2]);
    }
  }
  return worldUV(finish(pos, null, idx), tile);
}

/** A cord sewn along a line. */
export function piping(points: Vector3[], closed = false, r = 0.0065, step = 0.03): BufferGeometry {
  const curve = new CatmullRomCurve3(points, closed, 'centripetal');
  return new TubeGeometry(curve, Math.max(4, Math.round(curve.getLength() / step)), r, 5, closed);
}

/** The line a pad's piping runs along, round its top edge (`up` 1) or its bottom one: `r` is the pad's own rounding. */
export function rim(w: number, h: number, d: number, r: number, up: 1 | -1): Vector3[] {
  const k = Math.SQRT1_2 * r, out: Vector3[] = [], x = w / 2 - r, z = d / 2 - r, y = up * (h / 2 - r + k);
  [[x, z, 0], [-x, z, 1], [-x, -z, 2], [x, -z, 3]].forEach(([cx, cz, q], c) => {
    for (let i = 0; i <= 3; i++) { const a = (q + i / 3) * (Math.PI / 2); out.push(new Vector3(cx + Math.cos(a) * k, y, cz + Math.sin(a) * k)); }
    const [nx, nz] = [[-x, z + k], [-x - k, -z], [x, -z - k], [x + k, z]][c], from = out[out.length - 1].clone(), to = new Vector3(nx, y, nz);
    for (let i = 1; i < 4; i++) out.push(from.clone().lerp(to, i / 4));
  });
  return out;
}

const DOME = new SphereGeometry(1, 6, 2, 0, Math.PI * 2, 0, Math.PI / 2), UP = new Vector3(0, 1, 0);
/** A round-headed stud on a surface: a brass nail, or a covered button. */
export function stud(g: Group, material: Material, at: Vector3, face: Vector3, r: number, flat = 0.6): void {
  const m = add(g, DOME, material, { cast: false });
  m.position.copy(at); m.scale.set(r, r * flat, r); m.quaternion.setFromUnitVectors(UP, face.clone().normalize());
}
/** Brass nails side by side along a line, all facing one way. */
export function nails(g: Group, material: Material, points: Vector3[], face: Vector3, gap = 0.03, r = 0.0075): void {
  const curve = new CatmullRomCurve3(points, false, 'catmullrom', 0), n = Math.max(1, Math.round(curve.getLength() / gap));
  curve.arcLengthDivisions = 400;
  for (let i = 0; i <= n; i++) stud(g, material, curve.getPointAt(i / n), face, r);
}
