import { Group, Mesh, MeshBasicNodeMaterial, PlaneGeometry, Vector3, type Camera, type PerspectiveCamera } from 'three/webgpu';
import { LAYER, markNoSolid } from './layers';

const POINTS = 3;
const DOT = 4;
const CLEAR = 120;

const forward = new Vector3(), to = new Vector3();

interface Sight { dots: Mesh[]; blocked: boolean[]; since: number }

export class Sightlines {
  readonly group = new Group();
  private sights: Sight[];

  constructor(count: number, private camera: PerspectiveCamera) {
    camera.layers.enable(LAYER.SIGHT);
    const dot = new PlaneGeometry(1, 1), unseen = new MeshBasicNodeMaterial({ colorWrite: false, depthWrite: false, transparent: true, fog: false });
    this.sights = Array.from({ length: count }, () => {
      const s: Sight = { dots: [], blocked: [], since: 0 };
      for (let k = 0; k < POINTS; k++) {
        const m = new Mesh(dot, unseen);
        (m as Mesh & { occlusionTest: boolean }).occlusionTest = true;
        m.layers.set(LAYER.SIGHT);
        m.renderOrder = 1000;
        m.visible = false;
        markNoSolid(m);
        m.onBeforeRender = (renderer) => { s.blocked[k] = !!(renderer as unknown as { isOccluded(o: Mesh): boolean }).isOccluded(m); };
        s.dots.push(m);
        this.group.add(m);
      }
      return s;
    });
  }

  look(i: number, at: readonly Vector3[] | null): void {
    const { camera } = this, s = this.sights[i];
    camera.getWorldDirection(forward);
    s.dots.forEach((m, k) => {
      m.visible = at !== null;
      if (!at) return;
      m.position.copy(at[k]);
      m.quaternion.copy(camera.quaternion);
      const deep = to.copy(at[k]).sub(camera.position).dot(forward);
      m.scale.setScalar(Math.max(1e-4, (2 * deep * Math.tan((camera.fov * Math.PI) / 360) * DOT) / innerHeight));
    });
  }

  clear(i: number, now: number): boolean {
    const s = this.sights[i];
    if (s.blocked.some(Boolean)) s.since = now;
    return now - s.since > CLEAR;
  }
}

export function spotsOf(x: number, y: number, half: number, z: number, camera: Camera, out: Vector3[]): Vector3[] {
  [0, -half, half].forEach((d, k) => out[k].set(((x + d) / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2, z).unproject(camera));
  return out;
}
