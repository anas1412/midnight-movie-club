import { Color, FrontSide, LatheGeometry, MeshPhysicalNodeMaterial, SkinnedMesh, Vector2, Vector3, type BufferGeometry, type Node, type Skeleton, type Texture } from 'three/webgpu';
import { abs, atan, attribute, clamp, Continue, cross, dFdx, dFdy, dot, exp, float, Fn, fract, fwidth, If, length, Loop, max, mix, normalize, normalMap, positionGeometry, positionView, referenceBuffer, sign, sin, smoothstep, uv, vec2, vec3 } from 'three/tsl';
import { skipOcclusion } from '../render/layers';
import type { Materials } from '../render/materials/library';
import { own, ownTexture, TintedPhysicalMaterial } from '../render/materials/tinted';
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

/** The joints of a guest: elbows, knees and hips, on each side. */
const JOINTS = 6;
/**
 * A guest's joints as the shader reads them: for each, where it is and how far it is bent now, then the
 * way the limb runs through it. One for each guest, on every garment they wear (`userData.creases`).
 */
export function creaseData(bends: Bend[]): Float32Array {
  const data = new Float32Array(JOINTS * 8);
  bends.forEach((b, i) => { b.at.toArray(data, i * 8); b.axis.toArray(data, i * 8 + 4); });
  return data;
}
/** Bends joint `i` this far, 0 to 1. */
export const setBend = (data: Float32Array, i: number, bent: number): void => { data[i * 8 + 3] = bent; };

/**
 * The creases a bending joint presses into cloth, in metres. The folds of cloth at rest are cut into the
 * garments themselves (tailoring/); these come only as the joint bends past how it hangs. Measured where
 * the garment was made (`p`, the unposed position), so they stay put on the cloth as the guest moves.
 */
function creased(p: Node<'vec3'>): Node<'float'> {
  // Read from the mesh being drawn, as its skeleton is: every guest's cloth is one shader.
  const joints = referenceBuffer('userData.creases', 'vec4', JOINTS * 2, null) as unknown as { element(i: Node<'int'>): Node<'vec4'> };
  return Fn(() => {
    const h = float(0).toVar();
    Loop(JOINTS, ({ i }) => {
      const joint = joints.element(i.mul(2)).toVar(), a = joints.element(i.mul(2).add(1)).xyz.toVar(), v = p.sub(joint.xyz).toVar();
      const s = dot(v, a).toVar(), side = v.sub(a.mul(s)).toVar(), r = length(side).toVar();
      // Most of a garment is nowhere near a given joint: leaving early skips most of the cost of cloth.
      If(abs(s).greaterThan(0.1).or(r.greaterThan(0.15)), () => { Continue(); });
      const turn = atan(dot(side, cross(a, vec3(0, 0, 1))), side.z);
      const near = exp(s.mul(s).negate().div(0.0014)).mul(float(1).sub(smoothstep(0.09, 0.15, r)));
      // They fan out from the crook of the joint and die away round the side of it.
      h.addAssign(joint.w.mul(near).mul(sin(s.mul(170).add(abs(sin(turn)).mul(3.4)).add(float(i).mul(1.7)))));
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

/** A garment's outside: what makes it this cloth and no other. How it is drawn is the same for all (clothNodes). */
class ClothMaterial extends TintedPhysicalMaterial {
  weave: Texture | null = null;
  weaveNormal: Texture | null = null;
  weaveRough: Texture | null = null;
  /** Metres one tile of the weave covers, how strongly it is bumped, and its roughness. */
  weaveLook = new Vector3();
  /** The stripe: metres from one to the next, its width, and how much of it shows (0: none). */
  stripe = new Vector3(1, 0, 0);
  /** The stripe's colour, as a share of the cloth's own, which it is multiplied into. */
  stripeShare = new Vector3(1, 1, 1);
}

/** The one set of nodes every cloth is drawn by. */
let nodes: Pick<ClothMaterial, 'tintNode' | 'sheenNode' | 'roughnessNode' | 'normalNode'> | null = null;
function clothNodes(): NonNullable<typeof nodes> {
  if (nodes) return nodes;
  const look = own('weaveLook', 'vec3'), stripe = own('stripe', 'vec3'), at = uv(), st = at.div(look.x), sew = attribute<'vec3'>('sew', 'vec3');
  const crease = creased(positionGeometry);

  // A stripe is woven in, so it runs with the grain; far off, where it is finer than a pixel, it fades to its average.
  const gap = stripe.x, wide = stripe.y;
  const fine = fwidth(at.x).max(1e-5), off = abs(fract(at.x.div(gap).add(0.5)).sub(0.5)).mul(gap);
  const line = float(1).sub(smoothstep(wide.mul(0.5).sub(fine.mul(0.5)), wide.mul(0.5).add(fine.mul(0.5)), off)).mul(clamp(wide.div(fine), 0, 1));
  // Sewn lines, and the row of stitches just in from a turned edge.
  // Across a room they are finer than a pixel, and fade instead of breaking up into dots.
  const near = (d: Node<'float'>, size: number): Node<'float'> => clamp(float(size).div(fwidth(d).max(1e-6)), 0, 1);
  const seam = float(1).sub(smoothstep(0.0006, 0.0022, abs(sew.x))).mul(near(sew.x, 0.0024)), stitch = float(1).sub(smoothstep(0.0004, 0.0012, abs(sew.y.sub(0.0055)))).mul(near(sew.y, 0.0012));
  const tintNode = ownTexture('weave', st).rgb.mul(mix(vec3(1), own('stripeShare', 'vec3'), line.mul(stripe.z)))
    .mul(float(1).sub(seam.mul(0.42))).mul(float(1).sub(stitch.mul(0.14))).mul(sew.z);

  // The surface: the weave, bumped by the creases of a bent joint, the groove of a seam and the pull of stitches.
  const weave = normalMap(ownTexture('weaveNormal', st), vec2(look.y));
  const normalNode = Fn(() => {
    const h = crease.sub(float(1).sub(smoothstep(0, 0.0035, abs(sew.x))).mul(near(sew.x, 0.0016)).mul(0.0014)).sub(stitch.mul(0.0004));
    const sx = dFdx(positionView), sy = dFdy(positionView), n = normalize(weave).toVar();
    const r1 = cross(sy, n), r2 = cross(n, sx), det = dot(sx, r1);
    const grad = sign(det).mul(dFdx(h).mul(r1).add(dFdy(h).mul(r2)));
    return normalize(max(abs(det), 1e-12).mul(n).sub(grad));
  })();
  // The bloom on the nap is light from all round, and there is none of that down in a fold.
  const sheenNode = own('sheenColor', 'color').mul(own('sheen', 'float')).mul(sew.z.mul(sew.z));
  nodes = { tintNode, sheenNode, roughnessNode: ownTexture('weaveRough', st).g.mul(look.z), normalNode };
  return nodes;
}
export function clothMaterial(f: Fabric & { weave: keyof typeof WEAVES }, mats: Materials): ClothMaterial {
  const tint = new Color(f.color), look = WEAVES[f.weave], maps = mats.maps(look.map), s = f.stripe;
  // Only the outside is drawn here; the inside is the lining (merge.ts).
  const m = new ClothMaterial({ side: FrontSide, color: tint, sheen: look.sheen, sheenRoughness: 0.55, sheenColor: tint.clone().lerp(new Color(0xffffff), 0.3) });
  m.weave = maps.map; m.weaveNormal = maps.normalMap; m.weaveRough = maps.roughnessMap;
  m.weaveLook.set(look.tile, look.bump, look.rough);
  if (s) {
    const c = new Color(s.color);
    m.stripe.set(s.gap, s.width, 0.8);
    m.stripeShare.set(c.r / Math.max(tint.r, 1e-3), c.g / Math.max(tint.g, 1e-3), c.b / Math.max(tint.b, 1e-3));
  }
  return Object.assign(m, clothNodes());
}

/** The colour inside a garment: its own, darker. */
export const liningColor = (f: Fabric): Color => new Color(f.color).multiplyScalar(0.5);

/** Whether a fabric is cloth, which has an inside, and not a chain or a string of beads. */
export const isCloth = (f: Fabric): boolean => f.weave !== 'gold' && f.weave !== 'pearl';

/** The outside of a garment, moving with `skeleton`. Its inside and its shadow are joined with the guest's others (merge.ts). */
export function garmentMesh(geometry: BufferGeometry, fabric: Fabric, mats: Materials, skeleton: Skeleton, creases: Float32Array): SkinnedMesh {
  const { weave } = fabric;
  const solid = weave === 'gold' ? { metalness: 1, roughness: 0.28 } : { roughness: 0.22, clearcoat: 0.8, clearcoatRoughness: 0.15 };
  const mesh = new SkinnedMesh(geometry, weave === 'gold' || weave === 'pearl' ? new MeshPhysicalNodeMaterial({ color: fabric.color, ...solid }) : clothMaterial({ ...fabric, weave }, mats));
  mesh.userData.creases = creases;
  mesh.receiveShadow = true;
  mesh.bind(skeleton);
  skipOcclusion(mesh);
  return mesh;
}

/** A button one unit across the middle of its radius, face up along +Y: a raised rim round a dished middle. */
export const BUTTON = new LatheGeometry([[0, 0.16], [0.45, 0.18], [0.62, 0.3], [0.82, 0.34], [0.97, 0.24], [1, 0.08], [0.94, -0.06]].reverse().map(([x, y]) => new Vector2(x, y)), 18);
