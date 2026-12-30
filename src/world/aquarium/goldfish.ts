import { BufferAttribute, BufferGeometry, Mesh, SphereGeometry, Vector4 } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Node } from 'three/webgpu';
import { abs, attribute, clamp, cos, dot, exp, float, instanceIndex, int, length, max, mix, mod, mx_noise_float, normalGeometry, normalize, positionGeometry, pow, sin, smoothstep, uniformArray, uv, varying, vec2, vec3, vec4 } from 'three/tsl';
import { inWater, sheets, wet } from './optics';
import { shadows, submerged } from './scape';
import { SHOAL, type Fish } from './shoal';

type F = Node<'float'>; type V3 = Node<'vec3'>; type V4 = Node<'vec4'>;
type Line = readonly (readonly [number, number])[];
const NOSE_X = 852, TAIL_X = 258, LONG = NOSE_X - TAIL_X, MIDDLE = 0.42;

const BACK: Line = [[852, 490], [845, 478], [838, 465], [822, 455], [812, 440], [800, 428], [780, 412], [760, 398], [720, 372], [680, 352], [640, 335], [600, 327], [578, 324], [540, 320], [500, 321], [460, 325], [420, 331], [380, 341], [340, 353], [310, 358], [280, 362], [258, 372]];
const BELLY: Line = [[852, 495], [845, 508], [832, 516], [815, 517], [800, 527], [760, 543], [720, 556], [680, 566], [650, 573], [610, 582], [560, 583], [520, 576], [480, 567], [440, 558], [400, 543], [380, 530], [365, 510], [355, 490], [335, 470], [310, 464], [285, 462], [258, 460]];
const WIDTH: Line = [[0, 0.026], [0.03, 0.05], [0.07, 0.072], [0.13, 0.096], [0.2, 0.117], [0.3, 0.136], [0.4, 0.138], [0.5, 0.124], [0.6, 0.1], [0.7, 0.074], [0.8, 0.05], [0.9, 0.032], [1, 0.021]];
const DORSAL: Line = [[578, 324], [574, 303], [562, 272], [548, 238], [534, 213], [520, 202], [500, 196], [480, 200], [460, 215], [440, 235], [420, 250], [400, 262], [380, 274], [360, 285], [340, 293], [320, 306], [306, 324], [300, 346]];
const ANAL: Line = [[366, 516], [352, 540], [325, 558], [292, 571], [266, 568], [250, 556], [248, 532], [258, 502], [278, 474]];

const pick = (line: Line, x: number): number => {
  const p = line[0][0] < line[line.length - 1][0] ? line : [...line].reverse();
  if (x <= p[0][0]) return p[0][1];
  for (let i = 1; i < p.length; i++) if (x <= p[i][0]) return p[i - 1][1] + ((p[i][1] - p[i - 1][1]) * (x - p[i - 1][0])) / (p[i][0] - p[i - 1][0]);
  return p[p.length - 1][1];
};
const smooth = (line: Line, x: number, r: number): number => [-2, -1, 0, 1, 2].reduce((s, k) => s + pick(line, x + k * r) * [0.12, 0.23, 0.3, 0.23, 0.12][k + 2], 0);
const alongLine = (line: Line, t: number): readonly [number, number] => {
  const k = t * (line.length - 1), i = Math.min(line.length - 2, Math.floor(k)), f = k - i;
  return [line[i][0] + (line[i + 1][0] - line[i][0]) * f, line[i][1] + (line[i + 1][1] - line[i][1]) * f];
};
const level = (x: number): number => 410 + ((x - TAIL_X) * 80) / LONG;
const own = (x: number, y: number): [number, number] => [(x - NOSE_X) / LONG + MIDDLE, (level(x) - y) / LONG];
const ring = (u: number): { top: number; low: number; wide: number } => {
  const x = NOSE_X - u * LONG, r = 2 + u * 9;
  const blunt = 0.017 * Math.max(0, 1 - u / 0.075) ** 1.4;
  return { top: own(x, smooth(BACK, x, r))[1] + blunt, low: own(x, smooth(BELLY, x, r))[1] - blunt * 0.8, wide: smooth(WIDTH, u, 0.012) + blunt * 0.8 };
};
const down = (a: number): number => (0.5 * (a / Math.PI) + 0.25 * (1 - Math.cos(a)));

function made(pos: number[], uvs: number[], idx: number[], extra?: [string, number[], number]): BufferGeometry {
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('uv', new BufferAttribute(new Float32Array(uvs), 2));
  if (extra) g.setAttribute(extra[0], new BufferAttribute(new Float32Array(extra[1]), extra[2]));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

export function bodyShape(): BufferGeometry {
  const LONGWAYS = 34, HALF = 11, pos: number[] = [], uvs: number[] = [], idx: number[] = [], round = HALF * 2;
  for (let i = 0; i <= LONGWAYS; i++) {
    const u = (i / LONGWAYS) ** 1.35, { top, low, wide } = ring(u), c = (top + low) / 2, h = (top - low) / 2;
    for (let j = 0; j <= round; j++) {
      const side = j <= HALF ? 1 : -1, a = (j <= HALF ? j : round - j) / HALF * Math.PI, fat = Math.sin(a) ** 0.88 * (1 + 0.12 * Math.cos(a - 1.9));
      pos.push(MIDDLE - u, c + h * Math.cos(a), side * wide * fat); uvs.push(u, 1 - down(a));
    }
  }
  const w = round + 1;
  for (let i = 0; i < LONGWAYS; i++) for (let j = 0; j < round; j++) { const a = i * w + j; idx.push(a, a + w, a + 1, a + 1, a + w, a + w + 1); }
  for (const [i, flip] of [[0, false], [LONGWAYS, true]] as const) {
    const u = i ? 1 : 0, r = ring(u), at = pos.length / 3;
    pos.push(MIDDLE - u + (i ? -0.004 : 0.004), (r.top + r.low) / 2, 0); uvs.push(u, 0.5);
    for (let j = 0; j < round; j++) idx.push(...(flip ? [at, i * w + j + 1, i * w + j] : [at, i * w + j, i * w + j + 1]));
  }
  const body = made(pos, uvs, idx), eyes: BufferGeometry[] = [];
  const n = body.getAttribute('normal');
  for (let i = 0; i <= LONGWAYS; i++) { const a = i * w, b = a + round, x = n.getX(a) + n.getX(b), y = n.getY(a) + n.getY(b), l = Math.hypot(x, y) || 1; for (const k of [a, b]) n.setXYZ(k, x / l, y / l, 0); }
  body.setAttribute('eye', new BufferAttribute(new Float32Array(pos.length / 3), 1));
  const u = 0.105, r = ring(u);
  let a = 0; while (down(a) < 0.375) a += 0.01;
  for (const s of [-1, 1]) {
    const e = new SphereGeometry(0.034, 18, 12), p = e.getAttribute('position'), t = e.getAttribute('uv');
    for (let i = 0; i < p.count; i++) t.setXY(i, p.getX(i) / 0.034, p.getY(i) / 0.034);
    e.scale(1, 1, 0.62); e.rotateY(s * 0.2); e.rotateX(-s * 0.12);
    e.translate(MIDDLE - u, (r.top + r.low) / 2 + ((r.top - r.low) / 2) * Math.cos(a), s * (r.wide * Math.sin(a) ** 0.88 - 0.0055));
    e.setAttribute('eye', new BufferAttribute(new Float32Array(p.count).fill(1), 1));
    eyes.push(e);
  }
  return mergeGeometries([body, ...eyes]);
}

type Spot = [number, number, number];
function fin(across: number, out: number, at: (s: number, t: number) => Spot, flap: Spot | [number, number, number], rays: number): BufferGeometry {
  const pos: number[] = [], uvs: number[] = [], idx: number[] = [], kind: number[] = [];
  for (let i = 0; i <= out; i++) for (let j = 0; j <= across; j++) { pos.push(...at(j / across, i / out)); uvs.push(j / across, i / out); kind.push(flap[0], flap[1], flap[2], rays); }
  for (let i = 0; i < out; i++) for (let j = 0; j < across; j++) { const a = i * (across + 1) + j; idx.push(a, a + 1, a + across + 1, a + 1, a + across + 2, a + across + 1); }
  return made(pos, uvs, idx, ['fin', kind, 4]);
}

export function finShape(): BufferGeometry {
  const upright = (base: (s: number) => [number, number], edge: Line, belly: number) => (s: number, t: number): Spot => {
    const [bx, by] = base(s), [ex, ey] = own(...(alongLine(edge, s) as [number, number])), curl = Math.sin(t * Math.PI) * belly;
    return [bx + (ex - bx) * t - curl * 0.4, by + (ey - by) * t + curl, 0];
  };
  const dorsal = upright((s) => { const x = 578 - s * 268; return [own(x, 0)[0], ring((NOSE_X - x) / LONG).top - 0.006]; }, DORSAL, 0.012);
  const anal = upright((s) => { const x = 367 - s * 62; return [own(x, 0)[0], ring((NOSE_X - x) / LONG).low + 0.008]; }, ANAL, -0.01);
  const lobes = (s: number): number => { const v = Math.abs(s - 0.5) * 2; return 0.25 + 0.37 * Math.sin(Math.min(1, v / 0.86) * Math.PI / 2) ** 2.2 - 0.42 * Math.max(0, v - 0.86) ** 1.1 * 3; };
  const caudal = (s: number, t: number): Spot => {
    const v = 1 - s * 2, r = ring(1), base = (r.top + r.low) / 2 + v * (r.top - r.low) * 0.47, a = v * 0.8 - 0.07, far = lobes(s) * t, sag = -0.075 * t * t * Math.abs(v);
    return [MIDDLE - 0.985 - Math.cos(a) * far, base + Math.sin(a) * far * (1 - 0.13 * t) + sag, 0.012 * Math.sin(s * 19) * t * t];
  };
  const paired = (u: number, deep: number, long: number, wide: number, side: number, out: number, sweep: number) => {
    const r = ring(u), a = deep * Math.PI, y0 = (r.top + r.low) / 2 + ((r.top - r.low) / 2) * Math.cos(a), z0 = side * r.wide * Math.sin(a) ** 0.88 * 0.93;
    return (s: number, t: number): Spot => {
      const f = (s - 0.35) * 1.0, reach = long * (1 - 0.55 * (s - 0.22) ** 2 * 1.6) * t, ang = sweep + f * 0.85;
      return [MIDDLE - u - s * wide * 0.35 - Math.sin(ang) * reach, y0 - Math.cos(ang) * reach * Math.cos(out), z0 + side * Math.cos(ang) * reach * Math.sin(out) + side * 0.02 * Math.sin(s * 3) * t];
    };
  };
  return mergeGeometries([
    fin(17, 5, dorsal, [0, 0, 0.5], 17), fin(8, 4, anal, [0, 0, 0.6], 9), fin(26, 9, caudal, [0, 0, 1], 24),
    ...[-1, 1].flatMap((s) => [fin(8, 5, paired(0.31, 0.83, 0.18, 0.1, s, 0.75, 0.85), [s, MIDDLE - 0.31, 0.2], 13), fin(8, 5, paired(0.545, 0.93, 0.19, 0.12, s, 0.42, 0.72), [s * 0.35, MIDDLE - 0.545, 0.3], 9)]),
  ]);
}

interface Coat { back: number[]; flank: number[]; belly: number[]; patch: number[]; patches: number; metal: number; deep: number; tail: number }
const GOLD: Coat = { back: [0.8, 0.085, 0.006], flank: [0.95, 0.2, 0.012], belly: [0.96, 0.42, 0.11], patch: [0, 0, 0], patches: 0, metal: 1, deep: 1, tail: 1 };
const COATS: Coat[] = [
  GOLD,
  { ...GOLD, back: [0.8, 0.07, 0.012], flank: [0.86, 0.14, 0.02], belly: [0.88, 0.8, 0.7], patch: [0.92, 0.87, 0.78], patches: 0.52, tail: 1.3, deep: 0.88 },
  { ...GOLD, back: [0.84, 0.13, 0.008], flank: [0.96, 0.29, 0.02], belly: [0.98, 0.6, 0.24] },
  { ...GOLD, back: [0.02, 0.017, 0.016], flank: [0.062, 0.045, 0.034], belly: [0.2, 0.12, 0.05], metal: 0.5, deep: 1.13, tail: 1.2 },
  { ...GOLD, back: [0.78, 0.09, 0.01], flank: [0.93, 0.24, 0.025], belly: [0.93, 0.46, 0.17], tail: 1.1 },
  { back: [0.25, 0.32, 0.41], flank: [0.6, 0.62, 0.62], belly: [0.85, 0.8, 0.74], patch: [0.85, 0.24, 0.025], patches: 0.5, metal: 0.6, deep: 0.96, tail: 1.2 },
  { ...GOLD, back: [0.88, 0.24, 0.012], flank: [0.97, 0.42, 0.045], belly: [0.98, 0.7, 0.34] },
  { ...GOLD, belly: [0.93, 0.87, 0.78], patch: [0.93, 0.88, 0.8], patches: 0.38 },
  { ...GOLD, back: [0.13, 0.11, 0.035], flank: [0.36, 0.27, 0.085], belly: [0.72, 0.58, 0.33], deep: 1.04 },
];

const many = (n: number): Vector4[] => Array.from({ length: n }, () => new Vector4());

export interface Goldfish { meshes: Mesh[]; pose(fish: readonly Fish[]): void }

export function goldfish(): Goldfish {
  const where = uniformArray(many(SHOAL), 'vec4'), turn = uniformArray(many(SHOAL), 'vec4'), move = uniformArray(many(SHOAL), 'vec4');
  const paintOf = (f: (c: Coat, i: number) => number[]): ReturnType<typeof uniformArray> => uniformArray(COATS.map((c, i) => new Vector4(...f(c, i))), 'vec4');
  const backs = paintOf((c) => [...c.back, c.patches]), flanks = paintOf((c, i) => [...c.flank, i * 7.31]), bellies = paintOf((c) => [...c.belly, c.metal]), patched = paintOf((c) => [...c.patch, 0]), builds = paintOf((c) => [c.deep, c.tail, 0, 0]);
  const me = int(mod(instanceIndex, SHOAL)), of = (a: ReturnType<typeof uniformArray>, which = me): V4 => a.element(which) as unknown as V4;
  const at = of(where), heading = of(turn), swim = of(move), build = of(builds);

  const posed = (raw: V3, slack: F, flap: V3 | null): { place: V3; lean: F } => {
    const behind = max(float(MIDDLE).sub(raw.x), 0), stretch = behind.sub(1).clamp(0, 1).mul(build.y.sub(1));
    const amp = swim.y.mul(behind.mul(behind).mul(0.105).add(0.006)), wave = swim.x.sub(behind.mul(4.6)).sub(slack.mul(0.55));
    const curve = heading.w.mul(behind.sub(0.35).pow2()).mul(-0.42);
    const lean = amp.mul(cos(wave)).mul(4.6).sub(swim.y.mul(behind).mul(0.21).mul(sin(wave))).add(heading.w.mul(behind.sub(0.35)).mul(0.84)) as F;
    let p: V3 = vec3(raw.x.sub(stretch), raw.y.mul(mix(build.x, 1, smoothstep(0.8, 1.05, behind))), raw.z.add(amp.mul(sin(wave))).add(curve)) as V3;
    if (flap) { const beat = sin(swim.z.add(flap.x.mul(0.6))), reach = max(flap.y.sub(raw.x), 0); p = p.add(vec3(0, reach.mul(beat).mul(0.22), reach.mul(beat.mul(0.5).add(0.25)).mul(flap.x).mul(0.8)).mul(abs(flap.x).greaterThan(0.1).select(float(1), float(0)))) as V3; }
    return { place: at.xyz.add(spin(p, heading).mul(at.w)) as V3, lean };
  };
  const spin = (p: V3, by: V4): V3 => {
    const cy = by.x, sy = by.y, cp = cos(by.z), sp = sin(by.z), x = p.x.mul(cp).sub(p.y.mul(sp)), y = p.x.mul(sp).add(p.y.mul(cp));
    return vec3(x.mul(cy).add(p.z.mul(sy)), y, p.z.mul(cy).sub(x.mul(sy))) as V3;
  };
  const coat = (mine: F): Record<'back' | 'flank' | 'belly' | 'patch' | 'heading', V4> => { const i = int(mine.add(0.5)) as unknown as typeof me; return { back: of(backs, i), flank: of(flanks, i), belly: of(bellies, i), patch: of(patched, i), heading: of(turn, i) }; };

  const raw = positionGeometry as V3, still = posed(raw, float(0) as F, null), n0 = normalGeometry as V3;
  const leaned = normalize(vec3(n0.x.sub(still.lean.mul(n0.z)), n0.y, n0.z)) as V3;
  const turned = varying(vec4(spin(leaned, heading), float(me))) as V4, hide = varying(vec4(uv(), attribute<'float'>('eye', 'float'), raw.z)) as V4;
  const skin = hide.xy, eye = hide.z, side = hide.w;
  const body = submerged(bodyShape(), wet(still.place, SHOAL, (s) => {
    const { back, flank, belly, patch, heading: mine } = coat(turned.w), ahead = spin(vec3(1, 0, 0) as V3, mine), high = spin(vec3(0, 1, 0) as V3, mine);
    const n = normalize(turned.xyz).toVar(), e = 1 / 700, tex = sheets.goldfish.sample(skin).toVar();
    const du = sheets.goldfish.sample(skin.add(vec2(e, 0))).g.sub(tex.g), dv = sheets.goldfish.sample(skin.add(vec2(0, e * 2))).g.sub(tex.g);
    const bumped = normalize(n.add(ahead.mul(du.mul(1.5))).sub(high.mul(dv.mul(1.1)))) as V3;
    const v = float(1).sub(skin.y), blot = mx_noise_float(vec3(skin.x.mul(4.2).add(flank.w), v.mul(2.1), side.sign().mul(0.35).add(flank.w))) as unknown as F, speck = mx_noise_float(vec3(skin.mul(vec2(26, 13)), flank.w)) as unknown as F;
    const base = mix(mix(back.rgb, flank.rgb, smoothstep(0.1, 0.42, v)), belly.rgb, smoothstep(0.62, 0.93, v.add(blot.mul(0.08))));
    const spotted = mix(base, patch.rgb, smoothstep(0.02, 0.1, blot.add(back.w).sub(0.5)).mul(back.w.greaterThan(0.01).select(float(1), float(0))));
    const lines = tex.r.mul(2), gold = tex.b.mul(belly.w), mouth = float(1).sub(smoothstep(0.0, 0.02, abs(v.sub(0.56).sub(skin.x.mul(1.2))))).mul(float(1).sub(smoothstep(0.035, 0.06, skin.x)));
    const flesh = spotted.mul(pow(lines, mix(2.3, 1.8, smoothstep(0.28, 0.34, skin.x)))).mul(speck.mul(0.16).add(1)).mul(float(1).sub(mouth.mul(0.75))).mul(1.08);
    const r = length(skin), pupil = smoothstep(0.42, 0.48, r), iris = mix(vec3(0.9, 0.6, 0.18), flank.rgb.mul(0.55), smoothstep(0.62, 0.92, r)).mul(sin(r.mul(38)).mul(0.08).add(0.95));
    const ball = mix(vec3(0.006), iris, pupil), isEye = eye.greaterThan(0.5);
    const rim = pow(float(1).sub(clamp(dot(n, s.toEye), 0, 1)), 3).mul(0.14);
    const lit = inWater(s, { colour: isEye.select(ball, flesh) as V3, normal: isEye.select(n, bumped) as V3, gloss: isEye.select(float(1.5), gold.mul(1.0).add(0.16)) as F, tight: isEye.select(float(180), float(26)) as F, dapple: 0.62, shine: isEye.select(vec3(1), mix(vec3(1), flank.rgb.mul(1.3).add(0.3), 0.75)) as V3, through: 0.07 });
    return lit.add(spotted.mul(rim).mul(exp(s.path.mul(-1.2)))) as V3;
  }), SHOAL);

  const kind = attribute<'vec4'>('fin', 'vec4'), web = uv(), ripple = web.y.mul(kind.z), loose = posed(raw, ripple as F, kind.xyz as unknown as V3);
  const wavy = loose.place.add(spin(vec3(0, 0, 1) as V3, heading).mul(sin(swim.x.mul(0.8).sub(web.y.mul(2.6)).add(web.x.mul(5))).mul(web.y).mul(web.y).mul(kind.z).mul(0.026).mul(at.w))) as V3;
  const outward = varying(vec4(spin(normalize(vec3(n0.x.sub(loose.lean.mul(n0.z)), n0.y, n0.z)) as V3, heading), float(me))) as V4, sail = varying(vec3(web, kind.w)) as V3, rays = sail.z;
  const fins = submerged(finShape(), wet(wavy, SHOAL, (s) => {
    const { back, flank, belly } = coat(outward.w), n0 = normalize(outward.xyz).toVar(), n = n0.mul(dot(n0, s.toEye).greaterThan(0).select(float(1), float(-1))) as V3, t = sail.y;
    const comb = (k: F): F => pow(abs(sin(sail.x.mul(k).mul(Math.PI))), 5) as F, ray = mix(comb(rays as F), comb(rays.mul(2) as F), smoothstep(0.38, 0.62, t));
    const joint = sin(t.mul(95)).mul(0.07).add(0.95), thin = float(1).sub(ray);
    const torn = mx_noise_float(vec3(sail.x.mul(rays), t.mul(2), flank.w)) as unknown as F, edge = float(1).sub(smoothstep(0.93, 0.995, t.add(torn.mul(0.045))));
    const root = mix(flank.rgb, belly.rgb, 0.12), tip = mix(root, vec3(0.95, 0.7, 0.45), belly.w.mul(0.4).add(back.w.mul(0.5)));
    const colour = mix(root, tip, smoothstep(0.25, 1, t)).mul(mix(1.15, 0.8, thin)).mul(joint);
    const lit = inWater(s, { colour: colour as V3, normal: n, gloss: 0.16, tight: 30, through: 0.85, dapple: 0.5 });
    const solid = mix(float(0.97), mix(float(0.92), float(0.5), thin), smoothstep(0.0, 0.5, t)).mul(mix(1, 0.68, t));
    return vec4(lit, solid.mul(edge)) as V4;
  }, { transparent: true }), SHOAL);
  fins.renderOrder = 2;

  return {
    meshes: [body, fins],
    pose(fish) {
      fish.forEach((f, i) => {
        (where.array[i] as Vector4).set(f.x, f.y, f.z, f.long); (turn.array[i] as Vector4).set(Math.cos(f.yaw), Math.sin(f.yaw), f.pitch, f.bend);
        (move.array[i] as Vector4).set(f.beat, f.effort, f.row, 0); (shadows.array[i] as unknown as { set(x: number, y: number, z: number): void }).set(f.x, f.y, f.z);
      });
    },
  };
}
