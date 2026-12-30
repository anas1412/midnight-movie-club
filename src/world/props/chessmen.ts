import { BoxGeometry, BufferGeometry, ExtrudeGeometry, Shape, SphereGeometry, Vector2, type Path } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { smoothstep } from '../../core/math';
import type { Kind } from '../../play/chess';
import { turned, worldUV } from '../../render/geometry';

export const TALL: Record<Kind, number> = { p: 0.05, n: 0.065, b: 0.073, r: 0.056, q: 0.084, k: 0.096 };
export const BASE: Record<Kind, number> = { p: 0.0145, n: 0.0175, b: 0.0175, r: 0.0175, q: 0.019, k: 0.0195 };
const mm = (p: readonly (readonly [number, number])[]): [number, number][] => p.map(([r, y]) => [r / 1000, y / 1000]);
const foot = (r: number): [number, number][] => [[0, 0], [r - 0.6, 0], [r, 0.8], [r, 3.4], [r - 0.9, 4.6], [r - 1.6, 5], [r - 1.3, 6], [r - 1.7, 7.4], [r - 3.4, 9], [r - 5, 10]];

const bare = (g: BufferGeometry): BufferGeometry => { const out = g.index ? g.toNonIndexed() : g; for (const name of Object.keys(out.attributes)) if (!['position', 'normal', 'uv'].includes(name)) out.deleteAttribute(name); return out; };
const one = (...parts: BufferGeometry[]): BufferGeometry => { const g = mergeGeometries(parts.map(bare)); const uv = worldUV(g, 0.12); uv.computeBoundingSphere(); return uv; };
const reshaped = (g: BufferGeometry, how: (v: { x: number; y: number; z: number }) => void): BufferGeometry => {
  const p = g.getAttribute('position'), v = { x: 0, y: 0, z: 0 };
  for (let i = 0; i < p.count; i++) { v.x = p.getX(i); v.y = p.getY(i); v.z = p.getZ(i); how(v); p.setXYZ(i, v.x, v.y, v.z); }
  g.computeVertexNormals();
  return g;
};

const pawn = (): BufferGeometry => one(turned(mm([...foot(14.5), [6.2, 14], [4.9, 20], [4.6, 27], [5, 30], [8.6, 31.2], [9, 32.2], [8.4, 33.2], [5.2, 34.4], [5.6, 35.4], [7.9, 38], [8.6, 41.6], [7.9, 45.4], [5.6, 48.6], [2.6, 49.9], [0, 50]]), 32));
function rook(): BufferGeometry {
  const teeth = Array.from({ length: 6 }, (_, i) => {
    const s = new Shape(), a = (i / 6) * Math.PI * 2, b = a + 0.72;
    s.absarc(0, 0, 0.0126, a, b, false); (s as Path).absarc(0, 0, 0.0088, b, a, true);
    return new ExtrudeGeometry(s, { depth: 0.0052, bevelEnabled: true, bevelSize: 0.0003, bevelThickness: 0.0003, bevelSegments: 1, curveSegments: 6 }).rotateX(-Math.PI / 2).translate(0, 0.0506, 0);
  });
  return one(turned(mm([...foot(17.5), [10.2, 14], [8.8, 22], [8.5, 32], [9, 38], [11.6, 40.6], [12, 41.8], [11.4, 42.8], [12.2, 45], [12.8, 48], [12.8, 50.8], [8.8, 50.8], [8.6, 48], [0, 47.6]]), 36), ...teeth);
}
function bishop(): BufferGeometry {
  const g = turned(mm([...foot(17.5), [8, 15], [5.9, 24], [5.3, 34], [5.6, 39], [10.4, 40.6], [10.9, 41.8], [10.2, 43], [6.8, 44], [9, 45.4], [9.2, 46.4], [6.4, 47.6], [7.4, 48.8], ...Array.from({ length: 22 }, (_, i): [number, number] => { const u = i / 21; return [8.9 * Math.sin(Math.PI * (0.32 + 0.64 * u)) ** 0.8 * (1 - 0.1 * u), 49.4 + u * 17]; }), [1.6, 67], [2.8, 68.6], [3.1, 70.4], [2.2, 72.3], [0, 73]]), 72);
  return one(reshaped(g, (v) => {
    if (v.y < 0.05 || v.y > 0.067) return;
    const off = Math.abs(v.x * 0.72 + (v.y - 0.0612) * 0.7), deep = smoothstep(0.0012, 0.0005, off) * smoothstep(-0.001, 0.001, v.x);
    v.x -= deep * 0.0042; v.z *= 1 - deep * 0.32;
  }));
}
const queen = (): BufferGeometry => one(reshaped(turned(mm([...foot(19), [9.4, 16], [7, 26], [6, 38], [6, 47], [6.6, 51], [11.6, 52.8], [12.1, 54], [11.4, 55.2], [7.4, 56.4], [9.6, 57.8], [9.8, 58.8], [7, 60], [7.4, 63], [9.4, 69], [11.8, 74.4], [12.4, 76.2], [11.6, 76.8], [9.6, 74.6], [7, 75.6], [4, 77.6], [0, 78.4]]), 72), (v) => {
  const r = Math.hypot(v.x, v.z), lift = smoothstep(0.0095, 0.0118, r) * smoothstep(0.072, 0.076, v.y);
  v.y -= lift * 0.0021 * (0.5 + 0.5 * Math.cos(Math.atan2(v.z, v.x) * 9));
}), new SphereGeometry(0.0031, 16, 12).translate(0, 0.0809, 0));
function king(): BufferGeometry {
  const arm = (turns: number): BufferGeometry => { const s = new Shape([[-0.0009, 0], [0.0009, 0], [0.0025, 0.0056], [-0.0025, 0.0056]].map(([x, y]) => new Vector2(x, y))); return new ExtrudeGeometry(s, { depth: 0.0022, bevelEnabled: true, bevelSize: 0.0004, bevelThickness: 0.0004, bevelSegments: 1 }).translate(0, 0, -0.0011).rotateZ(turns).translate(0, 0.0896, 0).rotateY(Math.PI / 2); };
  return one(turned(mm([...foot(19.5), [10, 16], [7.6, 27], [6.6, 40], [6.6, 51], [7.2, 55], [12.2, 57], [12.7, 58.2], [12, 59.4], [7.8, 60.6], [10, 62], [10.2, 63], [7.4, 64.2], [7.8, 67], [9.4, 73], [11, 77.6], [11.2, 78.8], [10.2, 79.6], [7, 81.6], [3, 83.2], [2.2, 84], [2.6, 85], [1.4, 86], [0, 86.2]]), 40), arm(0), arm(Math.PI / 2), arm(-Math.PI / 2), arm(Math.PI), new BoxGeometry(0.003, 0.0026, 0.0026).translate(0, 0.0896, 0));
}
function knight(): BufferGeometry {
  const s = new Shape();
  s.moveTo(-10.5, 9); s.bezierCurveTo(-13.4, 18, -13.2, 30, -9.4, 40); s.bezierCurveTo(-7.4, 46, -4.6, 51.5, -1.6, 55.2); s.lineTo(-1.2, 61.6); s.quadraticCurveTo(0.2, 63.6, 1.5, 61); s.lineTo(3.4, 56.6);
  s.bezierCurveTo(6.4, 55, 8.4, 51.6, 10, 48); s.bezierCurveTo(11.8, 44.4, 14.6, 41.4, 15.9, 38.4); s.bezierCurveTo(16.7, 36, 15.9, 33.4, 14, 32.4); s.bezierCurveTo(12.4, 31.6, 11.5, 32.6, 10.4, 33.2); s.bezierCurveTo(8.6, 34, 6.4, 34.4, 4.2, 35);
  s.bezierCurveTo(4, 30, 9.4, 25, 10.4, 18); s.quadraticCurveTo(10.9, 13, 10.2, 9); s.closePath();
  const deep = 13, head = new ExtrudeGeometry(s, { depth: deep, steps: 8, bevelEnabled: true, bevelSize: 1.6, bevelThickness: 2.6, bevelOffset: -1.6, bevelSegments: 5, curveSegments: 14 }).translate(0, 0, -deep / 2);
  reshaped(head, (v) => {
    const up = v.y, side = Math.sign(v.z), half = Math.abs(v.z) / (deep / 2 + 2.6);
    const neck = 1 - 0.32 * smoothstep(12, 34, up), skull = 1 - 0.28 * smoothstep(40, 54, up) - 0.42 * smoothstep(53, 61, up), nose = 1 - 0.3 * smoothstep(5, 15, v.x) * smoothstep(28, 33, up), mane = 1 - 0.5 * smoothstep(-3, -12, v.x) * smoothstep(12, 24, up);
    const cheek = 0.16 * Math.exp(-(((v.x - 3.5) / 4.2) ** 2 + ((up - 41) / 4.6) ** 2)), eye = -0.13 * Math.exp(-(((v.x - 5.6) / 1.5) ** 2 + ((up - 49.6) / 1.2) ** 2)), nostril = -0.16 * Math.exp(-(((v.x - 13.6) / 1.1) ** 2 + ((up - 36.4) / 1) ** 2));
    const locks = up > 16 && v.x < -2 ? 0.05 * Math.sin(up * 0.95 + v.x * 0.9) * smoothstep(-2, -7, v.x) : 0;
    v.z = side * half * (deep / 2 + 2.6) * neck * skull * nose * mane * (1 + (cheek + eye + nostril + locks) * smoothstep(0.55, 0.9, half));
  });
  head.scale(0.001, 0.001, 0.001);
  return one(turned(mm([...foot(17.5), [11.6, 11.4], [0, 11.6]]), 36), head);
}
export const CARVED: Record<Kind, () => BufferGeometry> = { p: pawn, n: knight, b: bishop, r: rook, q: queen, k: king };
