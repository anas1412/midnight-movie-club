import { BufferAttribute, BufferGeometry, DoubleSide, Matrix3, Mesh, MeshBasicMaterial, type Material, type Matrix4, type Object3D } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { LAYER } from './layers';
import { atOnce } from '../core/slowly';
import { weld } from './weld';

const EMPTY = new BufferGeometry();

interface Part { geometry: BufferGeometry; to: Matrix4 }
const cornersOf = ({ index, attributes }: BufferGeometry): number => index?.count ?? attributes.position.count;

export function placed(parts: Part[]): BufferGeometry {
  const corners = parts.reduce((n, p) => n + cornersOf(p.geometry), 0), at = new Float32Array(corners * 3), way = new Float32Array(corners * 3), uv = new Float32Array(corners * 2), turn = new Matrix3();
  let k = 0;
  for (const { geometry, to } of parts) {
    const p = geometry.getAttribute('position').array, n = geometry.getAttribute('normal').array, t = geometry.getAttribute('uv').array, from = geometry.index?.array, m = to.elements, q = turn.getNormalMatrix(to).elements;
    for (let i = 0, many = cornersOf(geometry); i < many; i++, k++) {
      const c = from ? from[i] : i, x = p[c * 3], y = p[c * 3 + 1], z = p[c * 3 + 2], nx = n[c * 3], ny = n[c * 3 + 1], nz = n[c * 3 + 2];
      const w = 1 / (m[3] * x + m[7] * y + m[11] * z + m[15]);
      at[k * 3] = (m[0] * x + m[4] * y + m[8] * z + m[12]) * w;
      at[k * 3 + 1] = (m[1] * x + m[5] * y + m[9] * z + m[13]) * w;
      at[k * 3 + 2] = (m[2] * x + m[6] * y + m[10] * z + m[14]) * w;
      const wx = q[0] * nx + q[3] * ny + q[6] * nz, wy = q[1] * nx + q[4] * ny + q[7] * nz, wz = q[2] * nx + q[5] * ny + q[8] * nz, per = 1 / (Math.sqrt(wx * wx + wy * wy + wz * wz) || 1);
      way[k * 3] = wx * per; way[k * 3 + 1] = wy * per; way[k * 3 + 2] = wz * per;
      uv[k * 2] = t[c * 2]; uv[k * 2 + 1] = t[c * 2 + 1];
    }
  }
  return new BufferGeometry().setAttribute('position', new BufferAttribute(at, 3)).setAttribute('normal', new BufferAttribute(way, 3)).setAttribute('uv', new BufferAttribute(uv, 2));
}

export const mergeStatic = (root: Object3D): void => atOnce(mergeSlowly(root));

export function* mergeSlowly(root: Object3D): Generator<void, void> {
  root.updateMatrixWorld(true);
  const toRoot = root.matrixWorld.clone().invert();
  const buckets = new Map<string, { material: Material; cast: boolean; receive: boolean; parts: Part[] }>();
  const done: Mesh[] = [];

  const visit = (o: Object3D): void => {
    if (o.userData.dynamic || o.userData.noSolid || o.userData.swings) return;
    const m = o as Mesh;
    if (m.isMesh && !Array.isArray(m.material) && !('isSkinnedMesh' in m) && m.geometry.getAttribute('normal') && m.geometry.getAttribute('uv')) {
      const key = `${m.material.uuid}:${m.castShadow}:${m.receiveShadow}`;
      if (!buckets.has(key)) buckets.set(key, { material: m.material, cast: m.castShadow, receive: m.receiveShadow, parts: [] });
      buckets.get(key)!.parts.push({ geometry: m.geometry, to: m.matrixWorld.clone().premultiply(toRoot) });
      done.push(m);
    }
    for (const child of o.children) visit(child);
  };
  visit(root);

  for (const m of done.reverse()) {
    if (m.children.length === 0) m.removeFromParent();
    else { m.geometry = EMPTY; m.frustumCulled = false; }
  }
  for (const b of buckets.values()) {
    const merged = new Mesh(placed(b.parts), b.material);
    merged.castShadow = b.cast;
    merged.receiveShadow = b.receive;
    root.add(merged);
    yield;
  }
}

export function castersIn(root: Object3D): () => void {
  const casting: Mesh[] = [];
  const visit = (o: Object3D): void => {
    if (o.userData.dynamic) return;
    const m = o as Mesh;
    if (m.isMesh && m.castShadow && !('isSkinnedMesh' in m)) { casting.push(m); m.castShadow = false; }
    for (const child of o.children) visit(child);
  };
  visit(root);
  return () => {
    if (!casting.length) return;
    root.updateMatrixWorld(true);
    const toRoot = root.matrixWorld.clone().invert();
    const parts = casting.map((m) => {
      const part = new BufferGeometry().setAttribute('position', m.geometry.getAttribute('position')).setIndex(m.geometry.index);
      return weld(part).applyMatrix4(m.matrixWorld.clone().premultiply(toRoot));
    });
    const whole = new Mesh(mergeGeometries(parts), new MeshBasicMaterial({ side: DoubleSide }));
    whole.castShadow = true;
    whole.layers.set(LAYER.STAND_IN);
    root.add(whole);
  };
}

export const castAsOne = (root: Object3D): void => castersIn(root)();
