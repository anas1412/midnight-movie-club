import { BufferAttribute, BufferGeometry, CatmullRomCurve3, Color, IcosahedronGeometry, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, Quaternion, Sphere, Vector3, Vector4 } from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import type { MeshBasicNodeMaterial, Node } from 'three/webgpu';
import { abs, attribute, clamp, dot, exp, cos, float, instanceIndex, length, max, mix, mod, normalize, normalGeometry, positionGeometry, sin, smoothstep, uniformArray, uv, varying, vec2, vec3, vec4 } from 'three/tsl';
import { drawn } from '../../render/geometry';
import { causticsAt, inWater, now, sheets, slopeAt, wet } from './optics';
import { bedAt, dice, FLAKES, LIMBS, PINCH, ROCKS, SHOAL, SPOILS, WATER, type Flake } from './shoal';

type F = Node<'float'>; type V3 = Node<'vec3'>; type V4 = Node<'vec4'>;
const { half: A, back: B, glass: G, floor: FLOOR, top: S } = WATER;
const ALL = new Sphere(new Vector3(0, 1.05, 0.23), 0.9);

export function submerged(geometry: BufferGeometry, material: MeshBasicNodeMaterial, each: number): Mesh {
  geometry.boundingSphere = ALL.clone();
  const m = new Mesh(geometry, material);
  m.castShadow = m.receiveShadow = false;
  m.count = each; m.userData.each = each;
  return m;
}

const hash = (x: number, y: number, z: number): number => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
const ease = (t: number): number => t * t * (3 - 2 * t);
export function noise(x: number, y: number, z: number): number {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), u = ease(x - i), v = ease(y - j), w = ease(z - k);
  let sum = 0;
  for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) for (let c = 0; c < 2; c++) sum += hash(i + a, j + b, k + c) * (a ? u : 1 - u) * (b ? v : 1 - v) * (c ? w : 1 - w);
  return sum * 2 - 1;
}

export const shadows = uniformArray(Array.from({ length: SHOAL }, () => new Vector3(0, 9, 0)), 'vec3');

function sheet(nx: number, ny: number, at: (u: number, v: number) => [number, number, number]): BufferGeometry {
  const pos: number[] = [], idx: number[] = [], uvs: number[] = [];
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { pos.push(...at(i / nx, j / ny)); uvs.push(i / nx, j / ny); }
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i; idx.push(a, a + 1, a + nx + 1, a + 1, a + nx + 2, a + nx + 1); }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('uv', new BufferAttribute(new Float32Array(uvs), 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

export function gravel(): Mesh {
  const lie = (x: number, z: number): number => bedAt(x, z) + 0.0035 * noise(x * 60, 0, z * 60);
  const top = sheet(60, 20, (u, v) => { const x = (u * 2 - 1) * A, z = G - v * (G - B); return [x, lie(x, z), z]; });
  const front = sheet(60, 2, (u, v) => { const x = (u * 2 - 1) * A; return [x, FLOOR + (lie(x, G) - FLOOR) * v, G - 0.0006]; });
  const sides = [-1, 1].map((s) => sheet(20, 3, (u, v) => { const z = G + (B - G) * (s > 0 ? u : 1 - u); return [s * (A - 0.0006), FLOOR + (lie(s * A, z) - FLOOR) * v, z]; }));
  const g = mergeGeometries([top, front, ...sides]);
  const place = positionGeometry as V3, facing = varying(normalGeometry) as V3;
  return submerged(g, wet(place, 1, (s) => {
    const n = normalize(facing).toVar(), p = s.at, up = n.y.greaterThan(0.6), ahead = abs(n.z).greaterThan(0.6);
    const at = up.select(p.xz.mul(vec2(1, -1)), ahead.select(p.xy, p.zy)).div(0.33);
    const t = sheets.gravelNormal.sample(at).xyz.mul(2).sub(1).toVar(), flat = t.xy.mul(1.25);
    const raised = normalize(up.select(n.add(vec3(flat.x, 0, flat.y.negate())), ahead.select(n.add(vec3(flat, 0)), n.add(vec3(0, flat.y, flat.x))))) as V3;
    const stone = sheets.gravel.sample(at).rgb, silt = sheets.gravel.sample(at.mul(0.17)).g.mul(1.6).add(0.35);
    let dark: F = float(1);
    for (let i = 0; i < SHOAL; i++) {
      const f = shadows.element(i) as unknown as V3, d = length(p.xz.sub(f.xz)), high = max(f.y.sub(p.y), 0.01), wide = high.mul(0.28).add(0.022);
      dark = dark.mul(float(1).sub(exp(d.div(wide).pow(2).negate()).mul(float(0.02).div(wide)).mul(0.75))) as F;
    }
    for (const r of ROCKS.slice(0, 6)) dark = dark.mul(float(1).sub(exp(length(p.xz.sub(vec2(r.x, r.z + 0.012))).div(r.r * 1.15).pow(4).negate()).mul(0.62))) as F;
    const buried = up.select(float(1), smoothstep(-0.05, 0.02, p.y.sub(FLOOR + 0.045)).mul(0.5).add(0.85));
    const warm = mix(stone, stone.mul(vec3(1.25, 1.02, 0.72)), 0.55).mul(1.35).mul(silt);
    return inWater(s, { colour: warm as V3, normal: raised, shade: dark.mul(buried) as F, gloss: 0.12, tight: 22, dapple: up.select(float(1), float(0.2)) as F });
  }), 1);
}

function lump(seed: number, r: number, detail: number, squash: [number, number, number], rough: number): BufferGeometry {
  const raw = new IcosahedronGeometry(1, detail); raw.deleteAttribute('uv'); raw.deleteAttribute('normal');
  const g = mergeVertices(raw, 1e-4), p = g.getAttribute('position'), v = new Vector3(), o = seed * 13.7, deep = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize();
    const big = noise(v.x * 1.3 + o, v.y * 1.3, v.z * 1.3) * 0.42, mid = (1 - Math.abs(noise(v.x * 3 + o, v.y * 3.4, v.z * 3))) * 0.3 - 0.2, fine = noise(v.x * 8 + o, v.y * 10, v.z * 8) * 0.09;
    const hole = Math.max(0, noise(v.x * 4.2 - o, v.y * 4.2, v.z * 4.2) - 0.42) * 0.55;
    deep[i] = Math.min(1, Math.max(0.12, 0.72 + mid * 1.9 + fine * 2.5 - hole * 4));
    v.multiplyScalar(r * (1 + (big + mid + fine - hole) * rough));
    p.setXYZ(i, v.x * squash[0], v.y * squash[1], v.z * squash[2]);
  }
  g.setAttribute('deep', new BufferAttribute(deep, 1)); g.computeVertexNormals();
  return g;
}

function stained(g: BufferGeometry, tint: Color, moss: number): BufferGeometry {
  const n = g.getAttribute('position').count, t = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) t.set([tint.r, tint.g, tint.b, moss], i * 4);
  if (!g.getAttribute('deep')) g.setAttribute('deep', new BufferAttribute(new Float32Array(n).fill(1), 1));
  g.setAttribute('stain', new BufferAttribute(t, 4));
  g.deleteAttribute('uv');
  return g;
}

export function rockwork(): Mesh {
  const roll = dice(31), parts: BufferGeometry[] = [];
  ROCKS.forEach((r, i) => {
    const g = lump(i + 1, r.r, 7, [1.12, 0.92, 0.95], 1); g.rotateY(i * 1.9); g.translate(r.x, r.y - r.r * 0.12, r.z);
    parts.push(stained(g, new Color(1.25, 1.12, 0.95).multiplyScalar(0.9 + roll() * 0.3), 1));
  });
  const greys = [[1.5, 1.42, 1.3], [1.1, 0.92, 0.74], [0.75, 0.74, 0.76], [2.3, 2.15, 1.95], [1.25, 0.82, 0.62], [0.9, 0.95, 0.88]];
  for (let i = 0; i < 64; i++) {
    const big = i < 14, r = big ? 0.011 + roll() * 0.012 : 0.0045 + roll() * 0.005, near = big ? roll() * 0.6 + 0.2 : roll();
    const x = (roll() * 2 - 1) * (A - 0.03), z = B + 0.03 + near * (G - B - 0.05), g = lump(i + 40, r, big ? 2 : 1, [1.15, 0.68, 0.95], 0.42);
    g.rotateY(roll() * 6); g.rotateZ((roll() - 0.5) * 0.5); g.translate(x, bedAt(x, z) + r * 0.12, z);
    const [a, b, c] = greys[Math.floor(roll() * greys.length)];
    parts.push(stained(g, new Color(a, b, c).multiplyScalar(0.8 + roll() * 0.4), big ? 0.35 : 0.05));
  }
  const wallAt = (x: number, y: number): number => B + 0.012 * (noise(x * 7, y * 9, 3) + 0.5 * noise(x * 19, y * 23, 8)) + 0.004;
  parts.push(stained(sheet(48, 20, (u, v) => { const x = (u * 2 - 1) * A, y = FLOOR + v * (S - FLOOR); return [x, y, wallAt(x, y)]; }), new Color(0.2, 0.21, 0.2), 0.42));
  const g = mergeGeometries(parts), facing = varying(normalGeometry) as V3, stain = varying(attribute<'vec4'>('stain', 'vec4')) as V4, deep = varying(attribute<'float'>('deep', 'float'));
  return submerged(g, wet(positionGeometry as V3, 1, (s) => {
    const n = normalize(facing).toVar(), p = s.at, w = abs(n).pow(vec3(4)).toVar(), k = w.div(w.x.add(w.y).add(w.z)).toVar(), q = p.div(p.z.lessThan(B + 0.026).select(float(0.52), float(0.17))).toVar();
    const pick = (t: typeof sheets.rock): V4 => t.sample(q.zy).mul(k.x).add(t.sample(q.xz).mul(k.y)).add(t.sample(q.xy).mul(k.z)) as V4;
    const bump = pick(sheets.rockNormal).xyz.mul(2).sub(1).toVar();
    const raised = normalize(n.add(vec3(bump.x.mul(k.z.add(k.y)), bump.y.mul(k.x.add(k.z)), bump.y.negate().mul(k.y).add(bump.x.mul(k.x))).mul(1.5))) as V3;
    const photo = pick(sheets.rock).rgb.toVar(), grey = dot(photo, vec3(0.4, 0.45, 0.15));
    const algae = clamp(raised.y.mul(0.9).add(grey.mul(2.2)).sub(0.05), 0, 1).mul(stain.a);
    const bare = mix(vec3(grey), photo, 0.45).mul(stain.rgb).mul(1.9), green = vec3(0.17, 0.26, 0.07).mul(grey.mul(3).add(0.35));
    const low = smoothstep(-0.012, 0.045, p.y.sub(FLOOR + 0.05));
    return inWater(s, { colour: mix(bare, green, algae.mul(0.62)) as V3, normal: raised, shade: low.mul(0.6).add(0.4).mul(deep).mul(clamp(grey.mul(2.6).add(0.45), 0, 1)) as F, gloss: 0.1, tight: 18, dapple: 0.85 });
  }), 1);
}

export function root(): Mesh {
  const limb = (points: readonly [number, number, number][], thick: number, thin: number, seed: number): BufferGeometry => {
    const c = new CatmullRomCurve3(points.map((p) => new Vector3(...p)));
    return drawn(c, new Vector3(0, 0, 1), (u, a) => (thick + (thin - thick) * u ** 0.8) * (1 + 0.2 * Math.sin(a * 3 + u * 9 + seed) + 0.12 * Math.sin(a * 7 - u * 21) + 0.28 * noise(Math.cos(a) + seed, Math.sin(a), u * 14)), 34, 9);
  };
  const g = mergeGeometries(LIMBS.map((l, i) => limb(l.line, l.thick, l.thin, i * 3 + 1)));
  const facing = varying(normalGeometry) as V3, along = varying(uv());
  return submerged(g, wet(positionGeometry as V3, 1, (s) => {
    const bark = sheets.root.sample(along.mul(vec2(9, 5))).rgb.toVar(), n = normalize(normalize(facing).add(vec3(bark.r.sub(0.12), 0, bark.g.sub(0.1)).mul(1.2))) as V3;
    const slime = clamp(n.y.mul(0.6).add(bark.g.mul(2)).sub(0.1), 0, 1).mul(0.45);
    return inWater(s, { colour: mix(bark.mul(vec3(3.1, 2.5, 1.9)), vec3(0.16, 0.22, 0.06), slime) as V3, normal: n, gloss: 0.1, tight: 16, dapple: 0.8, shade: smoothstep(-0.01, 0.05, s.at.y.sub(FLOOR + 0.05)).mul(0.5).add(0.5) as F });
  }), 1);
}

interface Sprig { pos: number[]; nor: number[]; uv: number[]; tint: number[]; sway: number[]; idx: number[] }
function blade(into: Sprig, line: Vector3[], side: Vector3, wide: (u: number) => number, tint: Color, loose: (u: number) => number, phase: number, cup = 0.25): void {
  const first = into.pos.length / 3, n = line.length - 1;
  line.forEach((p, i) => {
    const u = i / n, along = line[Math.min(n, i + 1)].clone().sub(line[Math.max(0, i - 1)]).normalize(), out = side.clone().cross(along).normalize(), w = wide(u);
    for (const s of [-1, 0, 1]) {
      into.pos.push(p.x + side.x * w * s + out.x * w * cup * Math.abs(s), p.y + side.y * w * s + out.y * w * cup * Math.abs(s), p.z + side.z * w * s + out.z * w * cup * Math.abs(s));
      into.nor.push(out.x + side.x * s * -0.4, out.y + side.y * s * -0.4, out.z + side.z * s * -0.4); into.uv.push(s, u); into.tint.push(tint.r, tint.g, tint.b); into.sway.push(loose(u), phase);
    }
    if (i < n) for (const k of [0, 1]) { const a = first + i * 3 + k; into.idx.push(a, a + 1, a + 3, a + 1, a + 4, a + 3); }
  });
}

export function plants(): Mesh {
  const roll = dice(12), it: Sprig = { pos: [], nor: [], uv: [], tint: [], sway: [], idx: [] };
  const clear = (x: number, z: number): boolean => ROCKS.every((r) => Math.hypot(x - r.x, z - r.z) > r.r * 0.7);
  for (const [cx, cz, many, reach] of [[-0.13, 0.12, 13, 1], [0.06, 0.11, 9, 0.8], [0.49, 0.13, 13, 1], [-0.51, 0.2, 9, 0.9]]) for (let k = 0; k < many; k++) {
    const x = cx + (roll() - 0.5) * 0.11, z = cz + (roll() - 0.5) * 0.07, y0 = bedAt(x, z) - 0.006, tall = (0.2 + roll() * 0.34) * reach, a = roll() * 6.28, lean = 0.02 + roll() * 0.07, phase = roll() * 6.28, twist = (roll() - 0.5) * 3;
    const line = Array.from({ length: 10 }, (_, i) => {
      const u = i / 9, up = y0 + tall * u, over = Math.max(0, up - (S - 0.006));
      return new Vector3(Math.min(A - 0.012, Math.max(-A + 0.012, x + Math.cos(a) * (lean * u * u * 1.6 + over * 0.9) + Math.sin(u * 5 + phase) * 0.006)), Math.min(up, S - 0.006 - over * 0.03), Math.min(G - 0.03, Math.max(B + 0.03, z + Math.sin(a) * (lean * u * u + over * 0.7))));
    });
    const old = roll(), tint = new Color().setRGB(0.13 + old * 0.16, 0.34 + roll() * 0.12, 0.06 + roll() * 0.04);
    const wide = 0.0028 + roll() * 0.0022;
    blade(it, line, new Vector3(Math.cos(phase + twist * 0.2), 0, Math.sin(phase + twist * 0.2)), (u) => wide * (1 - 0.82 * u ** 5) * (0.75 + 0.25 * Math.min(1, u * 6)), tint, (u) => u * u * tall * 2, phase, 0.18);
  }
  for (const [cx, cz, many, reach] of [[-0.02, 0.17, 4, 0.75], [0.27, 0.12, 6, 1], [0.17, 0.115, 3, 0.8], [-0.24, 0.27, 3, 0.45]]) for (let k = 0; k < many; k++) {
    let x = cx + (roll() - 0.5) * 0.12, z = cz + (roll() - 0.5) * 0.06;
    if (!clear(x, z)) { x += 0.08; z += 0.05; }
    const y0 = bedAt(x, z) - 0.004, tall = Math.min((0.2 + roll() * 0.2) * reach, S - y0 - 0.02), a = roll() * 6.28, lean = 0.02 + roll() * 0.05, phase = roll() * 6.28;
    const stem = (u: number): Vector3 => new Vector3(x + Math.cos(a) * lean * u * u + Math.sin(u * 4 + phase) * 0.006, y0 + tall * u, z + Math.sin(a) * lean * u * u * 0.6);
    const loose = (u: number): number => u * u * tall * 1.6;
    blade(it, Array.from({ length: 9 }, (_, i) => stem(i / 8)), new Vector3(1, 0, 0), () => 0.0011, new Color(0.24, 0.34, 0.1), loose, phase);
    const whorls = Math.round(tall / 0.0075);
    for (let w = 2; w <= whorls; w++) {
      const u = w / whorls, at = stem(u), young = Math.max(0, (u - 0.72) / 0.28), size = (0.0145 + roll() * 0.003) * (1 - young * 0.5) * Math.min(1, 0.55 + u * 1.5), tint = new Color().setRGB(0.12 + young * 0.18, 0.3 + young * 0.18 + roll() * 0.06, 0.05 + young * 0.03);
      for (let l = 0; l < 4; l++) {
        const b = (l / 4) * 6.283 + w * 0.8 + roll() * 0.3, out = new Vector3(Math.cos(b), 0, Math.sin(b)), rise = 0.25 + young * 1.1;
        const leaf = [0, 0.45, 1].map((v) => at.clone().addScaledVector(out, size * v).add(new Vector3(0, size * (rise * v - 0.75 * v * v), 0)));
        blade(it, leaf, new Vector3(-out.z, 0, out.x), (v) => 0.0026 * Math.sin(Math.PI * Math.min(1, 0.2 + v * 0.8)) ** 0.8, tint, () => loose(u), phase, 0.2);
      }
    }
  }
  for (const [cx, cz, many, big] of [[0.13, 0.33, 9, 1], [-0.07, 0.35, 7, 0.75], [0.48, 0.32, 8, 0.95], [-0.5, 0.33, 6, 0.7]]) for (let k = 0; k < many; k++) {
    const a = (k / many) * 6.283 + roll() * 0.5, long = (0.055 + roll() * 0.045) * big, y0 = bedAt(cx, cz) - 0.004, up = 0.75 + roll() * 0.5, phase = roll() * 6.28, out = new Vector3(Math.cos(a), 0, Math.sin(a) * 0.55);
    const line = Array.from({ length: 10 }, (_, i) => { const u = i / 9; return new Vector3(cx, y0, cz).addScaledVector(out, long * (u * 0.35 + u * u * 0.75)).add(new Vector3(0, long * up * (1.5 * u - 0.85 * u * u), 0)); });
    line.forEach((p) => { p.z = Math.min(p.z, G - 0.012); p.x = Math.min(A - 0.012, Math.max(-A + 0.012, p.x)); });
    const red = roll() * 0.12, tint = new Color().setRGB(0.12 + red, 0.25 + roll() * 0.08, 0.07);
    blade(it, line, new Vector3(-out.z, 0, out.x).normalize(), (u) => (u < 0.28 ? 0.0011 : 0.0011 + 0.0095 * big * Math.sin(Math.PI * ((u - 0.28) / 0.72) ** 0.85) ** 0.75), tint, (u) => u * u * 0.05, phase, 0.3);
  }
  const g = new BufferGeometry();
  for (const [name, data, size] of [['position', it.pos, 3], ['normal', it.nor, 3], ['uv', it.uv, 2], ['tint', it.tint, 3], ['sway', it.sway, 2]] as const) g.setAttribute(name, new BufferAttribute(new Float32Array(data), size));
  g.setIndex(it.idx);
  const rest = positionGeometry as V3, sway = attribute<'vec2'>('sway', 'vec2');
  const wave = sin(now.mul(0.75).add(sway.y.mul(0.35)).add(rest.x.mul(5)).sub(rest.y.mul(7))), flick = sin(now.mul(1.9).add(sway.y).sub(rest.y.mul(16)));
  const place = rest.add(vec3(wave.mul(0.024).add(flick.mul(0.005)), 0, wave.mul(0.006).add(flick.mul(0.007))).mul(sway.x)) as V3;
  const facing = varying(normalGeometry) as V3, tint = varying(attribute<'vec3'>('tint', 'vec3')) as V3, leaf = varying(uv());
  return submerged(g, wet(place, 1, (s) => {
    const n = normalize(facing).toVar(), turned = n.mul(dot(n, s.toEye).greaterThan(0).select(float(1), float(-1))) as V3;
    const rib = exp(leaf.x.abs().mul(-7)), veins = sin(leaf.x.mul(17)).mul(0.5).add(0.5), film = sheets.rock.sample(s.at.xy.mul(9)).g;
    const worn = smoothstep(0.05, 0.6, film).mul(0.4), colour = tint.mul(float(0.85).add(veins.mul(0.18)).add(rib.mul(0.35))).mul(film.mul(1.4).add(0.75));
    return inWater(s, { colour: mix(colour, vec3(0.2, 0.19, 0.07), worn) as V3, normal: turned, gloss: 0.16, tight: 28, through: 0.75, dapple: 0.8 });
  }), 1);
}

const MOTES = 90, BUBBLES = 26, SPECKS = MOTES + BUBBLES;
export function specks(): Mesh {
  const g = sheet(1, 1, (u, v) => [u * 2 - 1, v * 2 - 1, 0]), id = float(mod(instanceIndex, SPECKS)) as F;
  const h = (k: number): F => sin(id.mul(k)).mul(43758.5453).fract() as F, bubble = id.greaterThanEqual(MOTES), chain = id.greaterThanEqual(MOTES + 8);
  const t = now.mul(h(3.7).mul(0.02).add(chain.select(float(0.3), float(0.17)))).add(h(9.1)).fract();
  const drift = vec3(sin(now.mul(0.11).add(id)).mul(0.04).add(h(1.7).mul(2).sub(1).mul(A - 0.06)), h(2.3).mul(0.36).add(0.87).add(sin(now.mul(0.09).add(id.mul(2.1))).mul(0.03)), h(5.9).mul(G - B - 0.06).add(B + 0.04).add(sin(now.mul(0.13).add(id.mul(1.3))).mul(0.015)));
  const from = chain.select(vec3(-0.255, 0.9, 0.12), vec3(h(1.7).mul(0.9).sub(0.4), 0.93, h(5.9).mul(0.14).add(0.11)));
  const rise = from.add(vec3(sin(t.mul(26).add(id)).mul(0.004), t.mul(float(S - 0.006).sub(from.y)), sin(t.mul(21).add(id.mul(2))).mul(0.004)));
  const size = bubble.select(h(4.4).mul(0.0011).add(0.0011).mul(t.mul(0.35).add(0.85)), h(4.4).mul(0.0005).add(0.00035));
  const place = bubble.select(rise, drift).add(positionGeometry.mul(size)) as V3, round = varying(positionGeometry.xy), air = varying(bubble.select(float(1), float(0)));
  return submerged(g, wet(place, SPECKS, (s) => {
    const r = length(round), disc = float(1).sub(smoothstep(0.8, 1, r)), glint = float(1).sub(smoothstep(0.08, 0.3, length(round.sub(vec2(-0.3, 0.42)))));
    const rim = smoothstep(0.55, 0.95, r).mul(0.55), seen = mix(float(1).sub(r).clamp(0, 1).mul(0.3), disc.mul(rim.add(glint).add(0.07)), air);
    return vec4(vec3(0.75, 0.9, 0.8).mul(mix(0.55, 1.1, air)).mul(float(1).add(glint.mul(air).mul(2))), seen.mul(exp(s.path.mul(-1.5)))) as V4;
  }, { transparent: true }), SPECKS);
}

export const TINTS = [0xb8431c, 0xc9862c, 0x6f6a2a, 0x8a4a22].map((c) => new Color(c));
export const leaf = (): BufferGeometry => {
  const pos: number[] = [0, 0.12, 0], idx: number[] = [], ring = [1, 0.72, 0.95, 0.8, 1.05, 0.66, 0.9, 0.78];
  ring.forEach((r, i) => { const a = (i / ring.length) * Math.PI * 2; pos.push(Math.cos(a) * r, i % 2 ? 0.16 : -0.14, Math.sin(a) * r); idx.push(0, ((i + 1) % ring.length) + 1, i + 1); });
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('uv', new BufferAttribute(new Float32Array(pos.length / 3 * 2), 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
};
export interface Crumbs { sunk: Mesh; dry: InstancedMesh; show(flakes: readonly Flake[], views: number): void }
export function crumbs(): Crumbs {
  const lies = Array.from({ length: FLAKES * 2 }, () => new Vector4()), rows = uniformArray(lies, 'vec4');
  const id = mod(instanceIndex, FLAKES), here = rows.element(id.mul(2)) as unknown as V4, how = rows.element(id.mul(2).add(1)) as unknown as V4;
  const turned = (v: V3): V3 => {
    const cy = cos(how.y), sy = sin(how.y), ct = cos(how.z), st = sin(how.z), x = v.x.mul(cy).add(v.z.mul(sy)), z = v.z.mul(cy).sub(v.x.mul(sy));
    return vec3(x, v.y.mul(ct).sub(z.mul(st)), v.y.mul(st).add(z.mul(ct))) as V3;
  };
  const place = here.xyz.add(turned(positionGeometry as V3).mul(here.w)) as V3, facing = varying(vec4(turned(normalGeometry as V3), how.x)) as V4;
  const sunk = submerged(leaf(), wet(place, FLAKES, (s) => {
    const n = normalize(facing.xyz).toVar(), k = facing.w.mul(4), pick = (i: number): V3 => vec3(TINTS[i].r, TINTS[i].g, TINTS[i].b) as V3;
    const colour = k.lessThan(1).select(pick(0), k.lessThan(2).select(pick(1), k.lessThan(3).select(pick(2), pick(3)))).mul(1.5) as V3;
    return inWater(s, { colour, normal: dot(n, s.toEye).lessThan(0).select(n.negate(), n) as V3, through: 0.55, gloss: 0.12, dapple: 0.5 });
  }), FLAKES);
  const dry = new InstancedMesh(leaf(), new MeshStandardMaterial({ roughness: 0.75, side: 2 }), PINCH * 2);
  dry.castShadow = dry.receiveShadow = false; dry.frustumCulled = false; dry.count = 1; dry.setMatrixAt(0, new Matrix4().makeScale(0, 0, 0));
  for (let i = 0; i < PINCH * 2; i++) dry.setColorAt(i, TINTS[i % 4]);
  const m = new Matrix4(), at = new Vector3(), q = new Quaternion(), axis = new Vector3(), size = new Vector3();
  return {
    sunk, dry,
    show: (flakes, views) => {
      let low = 0, high = 0;
      for (const f of flakes) {
        const wide = f.wide * (f.state === 'bed' ? Math.min(1, (SPOILS - f.age) / 12) : 1);
        if (f.state !== 'air') { lies[low * 2].set(f.x, Math.min(f.y, S - 0.0012), f.z, wide); lies[low * 2 + 1].set(f.tint, f.turn, f.state === 'sinking' ? Math.sin(f.age * 2.6 + f.tint * 6) * 0.8 : (f.tint - 0.5) * 0.3, 0); low++; }
        if ((f.state === 'air' && f.wait <= 0) || f.state === 'top') {
          if (high === PINCH * 2) continue;
          const flying = f.state === 'air';
          dry.setMatrixAt(high, m.compose(at.set(f.x, flying ? f.y : S + 0.001, f.z), q.setFromAxisAngle(axis.set(Math.cos(f.tint * 9), flying ? 0.3 : 9, Math.sin(f.tint * 9)).normalize(), f.turn), size.setScalar(wide)));
          dry.setColorAt(high, TINTS[Math.min(3, Math.floor(f.tint * 4))]); high++;
        }
      }
      for (let i = low; i < FLAKES; i++) lies[i * 2].set(0, 1, 0.2, 0);
      sunk.count = low ? FLAKES * views : 1;
      if (!high) dry.setMatrixAt(high++, m.makeScale(0, 0, 0));
      dry.count = high; dry.instanceMatrix.needsUpdate = true; if (dry.instanceColor) dry.instanceColor.needsUpdate = true;
    },
  };
}

export function mirrorOverhead(): Mesh {
  const g = sheet(40, 12, (u, v) => [(u * 2 - 1) * A, S - 0.0005, G + (B - G) * v]);
  return submerged(g, wet(positionGeometry as V3, 1, (s) => {
    const tilt = slopeAt(s.at.xz), bright = causticsAt(vec3(s.at.x, 0, s.at.z).add(vec3(tilt.x, 0, tilt.y).mul(0.05)) as V3);
    const lamp = exp(s.at.z.sub(0.25).add(tilt.y.mul(0.16)).div(0.045).pow(2).negate());
    return mix(vec3(0.06, 0.13, 0.09), vec3(0.42, 0.44, 0.3), bright.mul(0.4).clamp(0, 1)).add(vec3(1, 0.8, 0.5).mul(lamp).mul(cos(s.at.x.add(tilt.x.mul(0.2)).mul(Math.PI / 0.24)).pow2().oneMinus().mul(1.2).add(0.12))).mul(exp(s.path.mul(-1.2))) as V3;
  }), 1);
}
