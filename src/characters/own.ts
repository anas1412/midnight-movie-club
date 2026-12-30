import { BufferAttribute, InstancedBufferGeometry, Mesh, SkinnedMesh, type Bone, type BufferGeometry, type Group, type Object3D } from 'three';
import { LAYER } from '../render/layers';
import { over } from './merge';
import type { Rig } from './rig';

const MOST = 0.5;

export function without(g: BufferGeometry, bones: ReadonlySet<number>): Uint32Array {
  const index = g.index!, si = g.getAttribute('skinIndex'), sw = g.getAttribute('skinWeight'), of = new Float32Array(si.count), kept: number[] = [];
  for (let i = 0; i < si.count; i++) for (let k = 0; k < 4; k++) if (bones.has(si.getComponent(i, k))) of[i] += sw.getComponent(i, k);
  for (let i = 0; i < index.count; i += 3) {
    const a = index.getX(i), b = index.getX(i + 1), c = index.getX(i + 2);
    if (of[a] < MOST && of[b] < MOST && of[c] < MOST) kept.push(a, b, c);
  }
  return new Uint32Array(kept);
}

function cut(g: BufferGeometry, bones: ReadonlySet<number>): BufferGeometry {
  const index = without(g, bones);
  if (!(g instanceof InstancedBufferGeometry)) return over(g, index);
  const out = new InstancedBufferGeometry();
  for (const name of Object.keys(g.attributes)) out.setAttribute(name, g.attributes[name]);
  out.setIndex(new BufferAttribute(index, 1));
  out.instanceCount = g.instanceCount;
  return out;
}

export function browOf(rig: Rig, worn: readonly BufferGeometry[]): number {
  const above = aboveNeck(rig), low = rig.rest('neck').y;
  let front = 0;
  for (const g of worn) {
    const pos = g.getAttribute('position'), si = g.getAttribute('skinIndex'), sw = g.getAttribute('skinWeight');
    for (let i = 0; i < pos.count; i++) {
      if (pos.getY(i) < low || pos.getZ(i) <= front) continue;
      let of = 0;
      for (let k = 0; k < 4; k++) if (above.has(si.getComponent(i, k))) of += sw.getComponent(i, k);
      if (of < MOST) front = pos.getZ(i);
    }
  }
  return Math.min(0.26, front + 0.025);
}

function aboveNeck(rig: Rig): Set<number> {
  const above = new Set<number>();
  rig.bone('neck').traverse((o) => { const i = rig.skeleton.bones.indexOf(o as Bone); if (i >= 0) above.add(i); });
  return above;
}

export function headless(group: Group, rig: Rig): { bodies: SkinnedMesh[]; whole: Object3D[] } {
  const above = aboveNeck(rig), whole: Object3D[] = [], bodies: SkinnedMesh[] = [];
  rig.bone('neck').traverse((o) => { if (o instanceof Mesh && o.layers.isEnabled(LAYER.SOLID)) whole.push(o); });
  for (const o of group.children) {
    if (!(o instanceof SkinnedMesh) || !o.layers.isEnabled(LAYER.SOLID)) continue;
    const body = new SkinnedMesh(cut(o.geometry, above), o.material);
    body.bind(o.skeleton, o.bindMatrix);
    body.receiveShadow = o.receiveShadow; body.renderOrder = o.renderOrder; body.boundingSphere = o.boundingSphere;
    Object.assign(body.userData, o.userData);
    body.layers.set(LAYER.OWN);
    whole.push(o); bodies.push(body);
  }
  return { bodies, whole };
}
