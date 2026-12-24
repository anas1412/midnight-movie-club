import {
  AdditiveBlending, BackSide, BufferGeometry, Color, Float32BufferAttribute, Mesh, MeshBasicNodeMaterial, MeshStandardNodeMaterial, PointLight, SphereGeometry, Vector3,
  type Material, type MeshStandardMaterial, type Node, type Scene,
} from 'three/webgpu';
import {
  attribute, cameraPosition, cameraProjectionMatrix, cameraViewMatrix, clamp, color, dot, exp, float, Fn, fog, length, Loop, max, mix, mx_noise_float, normalize, normalWorld,
  positionGeometry, positionWorld, pow, roughness, smoothstep, uniformArray, vec3, vec4,
} from 'three/tsl';
import type { BakeLight } from '../../render/lightmap';
import { outdoors } from '../../render/ambience';
import { markNoSolid } from '../../render/layers';

/**
 * The street's weather: a still, foggy night after rain. The gas lamps light the fog, and the fog is
 * what the sky is: past it there is nothing to see. The lamps' light on the ground and the houses is
 * baked (render/lightmap.ts); what depends on where it is seen from, their glints on the wet road and
 * the halos round them, is worked out here from the same list of lamps, so all of it agrees.
 */

type V3 = Node<'vec3'>;
type F = Node<'float'>;

/** The gas lamps along both streets: where each mantle burns. Ground is `GROUND`; the light stands `LAMP_HEIGHT` over it. */
export const GROUND = -0.34, LAMP_HEIGHT = 3.45;
export const LAMPS: readonly { x: number; z: number }[] = [
  // The main road: this side, then the far side.
  { x: 2.9, z: 12.75 }, { x: -9.2, z: 12.6 }, { x: 18, z: 12.75 },
  { x: -3.5, z: 20.8 }, { x: 11, z: 20.8 },
  // The side street, which the cinema's window looks over: this side, then the far side.
  { x: -9.2, z: -5.5 }, { x: -9.2, z: -21 },
  { x: -16.9, z: 4.5 }, { x: -16.9, z: -11 }, { x: -16.9, z: -27 },
];
/** Lamps too far off to light anything here: only their halos are seen, one behind another into the fog. */
const FAR_LAMPS = [{ x: -9.2, z: -38 }, { x: -16.9, z: -45 }, { x: -9.2, z: -55 }, { x: 34, z: 12.75 }, { x: 26, z: 20.8 }, { x: 42, z: 20.8 }, { x: -24, z: 20.8 }, { x: -38, z: 20.8 }, { x: -30, z: 12.75 }];
/** Gaslight through a mantle, and how strong each lamp is (candela, as the bake's point lights take it). */
const GASLIGHT = 0xffb870, LAMP_POWER = 30;

/** What the fog looks like along a line of sight: lit from below by the town's lamps, dark overhead. Linear light. */
const fogLight = (dir: V3): V3 => {
  const up = clamp(dir.y, -0.2, 1);
  const low = vec3(0.058, 0.05, 0.044), high = vec3(0.0085, 0.0105, 0.0165);
  return mix(low, high, smoothstep(-0.05, 0.75, up).pow(0.7)) as unknown as V3;
};

/** Puts the fog in the scene. It lies outdoors only: the house keeps it out. */
export function layFog(scene: Scene): void {
  const away = positionWorld.sub(cameraPosition);
  const distance = max(length(away).sub(5), 0);
  scene.fogNode = fog(fogLight(normalize(away) as unknown as V3), exp(distance.mul(-0.03)).oneMinus().mul(outdoors));
}

/** The sky: the fog overhead, uneven, with the moon a pale patch in it over the roofs to the right. */
export function sky(): Mesh {
  const mat = new MeshBasicNodeMaterial({ side: BackSide, depthWrite: false, fog: false });
  const dir = normalize(positionWorld.sub(cameraPosition)) as unknown as V3;
  const banks = mx_noise_float(dir.mul(vec3(2.2, 6, 2.2))).mul(0.5).add(mx_noise_float(dir.mul(vec3(5, 13, 5))).mul(0.25));
  const moon = max(dot(dir, normalize(vec3(0.42, 0.62, -1))), 0);
  const haze = pow(moon, 24).mul(0.02).add(pow(moon, 260).mul(0.07)).add(smoothstep(0.99955, 0.9998, moon).mul(0.22));
  mat.colorNode = fogLight(dir).mul(banks.mul(smoothstep(0, 0.35, dir.y)).mul(0.45).add(1)).add(vec3(0.72, 0.84, 1).mul(haze).mul(banks.mul(0.5).add(1)));
  const mesh = new Mesh(new SphereGeometry(100, 32, 16), mat);
  mesh.renderOrder = -1;
  mesh.frustumCulled = false;
  markNoSolid(mesh);
  return mesh;
}

/** Where the lamps burn, for the shaders to go through one by one: written out lamp by lamp, they took seconds longer to build. */
const burning = uniformArray(LAMPS.map((l) => new Vector3(l.x, GROUND + LAMP_HEIGHT, l.z)), 'vec3');
const gaslight = color(GASLIGHT).mul(LAMP_POWER);

/** The lamps glinting on a wet surface `rough` rough: long streaks toward the eye, as on any wet road (GGX). */
const glints = Fn(([rough]: [F]) => {
  const eye = normalize(cameraPosition.sub(positionWorld)).toVar(), n = normalWorld.toVar();
  const a2 = rough.mul(rough).mul(rough).mul(rough).max(0.0004).toVar(), nv = max(dot(n, eye), 0.02).toVar();
  const sum = float(0).toVar();
  Loop(LAMPS.length, ({ i }) => {
    const to = (burning.element(i) as unknown as V3).sub(positionWorld).toVar(), d2 = dot(to, to).toVar(), l = to.div(d2.sqrt()).toVar(), h = normalize(l.add(eye)).toVar();
    const nh = clamp(dot(n, h), 0, 1), nl = clamp(dot(n, l), 0, 1).toVar(), away = clamp(dot(eye, h), 0, 1).oneMinus().toVar();
    const d = nh.mul(nh).mul(a2.sub(1)).add(1).toVar(), f2 = away.mul(away);
    const fresnel = f2.mul(f2).mul(away).mul(0.96).add(0.04);
    sum.addAssign(a2.div(d.mul(d).mul(Math.PI)).mul(fresnel).mul(nl).div(nl.add(nv).mul(2)).div(d2.add(0.5)));
  });
  return gaslight.mul(sum).mul(1.6);
}) as unknown as (rough: F) => V3;

/** The lamps' plain light on a surface, a little of it wrapping round: the fog scatters it from every side. */
const lampglow = Fn(() => {
  const n = normalWorld.toVar(), sum = float(0).toVar();
  Loop(LAMPS.length, ({ i }) => {
    const to = (burning.element(i) as unknown as V3).sub(positionWorld).toVar(), d2 = dot(to, to).toVar();
    sum.addAssign(clamp(dot(n, to.div(d2.sqrt())).mul(0.75).add(0.25), 0, 1).div(d2.add(0.3)));
  });
  return gaslight.mul(sum).div(Math.PI);
}) as unknown as () => V3;

/** The street's ground after rain: its own surface, with puddles lying in it and every lamp on the water. `puddles` 0..1. */
export function wet(from: Material, puddles: number): Material {
  const f = from as MeshStandardMaterial;
  const m = new MeshStandardNodeMaterial({ map: f.map, normalMap: f.normalMap, roughnessMap: f.roughnessMap, color: f.color, roughness: f.roughness });
  const pool = smoothstep(0.12, 0.4, mx_noise_float(vec3(positionWorld.x.mul(0.55), 3.7, positionWorld.z.mul(0.55))).add(puddles - 0.35));
  m.envMapIntensity = 1.6;
  // Water darkens what it lies on, and is smoother than it.
  m.colorNode = mix(vec3(1), vec3(0.6), pool).mul(color(f.color) as unknown as V3) as unknown as V3;
  m.emissiveNode = glints(mix(roughness.mul(0.75).add(0.08), float(0.16), pool) as unknown as F).add(fogLight(vec3(0, 0.12, 0) as unknown as V3).mul(pool).mul(pow(clamp(dot(normalize(cameraPosition.sub(positionWorld)), normalWorld), 0, 1).oneMinus(), 3)).mul(0.9));
  return m;
}

/**
 * Thin things by lamplight: branches, railings, the lamps' own posts. Too many small faces to be worth
 * a place in the bake, and too thin for shadows to be missed on them.
 */
export function lamplit(tint: number): Material {
  const m = new MeshBasicNodeMaterial();
  const soft = mix(vec3(0.03), vec3(0.075, 0.08, 0.1), normalWorld.y.mul(0.5).add(0.5)) as unknown as V3;
  m.colorNode = (color(tint) as unknown as V3).mul(lampglow().add(soft));
  return m;
}

/** The glow each lamp makes in the fog: one flat disc a lamp, always turned to the eye. */
export function halos(more: readonly { x: number; y: number; z: number; size: number }[] = []): Mesh {
  const centre: number[] = [], corner: number[] = [], normal: number[] = [];
  const all = [...[...LAMPS, ...FAR_LAMPS].map((l) => ({ ...l, y: GROUND + LAMP_HEIGHT, size: 3.4 })), ...more];
  for (const l of all) for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) {
    centre.push(l.x, l.y, l.z); corner.push(x, y, l.size); normal.push(0, 0, 1);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(centre, 3));
  g.setAttribute('normal', new Float32BufferAttribute(normal, 3));
  g.setAttribute('corner', new Float32BufferAttribute(corner, 3));
  const at = attribute<'vec3'>('corner', 'vec3');
  const m = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending, fog: false });
  // Drawn a little nearer than its lamp, so the lamp's own ironwork stands in the glow and does not cut it.
  const seen = cameraViewMatrix.mul(vec4(positionGeometry, 1));
  m.vertexNode = cameraProjectionMatrix.mul(vec4(seen.xy.add(at.xy.mul(at.z)), seen.z.add(0.35), 1));
  const r = length(at.xy), edge = clamp(r.oneMinus(), 0, 1);
  const far = length(positionGeometry.sub(cameraPosition));
  // Close by it is thin; further off there is more lit fog in the way, then too much.
  const through = exp(far.mul(-0.022)).mul(smoothstep(0.5, 9, far).mul(0.75).add(0.25));
  const glow = edge.pow(3).mul(0.16).add(exp(r.mul(-11)).mul(edge).mul(0.6));
  m.colorNode = color(GASLIGHT).mul(glow.mul(through));
  const mesh = new Mesh(g, m);
  mesh.frustumCulled = false;
  mesh.renderOrder = 5;
  markNoSolid(mesh);
  return mesh;
}

/** The lamps as lights, for the bake alone: in play they cost nothing (render/lightmap.ts). */
export function lampLights(): BakeLight[] {
  return LAMPS.map(({ x, z }) => {
    const light = new PointLight(new Color(GASLIGHT), 0, 0, 2);
    light.position.set(x, GROUND + LAMP_HEIGHT, z);
    light.shadow.mapSize.set(1024, 1024);
    Object.assign(light.shadow.camera, { near: 0.3, far: 45 });
    light.shadow.bias = -0.003;
    light.shadow.radius = 2;
    return { light, intensity: LAMP_POWER };
  });
}
