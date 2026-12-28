import { BackSide, BoxGeometry, Color, Mesh, MeshBasicMaterial, PlaneGeometry, Scene, SphereGeometry } from 'three';
import { AMBER } from '../world/props/lamp';

const HALF = { x: 4.5, z: 4 }, FLOOR = -1.5, CEILING = 1.6, DADO = -0.5;
const LEVEL = 2.6;

export function houseReflections(): Scene {
  const scene = new Scene();
  const paint = (r: number, g: number, b: number): MeshBasicMaterial => new MeshBasicMaterial({ color: new Color(r * LEVEL, g * LEVEL, b * LEVEL), side: BackSide });
  const walls = (y0: number, y1: number, mat: MeshBasicMaterial): void => {
    const box = new Mesh(new BoxGeometry(HALF.x * 2, y1 - y0, HALF.z * 2), mat);
    box.position.y = (y0 + y1) / 2;
    box.geometry.setIndex([...box.geometry.index!.array].filter((_, i) => i < 12 || i >= 24));
    box.geometry.clearGroups();
    scene.add(box);
  };
  walls(FLOOR, DADO, paint(0.1, 0.065, 0.048));
  walls(DADO, CEILING, paint(0.24, 0.125, 0.11));
  const flat = (y: number, up: boolean, mat: MeshBasicMaterial): void => {
    const m = new Mesh(new PlaneGeometry(HALF.x * 2, HALF.z * 2), mat);
    m.position.y = y;
    m.rotation.x = up ? Math.PI / 2 : -Math.PI / 2;
    scene.add(m);
  };
  flat(FLOOR, true, paint(0.26, 0.17, 0.115));
  flat(CEILING, false, paint(0.58, 0.5, 0.4));
  const lamp = new MeshBasicMaterial({ color: new Color(AMBER).multiplyScalar(5 * LEVEL) });
  for (const [x, y, z, r] of [[-3, 0.6, -3.8, 0.12], [3, 0.6, -3.8, 0.12], [-1.5, 0.6, 3.8, 0.12], [1.3, 0.6, 3.8, 0.12], [-3.9, 0.1, -3.2, 0.2], [3.85, 0.1, 1.6, 0.2], [1.2, 1, 0.8, 0.22]]) {
    const bulb = new Mesh(new SphereGeometry(r, 16, 12), lamp);
    bulb.position.set(x, y, z);
    scene.add(bulb);
  }
  return scene;
}
