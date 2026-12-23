import { InstancedBufferGeometry, SkinnedMesh, type BufferGeometry, type Node, type Skeleton } from 'three/webgpu';
import { abs, attribute, dFdx, dFdy, Discard, dot, float, floor, Fn, fract, fwidth, If, instanceIndex, length, max, mix, mod, normalGeometry, normalLocal, positionGeometry, positionLocal, smoothstep, texture, varying, vec3, vec4 } from 'three/tsl';
import { skipOcclusion } from '../render/layers';
import { own, TintedStandardMaterial } from '../render/materials/tinted';
import { PELT, pelt } from './pelt';

/** How long fur is, as a share of the longest, when its roots are fully in the dark. */
const DEEP = 0.5;

/** A hash of a 3D cell, 0..1. */
const furHash = (cell: Node<'vec3'>): Node<'float'> => {
  const p = fract(cell.mul(vec3(0.1031, 0.103, 0.0973)));
  const q = p.add(dot(p, p.yxz.add(33.33)));
  return fract(q.x.add(q.y).mul(q.z));
};

/** What makes a coat this guest's and no other's. How it is drawn is the same for all (furNodes). */
class FurMaterial extends TintedStandardMaterial {
  /** The fur's length in metres. */
  furLength = 0;
  /** 1 or 2: every layer is drawn, or every other one. */
  stride = 1;
  /** Scales to a metre on bare hide (0: none). */
  scales = 0;
}
type FurNodes = Partial<Pick<FurMaterial, 'positionNode' | 'colorNode' | 'tintNode'>>;
/** The nodes each kind of coat is drawn by, made once and shared by every guest with that kind. */
const kinds = new Map<string, FurNodes>();

/**
 * The coat's shading, as a node material. `shells` is how many fur layers the mesh draws (0: the
 * skin itself), `furLength` the fur's length, `scales` scales a metre on bare hide (0: none).
 */
export function furMaterial(shells: number, furLength: number, scales = 0): FurMaterial {
  // Fully rough and not metal: a matt coat, lit by the same light as everything else in the house,
  // the room's soft environment light included (three's WebGPU Lambert material leaves that out,
  // and the coat came out black).
  const m = new FurMaterial({ vertexColors: true, roughness: 1, metalness: 0 });
  m.alphaToCoverage = shells > 0;
  m.furLength = furLength; m.scales = scales;
  const kind = `${shells} ${scales > 0}`;
  let nodes = kinds.get(kind);
  if (!nodes) kinds.set(kind, nodes = furNodes(shells, scales > 0));
  return Object.assign(m, nodes);
}

function furNodes(shells: number, scaly: boolean): FurNodes {
  const m: FurNodes = {};
  const fur = attribute<'float'>('fur', 'float');
  // Where the strand grows, measured on the body as it was built, not as it is posed.
  const bind = positionGeometry;
  if (shells > 0) {
    // Every layer of the coat is drawn in one go; which layer this is comes from its place in the batch.
    const stride = own('stride', 'float'), shell = float(instanceIndex).mul(stride).add(stride).div(shells);
    const reach = fur.mul(own('furLength', 'float')).mul(shell);
    m.positionNode = positionLocal.add(normalLocal.normalize().mul(reach)).sub(vec3(0, reach.mul(shell).mul(0.45), 0));
    const layer = varying(shell);
    // The vertex colour is multiplied in after this (vertexColors): here the strands' shape and shade.
    m.colorNode = Fn(() => {
      If(fur.lessThan(0.02), () => { Discard(); });
      // The pelt (pelt.ts) is laid flat on the body from the side it faces most: across the skin the
      // strands are scattered, and never cut through as a grid filling space was, in rings.
      const n = abs(normalGeometry).toVar();
      const flat = (p: Node<'vec3'>): Node<'vec2'> => n.y.greaterThan(max(n.x, n.z)).select(p.xz, n.x.greaterThan(n.z).select(p.zy, p.xy));
      // Its slopes come from the body, not from the chosen side, which jumps where one side meets the
      // next; a little sharper than they ask, so strands stay strands across a room.
      const at = flat(bind).div(PELT.size).toVar(), dx = flat(dFdx(bind)).mul(0.6 / PELT.size).toVar(), dy = flat(dFdy(bind)).mul(0.6 / PELT.size).toVar();
      // Tufts lean their own way, more toward their tips.
      const tuft = texture(pelt(), at.mul(0.37)).ba.sub(0.5).toVar();
      const strand = texture(pelt(), at.add(tuft.mul(layer).mul(0.05))).grad(dx, dy).toVar();
      const edge = strand.r.sub(layer.mul(0.92)).toVar();
      If(edge.lessThan(0), () => { Discard(); });
      const deep = smoothstep(0, DEEP, fur);
      const shade = mix(mix(0.92, 0.58, deep), mix(1.02, 1.12, deep), layer).mul(strand.g.mul(0.24).add(0.88)).mul(tuft.x.mul(0.3).add(1));
      return vec4(vec3(shade), smoothstep(0, max(fwidth(strand.r), 0.04), edge));
    })();
  } else {
    // The deeper the coat, the less light reaches its roots; between short hairs the skin is nearly as bright as they are.
    let shade: Node<'float'> = mix(1, 0.42, smoothstep(0, DEEP, fur));
    if (scaly) {
      // Bare hide: a grid of scales, each a slightly different shade, dark in the creases.
      // Each row is shifted half a scale, like roof tiles, and the corners are rounded.
      const cut = bind.mul(own('scales', 'float'));
      const row = mod(floor(cut.y), 2).mul(0.5);
      const q = cut.add(vec3(row, 0, row));
      const f = abs(fract(q).sub(0.5));
      const crease = smoothstep(0.3, 0.52, length(max(f.sub(0.12), 0)).add(0.12));
      shade = shade.mul(mix(1, 0.7, crease)).mul(furHash(floor(q)).mul(0.2).add(0.9));
    }
    m.tintNode = vec3(shade);
  }
  return m;
}

/** A guest's coat: the skin, and all the layers of fur over it as one mesh. */
export interface Coat {
  meshes: SkinnedMesh[];
  /** Draws every layer on the full mesh (`false`), or every other one on the light mesh (`true`): from across the room the coat looks the same at a fraction of the cost. */
  thin(on: boolean): void;
}

/**
 * The skin and its coat. Fur is drawn as thin layers stacked outward from the
 * skin, each one showing only the strands tall enough to reach it. The layers
 * are copies of one mesh drawn together, so a coat costs one draw, not one for each layer.
 */
export function furMeshes(skin: BufferGeometry, fur: BufferGeometry, farFur: BufferGeometry, skeleton: Skeleton, shells: number, length: number, scales = 0): Coat {
  const base = new SkinnedMesh(skin, furMaterial(0, length, scales));
  base.receiveShadow = true;
  // Its shadow and its place in the occlusion come from the guest's stand-in (merge.ts).
  skipOcclusion(base);
  const meshes: SkinnedMesh[] = [base];
  const layersOf = (g: BufferGeometry, count: number): InstancedBufferGeometry => {
    const layers = new InstancedBufferGeometry();
    layers.index = g.index;
    for (const name of Object.keys(g.attributes)) layers.setAttribute(name, g.attributes[name]);
    layers.instanceCount = count;
    return layers;
  };
  let mesh: SkinnedMesh | null = null, coat: FurMaterial | null = null;
  const full = layersOf(fur, shells), light = layersOf(farFur, Math.floor(shells / 2));
  if (shells > 0) {
    coat = furMaterial(shells, length);
    mesh = new SkinnedMesh(full, coat);
    mesh.receiveShadow = true;
    skipOcclusion(mesh);
    meshes.push(mesh);
  }
  for (const mesh of meshes) mesh.bind(skeleton);
  return {
    meshes,
    thin(on) {
      if (!mesh || !coat) return;
      coat.stride = on ? 2 : 1;
      mesh.geometry = on ? light : full;
    },
  };
}
