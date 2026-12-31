import { Box3, Vector3, type Mesh, type Object3D } from 'three';

export type Opening = readonly [Vector3, Vector3, Vector3, Vector3];
interface Thing { o: Object3D; box: Box3; room: number }

const away = new Vector3(), one = new Vector3(), two = new Vector3(), middle = new Vector3();

const from = (v: Vector3, c: Vector3, eye: { x: number; y: number; z: number }): Vector3 => v.set(c.x - eye.x, c.y - eye.y, c.z - eye.z);

export function through(eye: { x: number; y: number; z: number }, opening: Opening, box: Box3): boolean {
  middle.set(0, 0, 0);
  for (const c of opening) middle.addScaledVector(c, 0.25);
  middle.x -= eye.x; middle.y -= eye.y; middle.z -= eye.z;
  for (let i = 0; i < 4; i++) {
    away.crossVectors(from(one, opening[i], eye), from(two, opening[(i + 1) % 4], eye));
    if (away.dot(middle) < 0) away.negate();
    const { min, max } = box;
    if (away.x * ((away.x > 0 ? max.x : min.x) - eye.x) + away.y * ((away.y > 0 ? max.y : min.y) - eye.y) + away.z * ((away.z > 0 ? max.z : min.z) - eye.z) < 0) return false;
  }
  return true;
}

export class ViewThrough {
  private things: Thing[] = [];

  constructor(private openings: readonly Opening[], private roomOf: (box: Box3) => number | null, private standsIn: (eye: Vector3) => number | null) {}

  learn(roots: Object3D[]): void {
    this.things = [];
    const visit = (o: Object3D): void => {
      if (o.userData.dynamic || o.userData.swings) return;
      const m = o as Mesh;
      if (m.isMesh && m.geometry.getAttribute('position') && !('isInstancedMesh' in m) && !('isSkinnedMesh' in m)) {
        if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
        const box = m.geometry.boundingBox!.clone().applyMatrix4(m.matrixWorld), room = this.roomOf(box);
        if (room !== null && !box.isEmpty()) this.things.push({ o, box, room });
      }
      for (const child of o.children) visit(child);
    };
    for (const root of roots) { root.updateWorldMatrix(true, true); visit(root); }
  }

  private seesFrom(eye: Vector3, room: number, thing: Thing): boolean {
    for (let i = Math.min(room, thing.room); i < Math.max(room, thing.room); i++) if (!through(eye, this.openings[i], thing.box)) return false;
    return true;
  }

  hide(eye: Vector3, reflected: { eye: Vector3; room: number } | null = null): () => void {
    const room = this.standsIn(eye);
    if (room === null) return () => {};
    const hidden: { o: Object3D; mask: number }[] = [];
    for (const t of this.things) {
      if (this.seesFrom(eye, room, t) || (reflected && this.seesFrom(reflected.eye, reflected.room, t))) continue;
      hidden.push({ o: t.o, mask: t.o.layers.mask });
      t.o.layers.mask = 0;
    }
    return () => { for (const { o, mask } of hidden) o.layers.mask = mask; };
  }
}
