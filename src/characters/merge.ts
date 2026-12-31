import { BufferAttribute, BufferGeometry, Color, DoubleSide, Matrix3, Matrix4, Mesh, MeshBasicNodeMaterial, MeshPhysicalNodeMaterial, MeshStandardNodeMaterial, BackSide, SkinnedMesh, Sphere, Vector3, type Bone, type Material, type MeshPhysicalMaterial, type Object3D } from 'three/webgpu';
import { attribute } from 'three/tsl';
import { LAYER } from '../render/layers';
import type { Rig } from './rig';

interface Piece {
  geometry: BufferGeometry;
  rides?: { to: Matrix4; bone: number };
  both?: boolean;
  color?: Color;
  finish?: [number, number, number, number];
}

export function over(g: BufferGeometry, index: Uint32Array): BufferGeometry {
  const out = new BufferGeometry();
  for (const name of Object.keys(g.attributes)) out.setAttribute(name, g.attributes[name]);
  out.setIndex(new BufferAttribute(index, 1));
  return out;
}

function join(pieces: Piece[], uv = false): BufferGeometry {
  const each = pieces.flatMap((p) => {
    const count = p.geometry.getAttribute('position').count, corners = p.geometry.index?.count ?? count;
    const place = new Int32Array(count).fill(-1), used: number[] = [];
    for (let i = 0; i < corners; i++) { const at = p.geometry.index ? p.geometry.index.getX(i) : i; if (place[at] < 0) { place[at] = used.length; used.push(at); } }
    const one = { p, place, used, corners, inside: false };
    return p.both ? [one, { ...one, inside: true }] : [one];
  });
  const points = each.reduce((n, e) => n + e.used.length, 0), corners = each.reduce((n, e) => n + e.corners, 0);
  const position = new Float32Array(points * 3), normal = new Float32Array(points * 3), index = new Uint32Array(corners);
  const skinIndex = new Float32Array(points * 4), skinWeight = new Float32Array(points * 4);
  const color = pieces[0].color ? new Float32Array(points * 3) : null, finish = pieces[0].finish ? new Float32Array(points * 4) : null, at = uv ? new Float32Array(points * 2) : null;
  const v = new Vector3(), turn = new Matrix3();
  let start = 0, corner = 0;
  for (const { p, place, used, corners: n, inside } of each) {
    const { geometry: g, rides } = p;
    if (!g.getAttribute('normal')) g.computeVertexNormals();
    const pos = g.getAttribute('position'), nor = g.getAttribute('normal'), tex = g.getAttribute('uv'), si = g.getAttribute('skinIndex'), sw = g.getAttribute('skinWeight');
    if (rides) turn.getNormalMatrix(rides.to);
    const flip = inside !== (rides ? rides.to.determinant() < 0 : false);
    for (let u = 0; u < used.length; u++) {
      const i = used[u], o = start + u;
      v.fromBufferAttribute(pos, i);
      if (rides) v.applyMatrix4(rides.to);
      v.toArray(position, o * 3);
      v.fromBufferAttribute(nor, i);
      if (rides) v.applyMatrix3(turn).normalize();
      if (inside) v.negate();
      v.toArray(normal, o * 3);
      if (rides && !si) { skinIndex[o * 4] = rides.bone; skinWeight[o * 4] = 1; } else for (let k = 0; k < 4; k++) { skinIndex[o * 4 + k] = si.getComponent(i, k); skinWeight[o * 4 + k] = sw.getComponent(i, k); }
      if (color) p.color!.toArray(color, o * 3);
      if (finish) finish.set(p.finish!, o * 4);
      if (at && tex) { at[o * 2] = tex.getX(i); at[o * 2 + 1] = tex.getY(i); }
    }
    for (let i = 0; i < n; i += 3) for (let k = 0; k < 3; k++) {
      const from = i + (flip ? 2 - k : k);
      index[corner++] = start + place[g.index ? g.index.getX(from) : from];
    }
    start += used.length;
  }
  const out = new BufferGeometry();
  out.setAttribute('position', new BufferAttribute(position, 3));
  out.setAttribute('normal', new BufferAttribute(normal, 3));
  out.setAttribute('skinIndex', new BufferAttribute(skinIndex, 4));
  out.setAttribute('skinWeight', new BufferAttribute(skinWeight, 4));
  if (color) out.setAttribute('color', new BufferAttribute(color, 3));
  if (finish) out.setAttribute('finish', new BufferAttribute(finish, 4));
  if (at) out.setAttribute('uv', new BufferAttribute(at, 2));
  out.setIndex(new BufferAttribute(index, 1));
  return out;
}

const HERE = new Matrix4();
function skinned(geometry: BufferGeometry, material: Material, rig: Rig): SkinnedMesh {
  const mesh = new SkinnedMesh(geometry, material);
  mesh.bind(rig.skeleton, HERE);
  return mesh;
}

const trim = ((): MeshPhysicalNodeMaterial => {
  const m = new MeshPhysicalNodeMaterial({ vertexColors: true }), finish = attribute<'vec4'>('finish', 'vec4');
  m.roughnessNode = finish.x;
  m.metalnessNode = finish.y;
  m.clearcoatNode = finish.z;
  m.clearcoatRoughnessNode = finish.w;
  return m;
})();

export function finishOf(material: Material): [number, number, number, number] | null {
  const m = material as MeshPhysicalMaterial & { isNodeMaterial?: boolean };
  if (!m.isMeshStandardMaterial || m.isNodeMaterial || m.transparent || m.alphaTest > 0 || m.flatShading || m.vertexColors || m.side === BackSide) return null;
  if (m.emissive.r + m.emissive.g + m.emissive.b > 0 || Object.values(m).some((v) => (v as { isTexture?: boolean } | null)?.isTexture)) return null;
  if (!m.isMeshPhysicalMaterial) return [m.roughness, m.metalness, 0, 0];
  if (m.sheen > 0 || m.transmission > 0 || m.iridescence > 0 || m.anisotropy > 0 || m.dispersion > 0 || m.ior !== 1.5 || m.specularIntensity !== 1) return null;
  return [m.roughness, m.metalness, m.clearcoat, m.clearcoatRoughness];
}

export function mergeRigid(rig: Rig): { meshes: SkinnedMesh[]; solid: Piece[] } {
  const plain: Piece[] = [], solid: Piece[] = [], meshes: SkinnedMesh[] = [];
  const others = new Map<string, { first: Mesh; parts: { piece: Piece; bone: Bone }[] }>();
  rig.skeleton.bones.forEach((bone, i) => {
    const found: Mesh[] = [];
    const walk = (o: Object3D): void => {
      for (const child of o.children) {
        if ((child as Bone).isBone) continue;
        if ((child as Mesh).isMesh && !Array.isArray((child as Mesh).material)) found.push(child as Mesh);
        walk(child);
      }
    };
    walk(bone);
    if (found.length === 0) return;
    bone.updateWorldMatrix(true, true);
    const inverse = bone.matrixWorld.clone().invert(), rest = rig.skeleton.boneInverses[i].clone().invert();
    for (const mesh of found) {
      const to = inverse.clone().premultiply(rest).multiply(mesh.matrixWorld), material = mesh.material as Material;
      const piece: Piece = { geometry: mesh.geometry, rides: { to, bone: i }, both: material.side === DoubleSide };
      const surface = !mesh.userData.noSolid, finish = surface ? finishOf(material) : null;
      if (surface) solid.push({ ...piece, both: false });
      if (finish) { plain.push({ ...piece, color: (material as MeshPhysicalMaterial).color, finish }); continue; }
      const key = `${material.uuid}|${mesh.receiveShadow}|${mesh.renderOrder}`, of = others.get(key);
      const part = { piece: { ...piece, both: false }, bone };
      if (of) of.parts.push(part); else others.set(key, { first: mesh, parts: [part] });
    }
    for (const mesh of found) mesh.removeFromParent();
  });
  if (plain.length) { const mesh = skinned(join(plain), trim, rig); mesh.receiveShadow = true; meshes.push(mesh); }
  for (const { first, parts } of others.values()) {
    const { bone } = parts[0], geometry = join(parts.map((p) => p.piece), true);
    let mesh: Mesh;
    if (parts.some((p) => p.bone !== bone || p.piece.geometry.getAttribute('skinIndex'))) { const worn = skinned(geometry, first.material as Material, rig); meshes.push(worn); mesh = worn; } else {
      geometry.applyMatrix4(rig.skeleton.boneInverses[parts[0].piece.rides!.bone]);
      geometry.deleteAttribute('skinIndex'); geometry.deleteAttribute('skinWeight');
      mesh = new Mesh(geometry, first.material);
      bone.add(mesh);
    }
    mesh.receiveShadow = first.receiveShadow;
    mesh.renderOrder = first.renderOrder;
    Object.assign(mesh.userData, first.userData);
  }
  return { meshes, solid };
}

const lining = new MeshStandardNodeMaterial({ side: BackSide, vertexColors: true, roughness: 0.95 });

const shape = new MeshBasicNodeMaterial({ shadowSide: DoubleSide });

export function standIn(rig: Rig, lined: { geometry: BufferGeometry; color: Color }[], solid: Piece[]): { lining: SkinnedMesh; whole: SkinnedMesh } {
  const none = new Color(0), geometry = join([...lined, ...solid.map((p) => ({ ...p, color: none }))]);
  const inside = new BufferGeometry();
  for (const name of Object.keys(geometry.attributes)) inside.setAttribute(name, geometry.attributes[name]);
  const corners = lined.reduce((n, g) => n + (g.geometry.index?.count ?? g.geometry.getAttribute('position').count), 0);
  inside.setIndex(new BufferAttribute((geometry.index!.array as Uint32Array).slice(0, corners), 1));
  geometry.deleteAttribute('color');
  const linings = skinned(inside, lining, rig), whole = skinned(geometry, shape, rig);
  linings.receiveShadow = true;
  linings.renderOrder = 1;
  whole.castShadow = true;
  whole.layers.set(LAYER.STAND_IN);
  return { lining: linings, whole };
}

const REACH = 0.45;

export function reachOf(rest: BufferGeometry): Sphere {
  rest.computeBoundingBox();
  const ball = new Sphere(), pos = rest.getAttribute('position'), v = new Vector3();
  rest.boundingBox!.getCenter(ball.center).setX(0).setZ(0);
  for (let i = 0; i < pos.count; i++) ball.radius = Math.max(ball.radius, v.fromBufferAttribute(pos, i).distanceTo(ball.center));
  ball.radius += REACH;
  return ball;
}
