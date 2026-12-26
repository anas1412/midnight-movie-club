/**
 * Signed distance shapes. A character's body is the smooth union of a few
 * dozen of these, each tied to one bone.
 */
export type V3 = [number, number, number];

export interface PrimOptions {
  /** Radius of the smooth blend with neighbouring shapes, in metres. */
  k?: number;
  /** Surface colour, sRGB hex. */
  color?: number;
  /** Fur length here, as a fraction of the character's longest fur. */
  fur?: number;
  /** Colours the surface but adds no volume. */
  paint?: boolean;
  /** Rotation of an ellipsoid, XYZ Euler angles. */
  rot?: V3;
  /** Directions of an ellipsoid's own x, y and z, instead of `rot`. */
  axes?: [V3, V3, V3];
  /** Hollows out what is there instead of adding to it, and colours the hollow: the cup of an ear. List it after what it cuts. */
  carve?: boolean;
  /** Small enough to need a finer mesh than the body: hands and feet. */
  fine?: boolean;
  /** The bone that moves it, where that is a joint of the bone it belongs to: a finger of a hand. */
  joint?: string;
  /** Where one piece bends in its own length, as a feather does: the bone that moves the rest of it, from this far along `way`. */
  bend?: { joint: string; from: V3; way: V3 };
}

export interface Prim {
  name: string;
  bone: string;
  paint: boolean;
  k: number;
  color: number;
  fur: number;
  fine: boolean;
  carve: boolean;
  joint?: string; bend?: PrimOptions['bend'];
  /** Which side of the body it belongs to: +1 is the character's left (+X). */
  side: -1 | 0 | 1;
  /** The two ends of a capsule: where a sleeve starts and where it stops. */
  ends?: [V3, V3];
  /** A capsule's radius at each end. */
  radii?: [number, number];
  dist(x: number, y: number, z: number): number;
  /** For a stretch of a tail: how far along the whole of it a point is, in bones from the root. */
  along?(x: number, y: number, z: number): number;
  min: V3; max: V3;
}

const sideOf = (x: number): -1 | 0 | 1 => (x > 0.03 ? 1 : x < -0.03 ? -1 : 0);

/** A capsule from `a` to `b` whose radius goes from `ra` to `rb`. */
export function capsule(name: string, bone: string, a: V3, b: V3, ra: number, rb: number, o: PrimOptions = {}): Prim {
  const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2];
  const len2 = Math.max(bx * bx + by * by + bz * bz, 1e-9), r = Math.max(ra, rb);
  return {
    name, bone, paint: o.paint ?? false, k: o.k ?? 0.04, color: o.color ?? 0xffffff, fur: o.fur ?? 1, fine: o.fine ?? false, carve: o.carve ?? false,
    joint: o.joint, bend: o.bend, side: sideOf((a[0] + b[0]) / 2), ends: [a, b], radii: [ra, rb],
    min: [Math.min(a[0], b[0]) - r, Math.min(a[1], b[1]) - r, Math.min(a[2], b[2]) - r],
    max: [Math.max(a[0], b[0]) + r, Math.max(a[1], b[1]) + r, Math.max(a[2], b[2]) + r],
    dist(x, y, z) {
      const px = x - a[0], py = y - a[1], pz = z - a[2];
      let h = (px * bx + py * by + pz * bz) / len2;
      h = h < 0 ? 0 : h > 1 ? 1 : h;
      const dx = px - bx * h, dy = py - by * h, dz = pz - bz * h;
      return Math.sqrt(dx * dx + dy * dy + dz * dz) - (ra + (rb - ra) * h);
    },
  };
}

/** An ellipsoid centred on `c` with radii `r`, optionally rotated. */
export function ellipsoid(name: string, bone: string, c: V3, r: V3, o: PrimOptions = {}): Prim {
  const [ex, ey, ez] = o.rot ?? [0, 0, 0];
  const cx = Math.cos(ex), sx = Math.sin(ex), cy = Math.cos(ey), sy = Math.sin(ey), cz = Math.cos(ez), sz = Math.sin(ez);
  // Rows of the inverse (transposed) rotation matrix for R = Rx * Ry * Rz.
  const m = o.axes ? o.axes.flat() : [
    cy * cz, cx * sz + sx * sy * cz, sx * sz - cx * sy * cz,
    -cy * sz, cx * cz - sx * sy * sz, sx * cz + cx * sy * sz,
    sy, -sx * cy, cx * cy,
  ];
  const big = Math.max(r[0], r[1], r[2]);
  return {
    name, bone, paint: o.paint ?? false, k: o.k ?? 0.04, color: o.color ?? 0xffffff, fur: o.fur ?? 1, fine: o.fine ?? false, carve: o.carve ?? false,
    joint: o.joint, bend: o.bend, side: sideOf(c[0]),
    min: [c[0] - big, c[1] - big, c[2] - big], max: [c[0] + big, c[1] + big, c[2] + big],
    dist(x, y, z) {
      const px = x - c[0], py = y - c[1], pz = z - c[2];
      const qx = (m[0] * px + m[1] * py + m[2] * pz) / r[0];
      const qy = (m[3] * px + m[4] * py + m[5] * pz) / r[1];
      const qz = (m[6] * px + m[7] * py + m[8] * pz) / r[2];
      const k0 = Math.sqrt(qx * qx + qy * qy + qz * qz);
      if (k0 < 1e-6) return -Math.min(r[0], r[1], r[2]);
      const k1 = Math.sqrt((qx / r[0]) ** 2 + (qy / r[1]) ** 2 + (qz / r[2]) ** 2);
      return (k0 * (k0 - 1)) / k1;
    },
  };
}

/** A solid made of blended shapes. */
export interface Field {
  prims: Prim[];
}

const FAR = 1e3;

/** Two solids blended into one, and one cut out of the other, the corner between them eased over `k`. */
const join = (d: number, e: number, k: number): number => { const h = Math.max(k - Math.abs(d - e), 0) / k; return Math.min(d, e) - h * h * k * 0.25; };
const cut = (d: number, e: number, k: number): number => { const h = Math.max(k - Math.abs(d + e), 0) / k; return Math.max(d, -e) + h * h * k * 0.25; };

export function fieldAt(f: Field, x: number, y: number, z: number): number {
  let d = FAR;
  for (const p of f.prims) {
    if (p.paint) continue;
    const m = p.k + 0.08;
    if (x < p.min[0] - m || x > p.max[0] + m || y < p.min[1] - m || y > p.max[1] + m || z < p.min[2] - m || z > p.max[2] + m) continue;
    const e = p.dist(x, y, z);
    d = p.carve ? cut(d, e, p.k) : join(d, e, p.k);
  }
  return d;
}

export interface Grid {
  nx: number; ny: number; nz: number;
  ox: number; oy: number; oz: number;
  cell: number;
  data: Float32Array;
}

/** Samples a field on a regular grid that encloses it. */
export function sample(f: Field, cell: number): Grid {
  const solid = f.prims.filter((p) => !p.paint), adds = solid.filter((p) => !p.carve);
  const lo: V3 = [Infinity, Infinity, Infinity], hi: V3 = [-Infinity, -Infinity, -Infinity];
  for (const p of adds) for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], p.min[i]); hi[i] = Math.max(hi[i], p.max[i]); }
  const pad = cell * 3;
  const ox = lo[0] - pad, oy = lo[1] - pad, oz = lo[2] - pad;
  const nx = Math.ceil((hi[0] + pad - ox) / cell) + 1, ny = Math.ceil((hi[1] + pad - oy) / cell) + 1, nz = Math.ceil((hi[2] + pad - oz) / cell) + 1;
  const data = new Float32Array(nx * ny * nz).fill(FAR);
  for (const p of solid) {
    const m = p.k + cell * 2;
    const x0 = Math.max(0, Math.floor((p.min[0] - m - ox) / cell)), x1 = Math.min(nx - 1, Math.ceil((p.max[0] + m - ox) / cell));
    const y0 = Math.max(0, Math.floor((p.min[1] - m - oy) / cell)), y1 = Math.min(ny - 1, Math.ceil((p.max[1] + m - oy) / cell));
    const z0 = Math.max(0, Math.floor((p.min[2] - m - oz) / cell)), z1 = Math.min(nz - 1, Math.ceil((p.max[2] + m - oz) / cell));
    for (let z = z0; z <= z1; z++) for (let y = y0; y <= y1; y++) {
      let i = (z * ny + y) * nx + x0;
      for (let x = x0; x <= x1; x++, i++) {
        const e = p.dist(ox + x * cell, oy + y * cell, oz + z * cell), d = data[i];
        data[i] = p.carve ? cut(d, e, p.k) : join(d, e, p.k);
      }
    }
  }
  return { nx, ny, nz, ox, oy, oz, cell, data };
}
