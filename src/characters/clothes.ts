import { BackSide, Color, DoubleSide, FrontSide, LatheGeometry, MeshPhysicalNodeMaterial, MeshStandardNodeMaterial, SkinnedMesh, Vector2, Vector3, type BufferGeometry, type Node, type Skeleton } from 'three/webgpu';
import { abs, atan, attribute, clamp, Continue, cross, dFdx, dFdy, dot, exp, float, Fn, fract, fwidth, If, length, Loop, max, mix, normalize, normalMap, positionGeometry, positionView, sign, sin, smoothstep, texture, uniform, uniformArray, uv, vec2, vec3 } from 'three/tsl';
import type { Materials } from '../render/materials/library';
import { TintedPhysicalMaterial } from '../render/materials/tinted';
import type { TextureName } from '../render/textures';
import type { Rig } from './rig';
import type { Fabric, Weave } from './tailoring/wear';

/** Where cloth bunches: a joint, and the direction of the limb through it. `still` is how far it is bent standing. */
export interface Bend { at: Vector3; axis: Vector3; bone: string }

/** The elbows, knees and hips of a guest, where sleeves and trouser legs crease as they bend. */
export function bends(rig: Rig): Bend[] {
  const out: Bend[] = [];
  for (const s of ['L', 'R']) {
    const arm = rig.rest(`arm${s}`), fore = rig.rest(`fore${s}`), hand = rig.rest(`hand${s}`);
    const thigh = rig.rest(`thigh${s}`), shin = rig.rest(`shin${s}`), foot = rig.rest(`foot${s}`);
    const along = hand.clone().sub(arm).normalize(), down = foot.clone().sub(thigh).normalize();
    out.push({ at: fore.clone(), axis: along, bone: `fore${s}` }, { at: shin.clone(), axis: down, bone: `shin${s}` }, { at: thigh.clone().lerp(shin, 0.12), axis: down, bone: `thigh${s}` });
  }
  return out;
}

/**
 * The creases a bending joint presses into cloth, in metres. The folds of cloth at rest are cut into the
 * garments themselves (tailoring/); these come only as the joint bends past how it hangs. Measured where
 * the garment was made (`p`, the unposed position), so they stay put on the cloth as the guest moves.
 */
function creased(p: Node<'vec3'>, creases: Bend[], flex: { value: number[] }): Node<'float'> {
  const bendAt = uniformArray<'vec3'>(creases.map((c) => c.at), 'vec3');
  const bendAxis = uniformArray<'vec3'>(creases.map((c) => c.axis), 'vec3');
  // The same array the guest writes each frame (Character): read again on every draw.
  const flexed = uniformArray<'float'>(flex.value, 'float');
  return Fn(() => {
    const h = float(0).toVar();
    Loop(creases.length, ({ i }) => {
      const v = p.sub(bendAt.element(i)).toVar(), a = bendAxis.element(i).toVar();
      const s = dot(v, a).toVar(), side = v.sub(a.mul(s)).toVar(), r = length(side).toVar();
      // Most of a garment is nowhere near a given joint: leaving early skips most of the cost of cloth.
      If(abs(s).greaterThan(0.1).or(r.greaterThan(0.15)), () => { Continue(); });
      const turn = atan(dot(side, cross(a, vec3(0, 0, 1))), side.z);
      const near = exp(s.mul(s).negate().div(0.0014)).mul(float(1).sub(smoothstep(0.09, 0.15, r)));
      // They fan out from the crook of the joint and die away round the side of it.
      h.addAssign(flexed.element(i).mul(near).mul(sin(s.mul(170).add(abs(sin(turn)).mul(3.4)).add(float(i).mul(1.7)))));
    });
    return h.mul(0.0022);
  }).once()().toVar('clothCrease');
}

/** How each cloth is worn: its texture, how many metres one tile of it covers, and how it takes the light. */
const WEAVES: Record<Exclude<Weave, 'gold' | 'pearl'>, { map: TextureName; tile: number; bump: number; rough: number; sheen: number }> = {
  worsted: { map: 'worsted', tile: 0.034, bump: 0.5, rough: 1, sheen: 0.35 },
  herringbone: { map: 'herringbone', tile: 0.062, bump: 0.8, rough: 1, sheen: 0.4 },
  flannel: { map: 'flannel', tile: 0.04, bump: 0.6, rough: 1, sheen: 0.55 },
  poplin: { map: 'poplin', tile: 0.034, bump: 0.4, rough: 1, sheen: 0.12 },
  satin: { map: 'satin', tile: 0.03, bump: 0.25, rough: 1, sheen: 0.1 },
  quilted: { map: 'quilted', tile: 0.024, bump: 0.8, rough: 1.05, sheen: 0.1 },
  velvet: { map: 'pile', tile: 0.12, bump: 0.5, rough: 0.95, sheen: 1 },
  knit: { map: 'knit', tile: 0.044, bump: 0.8, rough: 1, sheen: 0.45 },
  fairisle: { map: 'fairisle', tile: 0.132, bump: 0.8, rough: 1, sheen: 0.25 },
  rib: { map: 'rib', tile: 0.044, bump: 1, rough: 1, sheen: 0.45 },
};

/** A garment's outside. Every cloth is the same shader, with its own weave, colour and stripe. */
function clothMaterial(f: Fabric & { weave: keyof typeof WEAVES }, mats: Materials, creases: Bend[], flex: { value: number[] }): TintedPhysicalMaterial {
  const tint = new Color(f.color), look = WEAVES[f.weave], maps = mats.maps(look.map);
  // Only the outside is drawn here; the inside is the lining, below. The shadow still comes from both faces.
  const m = new TintedPhysicalMaterial({ side: FrontSide, shadowSide: DoubleSide, color: tint, sheen: look.sheen, sheenRoughness: 0.55, sheenColor: tint.clone().lerp(new Color(0xffffff), 0.3) });
  const at = uv(), st = at.div(uniform(look.tile)), sew = attribute<'vec3'>('sew', 'vec3');
  const crease = creased(positionGeometry, creases, flex);

  // A stripe is woven in, so it runs with the grain; far off, where it is finer than a pixel, it fades to its average.
  const s = f.stripe, c = new Color(s?.color ?? 0xffffff), gap = uniform(s?.gap ?? 1), wide = uniform(s?.width ?? 0);
  const fine = fwidth(at.x).max(1e-5), off = abs(fract(at.x.div(gap).add(0.5)).sub(0.5)).mul(gap);
  const line = float(1).sub(smoothstep(wide.mul(0.5).sub(fine.mul(0.5)), wide.mul(0.5).add(fine.mul(0.5)), off)).mul(clamp(wide.div(fine), 0, 1));
  // As a share of the cloth's own colour, which it is multiplied into.
  const share = uniform(new Vector3(c.r / Math.max(tint.r, 1e-3), c.g / Math.max(tint.g, 1e-3), c.b / Math.max(tint.b, 1e-3)));
  // Sewn lines, and the row of stitches just in from a turned edge.
  // Across a room they are finer than a pixel, and fade instead of breaking up into dots.
  const near = (d: Node<'float'>, size: number): Node<'float'> => clamp(float(size).div(fwidth(d).max(1e-6)), 0, 1);
  const seam = float(1).sub(smoothstep(0.0006, 0.0022, abs(sew.x))).mul(near(sew.x, 0.0024)), stitch = float(1).sub(smoothstep(0.0004, 0.0012, abs(sew.y.sub(0.0055)))).mul(near(sew.y, 0.0012));
  m.tintNode = texture(maps.map, st).rgb.mul(mix(vec3(1), share, line.mul(uniform(s ? 0.8 : 0))))
    .mul(float(1).sub(seam.mul(0.42))).mul(float(1).sub(stitch.mul(0.14))).mul(sew.z);
  // The bloom on the nap is light from all round, and there is none of that down in a fold.
  m.sheenNode = uniform(new Vector3(m.sheenColor.r, m.sheenColor.g, m.sheenColor.b).multiplyScalar(look.sheen)).mul(sew.z.mul(sew.z));
  m.roughnessNode = texture(maps.roughnessMap, st).g.mul(uniform(look.rough));

  // The surface: the weave, bumped by the creases of a bent joint, the groove of a seam and the pull of stitches.
  const weave = normalMap(texture(maps.normalMap, st), vec2(uniform(look.bump)));
  m.normalNode = Fn(() => {
    const h = crease.sub(float(1).sub(smoothstep(0, 0.0035, abs(sew.x))).mul(near(sew.x, 0.0016)).mul(0.0014)).sub(stitch.mul(0.0004));
    const sx = dFdx(positionView), sy = dFdy(positionView), n = normalize(weave).toVar();
    const r1 = cross(sy, n), r2 = cross(n, sx), det = dot(sx, r1);
    const grad = sign(det).mul(dFdx(h).mul(r1).add(dFdy(h).mul(r2)));
    return normalize(max(abs(det), 1e-12).mul(n).sub(grad));
  })();
  return m;
}

/**
 * The inside of a garment: a plain, darker cloth. It shows only where a hem hangs free or a cuff opens,
 * so it is cheap to shade, and it is drawn after everything else: by then the outside of the cloth
 * hides nearly all of it, and the hidden part is skipped before it is shaded.
 */
function liningMaterial(f: Fabric): MeshStandardNodeMaterial {
  return new MeshStandardNodeMaterial({ side: BackSide, color: new Color(f.color).multiplyScalar(0.5), roughness: 0.95 });
}

/** A garment, as its outside and its lining, both moving with `skeleton`. */
export function garmentMeshes(geometry: BufferGeometry, fabric: Fabric, mats: Materials, skeleton: Skeleton, creases: Bend[], flex: { value: number[] }): SkinnedMesh[] {
  const { weave } = fabric;
  if (weave === 'gold' || weave === 'pearl') {
    // Chains and beads: solid, so there is no inside to draw.
    const look = weave === 'gold' ? { metalness: 1, roughness: 0.28, envMapIntensity: 4 } : { roughness: 0.22, clearcoat: 0.8, clearcoatRoughness: 0.15, envMapIntensity: 2 };
    const m = new SkinnedMesh(geometry, new MeshPhysicalNodeMaterial({ color: fabric.color, ...look }));
    m.receiveShadow = true;
    m.frustumCulled = false;
    m.bind(skeleton);
    return [m];
  }
  const outside = new SkinnedMesh(geometry, clothMaterial({ ...fabric, weave }, mats, creases, flex));
  outside.castShadow = true;
  const lining = new SkinnedMesh(geometry, liningMaterial(fabric));
  lining.castShadow = false;
  lining.renderOrder = 1;
  for (const mesh of [outside, lining]) {
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    mesh.bind(skeleton);
  }
  return [outside, lining];
}

/** A button one unit across the middle of its radius, face up along +Y: a raised rim round a dished middle. */
export const BUTTON = new LatheGeometry([[0, 0.16], [0.45, 0.18], [0.62, 0.3], [0.82, 0.34], [0.97, 0.24], [1, 0.08], [0.94, -0.06]].reverse().map(([x, y]) => new Vector2(x, y)), 18);
