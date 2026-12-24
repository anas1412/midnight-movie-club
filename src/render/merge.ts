import { BufferAttribute, BufferGeometry, DoubleSide, Mesh, MeshBasicMaterial, type Material, type Object3D } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { LAYER } from './layers';

const EMPTY = new BufferGeometry();

/**
 * Collapses every still mesh under `root` into one mesh per material, which
 * cuts hundreds of draw calls to a few dozen. Anything that moves must be
 * flagged `userData.dynamic` (it and its children are left alone).
 */
export function mergeStatic(root: Object3D): void {
  root.updateMatrixWorld(true);
  const toRoot = root.matrixWorld.clone().invert();
  const buckets = new Map<string, { material: Material; cast: boolean; receive: boolean; parts: BufferGeometry[] }>();
  const done: Mesh[] = [];

  const visit = (o: Object3D): void => {
    if (o.userData.dynamic || o.userData.noSolid) return;
    const m = o as Mesh;
    if (m.isMesh && !Array.isArray(m.material) && !('isSkinnedMesh' in m)) {
      const src = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
      for (const name of Object.keys(src.attributes)) if (name !== 'position' && name !== 'normal' && name !== 'uv') src.deleteAttribute(name);
      if (src.getAttribute('normal') && src.getAttribute('uv')) {
        src.applyMatrix4(m.matrixWorld.clone().premultiply(toRoot));
        const key = `${m.material.uuid}:${m.castShadow}:${m.receiveShadow}`;
        if (!buckets.has(key)) buckets.set(key, { material: m.material, cast: m.castShadow, receive: m.receiveShadow, parts: [] });
        buckets.get(key)!.parts.push(src);
        done.push(m);
      }
    }
    for (const child of o.children) visit(child);
  };
  visit(root);

  // Children first, so a parent whose children were all merged can go too.
  for (const m of done.reverse()) {
    if (m.children.length === 0) m.removeFromParent();
    else { m.geometry = EMPTY; m.frustumCulled = false; }
  }
  for (const b of buckets.values()) {
    const merged = new Mesh(mergeGeometries(b.parts), b.material);
    merged.castShadow = b.cast;
    merged.receiveShadow = b.receive;
    root.add(merged);
    for (const p of b.parts) p.dispose();
  }
}

/**
 * Has everything still under `root` (merged already) cast its shadow as one shape, whatever it is made of: a
 * shadow has no colours, and the lamps draw theirs anew every frame. The shape is on the layer only lamps see.
 */
export function castAsOne(root: Object3D): void {
  root.updateMatrixWorld(true);
  const toRoot = root.matrixWorld.clone().invert(), parts: BufferGeometry[] = [];
  const visit = (o: Object3D): void => {
    if (o.userData.dynamic) return;
    const m = o as Mesh;
    if (m.isMesh && m.castShadow && !('isSkinnedMesh' in m)) {
      const src = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry;
      const part = new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array(src.getAttribute('position').array), 3));
      parts.push(part.applyMatrix4(m.matrixWorld.clone().premultiply(toRoot)));
      m.castShadow = false;
    }
    for (const child of o.children) visit(child);
  };
  visit(root);
  if (!parts.length) return;
  const whole = new Mesh(mergeGeometries(parts), new MeshBasicMaterial({ side: DoubleSide }));
  whole.castShadow = true;
  whole.layers.set(LAYER.STAND_IN);
  root.add(whole);
}
