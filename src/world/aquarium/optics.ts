import { DataTexture, MeshBasicNodeMaterial, RepeatWrapping, SRGBColorSpace, type Node, type Texture, type TextureNode } from 'three/webgpu';
import { cameraPosition, clamp, Discard, dot, exp, float, Fn, If, instanceIndex, length, max, min, mix, modelWorldMatrixInverse, normalize, pow, sign, smoothstep, sqrt, texture, uniform, uniformArray, varying, vec2, vec3, vec4 } from 'three/tsl';
import { ripples } from './ripples';
import { WATER } from './shoal';

type F = Node<'float'>; type V2 = Node<'vec2'>; type V3 = Node<'vec3'>; type V4 = Node<'vec4'>;
const { half: A, back: B, glass: G, top: S, floor: FLOOR } = WATER;
const REFLECTS = 3.4, INDEX = 1.33, SQUASH = 0.04;

export const now = uniform(0);
export const VIEWS = 5;
const viewList = Array.from({ length: VIEWS }, (_, i) => i);
const views = uniformArray(viewList, 'float');

export function viewsFrom(eye: { x: number; z: number }): number {
  const seen: number[] = [], beside = Math.abs(eye.x) > A + 0.01;
  if (eye.z > G) seen.push(0, ...(eye.x < A ? [1] : []), ...(eye.x > -A ? [2] : []));
  if (beside) seen.push(3, 4);
  if (!seen.length) seen.push(0);
  if (Math.hypot(eye.x, eye.z - G) > REFLECTS) for (const v of [1, 2, 4]) if (seen.includes(v)) seen.splice(seen.indexOf(v), 1);
  seen.forEach((v, i) => { views.array[i] = v; });
  return seen.length;
}

export const viewOf = (each: number): F => views.element(instanceIndex.div(each)) as unknown as F;

const eyeHere = modelWorldMatrixInverse.mul(vec4(cameraPosition, 1)).xyz as V3;

const mirrored = Fn(([p, view]: [V3, F]) => {
  const q = p.toVar();
  If(view.equal(1), () => { q.x.assign(float(2 * A).sub(p.x)); });
  If(view.equal(2), () => { q.x.assign(float(-2 * A).sub(p.x)); });
  If(view.equal(4), () => { q.z.assign(float(2 * G).sub(p.z)); });
  return q;
});

const bent = Fn(([p, view, eye]: [V3, F, V3]) => {
  const front = view.lessThan(2.5), side = sign(eye.x);
  const a = front.select(eye.z.sub(G), eye.x.mul(side).sub(A)).toVar(), w = max(front.select(float(G).sub(p.z), float(A).sub(p.x.mul(side))), 0).toVar();
  const from = front.select(eye.xy, eye.zy).toVar(), to = front.select(p.xy, p.zy).toVar();
  const l = max(length(to.sub(from)), 1e-5).toVar(), q = l.mul(a).div(a.add(w.div(INDEX))).toVar();
  for (let i = 0; i < 4; i++) {
    const air = sqrt(q.mul(q).add(a.mul(a))).mul(INDEX), r = l.sub(q), wet = sqrt(r.mul(r).add(w.mul(w)));
    q.assign(l.mul(air).div(air.add(wet)));
  }
  const at = from.add(to.sub(from).div(l).mul(q)).toVar(), r = l.sub(q), path = sqrt(r.mul(r).add(w.mul(w)));
  const hit = front.select(vec3(at.x, at.y, G), vec3(side.mul(A), at.y, at.x)).toVar();
  const out = hit.add(normalize(hit.sub(eye)).mul(path.mul(SQUASH)));
  return vec4(a.greaterThan(0.004).select(out, vec3(0, -50, 0)), path);
});

export const airy = (at: V3): V3 => normalize(eyeHere.sub(at)) as V3;

export interface Sight { position: V3; path: F; at: V3; toEye: V3; inPane: V3; front: F }

export function throughGlass(p: V3, view: F): Sight {
  const twin = mirrored(p, view) as V3, seen = bent(twin, view, eyeHere) as V4;
  const hit = seen.xyz.sub(normalize(seen.xyz.sub(eyeHere)).mul(seen.w.mul(SQUASH))), out = hit.sub(twin);
  const back = vec3(view.equal(1).or(view.equal(2)).select(out.x.negate(), out.x), out.y, view.equal(4).select(out.z.negate(), out.z));
  const where = varying(vec4(p, view.lessThan(2.5).select(float(1), float(0)))) as V4, way = varying(vec4(back, seen.w)) as V4;
  return { position: seen.xyz as V3, path: way.w, at: where.xyz as V3, toEye: normalize(way.xyz) as V3, inPane: varying(vec3(seen.xyz)) as V3, front: where.w };
}

const outside = Fn(([shown, front]: [V3, F]) => {
  const eye = eyeHere.toVar(), side = sign(eye.x);
  const a = front.greaterThan(0.5).select(float(G).sub(eye.z).div(shown.z.sub(eye.z)), side.mul(A).sub(eye.x).div(shown.x.sub(eye.x)));
  const at = eye.add(shown.sub(eye).mul(a)).toVar(), across = front.greaterThan(0.5).select(at.x.abs().sub(A), max(at.z.sub(G), float(B).sub(at.z)));
  return max(across, max(at.y.sub(S), float(FLOOR).sub(at.y)));
});

let waves: Texture | null = null;
const wavy = (at: V2): V4 => texture(waves ??= ripples(), at) as unknown as V4;

export const causticsAt = (p: V3): F => {
  const lean = p.xz.add(p.y.mul(vec2(0.13, 0.09)));
  const a = wavy(lean.mul(2.1).add(vec2(now.mul(0.021), now.mul(0.013)))).r, b = wavy(lean.mul(2.7).add(vec2(now.mul(-0.017), now.mul(0.019)).add(0.37))).r;
  return min(a, b).mul(5) as F;
};
export const slopeAt = (at: V2): V2 => wavy(at.mul(2.4).add(vec2(now.mul(0.03), now.mul(0.017)))).yz.add(wavy(at.mul(5.1).sub(vec2(now.mul(0.023), now.mul(-0.031)))).yz).sub(1) as V2;

const LAMP = vec3(1, 0.86, 0.64).mul(3.3), AROUND = vec3(0.17, 0.25, 0.18), HAZE = vec3(0.022, 0.062, 0.044), DRINKS = vec3(0.8, 0.2, 0.46);

export interface Look { colour: V3; normal: V3; gloss?: F | number; tight?: F | number; through?: F | number; shade?: F | number; dapple?: F | number; shine?: V3 }

const num = (v: F | number | undefined, or: number): F => (typeof v === 'object' ? v : float(v ?? or)) as F;

export const inWater = (s: Pick<Sight, 'at' | 'path' | 'toEye'>, look: Look): V3 => {
  const { at, path, toEye } = s, n = look.normal;
  const under = max(float(S).sub(at.y), 0), lamp = vec3(clamp(at.x, -0.4, 0.4), S + 0.05, 0.25).sub(at), far = length(lamp), way = lamp.div(max(far, 1e-3));
  const fall = float(0.3).div(far.add(0.2)), faces = dot(n, way);
  const net = mix(1, causticsAt(at).mul(0.95).add(0.12), smoothstep(0.01, 0.12, under).mul(num(look.dapple, 0.8)));
  const direct = LAMP.mul(fall).mul(net).mul(num(look.shade, 1));
  const wrapped = clamp(faces.mul(0.78).add(0.22), 0, 1).add(clamp(faces.negate(), 0, 1).mul(num(look.through, 0)));
  const around = AROUND.mul(exp(under.mul(-1.5))).mul(n.y.mul(0.3).add(0.7)).mul(num(look.shade, 1).mul(0.6).add(0.4));
  const glint = pow(clamp(dot(n, normalize(way.add(toEye))), 0, 1), num(look.tight, 40)).mul(num(look.gloss, 0));
  const lit = look.colour.mul(direct.mul(wrapped).add(around)).add(direct.mul(glint).mul(look.shine ?? vec3(1)));
  const shaft = wavy(vec2(at.x.mul(0.9).add(at.y.mul(0.25)).add(now.mul(0.008)), now.mul(0.011))).r.mul(5);
  const haze = HAZE.mul(exp(under.mul(-2.6)).mul(1.5).add(0.22)).mul(mix(1, shaft, exp(under.mul(-3)).mul(0.35)));
  return lit.mul(exp(DRINKS.mul(under.mul(0.7).add(path)).negate())).add(haze.mul(float(1).sub(exp(path.mul(-2.6))))) as V3;
};

export function wet(place: V3, each: number, paint: (s: Sight) => V3 | V4, options: { transparent?: boolean; view?: F } = {}): MeshBasicNodeMaterial {
  const m = new MeshBasicNodeMaterial({ side: 2, fog: false, transparent: options.transparent ?? false, depthWrite: !options.transparent });
  const view = options.view ?? viewOf(each), s = throughGlass(place, view);
  m.positionNode = s.position;
  m.colorNode = Fn(() => {
    If((outside(s.inPane, s.front) as F).greaterThan(0), () => { Discard(); });
    return vec4(paint(s) as V3, 1);
  })();
  if (options.transparent) m.colorNode = Fn(() => {
    If((outside(s.inPane, s.front) as F).greaterThan(0), () => { Discard(); });
    return paint(s) as V4;
  })();
  return m;
}

const blank = (rgba: number[]): DataTexture => { const t = new DataTexture(new Uint8Array(rgba), 1, 1); t.needsUpdate = true; return t; };
export type Sheet = 'gravel' | 'gravelNormal' | 'rock' | 'rockNormal' | 'root' | 'goldfish';
export const SHEETS: Record<Sheet, string> = { gravel: 'aquarium/gravel.webp', gravelNormal: 'aquarium/gravel-normal.webp', rock: 'aquarium/rock.webp', rockNormal: 'aquarium/rock-normal.webp', root: 'aquarium/root.webp', goldfish: 'aquarium/goldfish.webp' };
export const sheets: Record<Sheet, TextureNode> = {
  gravel: texture(blank([110, 95, 78, 255])), gravelNormal: texture(blank([128, 128, 255, 255])), rock: texture(blank([80, 82, 66, 255])), rockNormal: texture(blank([128, 128, 255, 255])),
  root: texture(blank([60, 44, 30, 255])), goldfish: texture(blank([128, 128, 60, 255])),
};
export function hangSheets(images: Record<Sheet, Texture>): void {
  for (const [name, t] of Object.entries(images) as [Sheet, Texture][]) {
    t.wrapS = t.wrapT = RepeatWrapping; t.anisotropy = 8;
    t.colorSpace = name === 'gravel' || name === 'rock' || name === 'root' ? SRGBColorSpace : '';
    sheets[name].value = t;
  }
}
