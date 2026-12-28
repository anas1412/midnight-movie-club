import { InstancedBufferGeometry, SkinnedMesh, type BufferGeometry, type Node, type Skeleton } from 'three/webgpu';
import { abs, attribute, dFdx, dFdy, Discard, dot, float, floor, Fn, fract, If, instanceIndex, length, max, mix, mod, normalGeometry, normalLocal, positionGeometry, positionLocal, smoothstep, texture, varying, vec3, vec4 } from 'three/tsl';
import { markNoSolid } from '../render/layers';
import { own, TintedStandardMaterial } from '../render/materials/tinted';
import { PELT, pelt } from './pelt';

const DEEP = 0.5;

const MERGE = [0.25, 0.7] as const;
const merged = (bind: Node<'vec3'>): Node<'float'> => smoothstep(...MERGE, max(length(dFdx(bind)), length(dFdy(bind))).mul(PELT.strands / PELT.size));
const middling = (deep: Node<'float'>): Node<'float'> => mix(0.98, 0.84, deep);

const furHash = (cell: Node<'vec3'>): Node<'float'> => {
  const p = fract(cell.mul(vec3(0.1031, 0.103, 0.0973)));
  const q = p.add(dot(p, p.yxz.add(33.33)));
  return fract(q.x.add(q.y).mul(q.z));
};

class FurMaterial extends TintedStandardMaterial {
  furLength = 0;
  stride = 1;
  scales = 0;
}
type FurNodes = Partial<Pick<FurMaterial, 'positionNode' | 'colorNode' | 'tintNode'>>;
const kinds = new Map<string, FurNodes>();

export function furMaterial(shells: number, furLength: number, scales = 0): FurMaterial {
  const m = new FurMaterial({ vertexColors: true, roughness: 1, metalness: 0 });
  m.furLength = furLength; m.scales = scales;
  const kind = `${shells} ${scales > 0}`;
  let nodes = kinds.get(kind);
  if (!nodes) kinds.set(kind, nodes = furNodes(shells, scales > 0));
  return Object.assign(m, nodes);
}

function furNodes(shells: number, scaly: boolean): FurNodes {
  const m: FurNodes = {};
  const fur = attribute<'float'>('fur', 'float');
  const bind = positionGeometry;
  if (shells > 0) {
    const stride = own('stride', 'float'), shell = float(instanceIndex).mul(stride).add(stride).div(shells);
    const reach = fur.mul(own('furLength', 'float')).mul(shell);
    m.positionNode = positionLocal.add(normalLocal.normalize().mul(reach)).sub(vec3(0, reach.mul(shell).mul(0.45), 0));
    const layer = varying(shell);
    m.colorNode = Fn(() => {
      If(fur.lessThan(0.02), () => { Discard(); });
      const n = abs(normalGeometry).toVar();
      const flat = (p: Node<'vec3'>): Node<'vec2'> => n.y.greaterThan(max(n.x, n.z)).select(p.xz, n.x.greaterThan(n.z).select(p.zy, p.xy));
      const at = flat(bind).div(PELT.size).toVar(), dx = flat(dFdx(bind)).div(PELT.size).toVar(), dy = flat(dFdy(bind)).div(PELT.size).toVar();
      const one = merged(bind).toVar(), slope = mix(0.6, 1.2, one);
      const view = (lean: number): Node<'vec2'> => bind.xz.add(bind.y.mul(lean)).mul(0.37 / PELT.size);
      const tuft = texture(pelt(), view(0.7)).ba.add(texture(pelt(), view(-0.7).add(0.5)).ba).sub(1).mul(0.7).toVar();
      const strand = texture(pelt(), at.add(tuft.mul(layer).mul(0.05))).grad(dx.mul(slope), dy.mul(slope)).toVar();
      If(mix(strand.r, PELT.mean, one).lessThan(layer.mul(0.92)), () => { Discard(); });
      const deep = smoothstep(0, DEEP, fur);
      const lit = mix(mix(0.92, 0.58, deep), mix(1.02, 1.12, deep), layer);
      const shade = mix(lit, middling(deep), one).mul(strand.g.mul(0.24).add(0.88)).mul(tuft.x.mul(mix(0.3, 0.5, one)).add(1));
      return vec4(vec3(shade), 1);
    })();
  } else {
    const deep = smoothstep(0, DEEP, fur);
    let shade: Node<'float'> = mix(mix(1, 0.42, deep), middling(deep), merged(bind));
    if (scaly) {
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

export interface Coat {
  meshes: SkinnedMesh[];
  thin(on: boolean): void;
}

export function furMeshes(skin: BufferGeometry, fur: BufferGeometry, farFur: BufferGeometry, skeleton: Skeleton, shells: number, length: number, scales = 0): Coat {
  const base = new SkinnedMesh(skin, furMaterial(0, length, scales));
  base.receiveShadow = true;
  markNoSolid(base);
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
    markNoSolid(mesh);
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
