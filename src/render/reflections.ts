import { BackSide, BoxGeometry, Color, Mesh, MeshBasicMaterial, PlaneGeometry, Scene, SphereGeometry } from 'three';
import { AMBER } from '../world/props/lamp';

/**
 * What the house's varnish, brass and glass reflect: a room of the house itself, kept as plain
 * shapes of the right colours in the right places. It is drawn once and blurred for rougher
 * surfaces (renderer.ts). It used to be three's stock photographer's studio, whose tall white
 * panels stood out as white glare along treads and rails that no lamp in the house could cast,
 * coming and going as the camera moved.
 */

/** The room, half its width and depth, and its floor and ceiling from the middle a surface sees it from. Metres. */
const HALF = { x: 4.5, z: 4 }, FLOOR = -1.5, CEILING = 1.6, DADO = -0.5;
/** Sets the whole picture's brightness, so that the soft light it gives is as strong as the rooms are lit for. */
const LEVEL = 2.6;

export function houseReflections(): Scene {
  const scene = new Scene();
  const paint = (r: number, g: number, b: number): MeshBasicMaterial => new MeshBasicMaterial({ color: new Color(r * LEVEL, g * LEVEL, b * LEVEL), side: BackSide });
  // The walls: damask over dark panelling, both open boxes a surface looks out at from inside.
  const walls = (y0: number, y1: number, mat: MeshBasicMaterial): void => {
    const box = new Mesh(new BoxGeometry(HALF.x * 2, y1 - y0, HALF.z * 2), mat);
    box.position.y = (y0 + y1) / 2;
    // Its two caps would hide the floor and ceiling: groups 2 and 3 are the box's top and bottom.
    box.geometry.setIndex([...box.geometry.index!.array].filter((_, i) => i < 12 || i >= 24));
    box.geometry.clearGroups();
    scene.add(box);
  };
  walls(FLOOR, DADO, paint(0.1, 0.065, 0.048));
  walls(DADO, CEILING, paint(0.24, 0.125, 0.11));
  const flat = (y: number, up: boolean, mat: MeshBasicMaterial): void => {
    const m = new Mesh(new PlaneGeometry(HALF.x * 2, HALF.z * 2), mat);
    m.position.y = y;
    // Seen from its back: the floor from above, the ceiling from below.
    m.rotation.x = up ? Math.PI / 2 : -Math.PI / 2;
    scene.add(m);
  };
  flat(FLOOR, true, paint(0.26, 0.17, 0.115));
  flat(CEILING, false, paint(0.58, 0.5, 0.4));
  // The lamps: small and warm, high on the walls, and the chandelier's cluster off to one side.
  const lamp = new MeshBasicMaterial({ color: new Color(AMBER).multiplyScalar(5 * LEVEL) });
  for (const [x, y, z, r] of [[-3, 0.6, -3.8, 0.12], [3, 0.6, -3.8, 0.12], [-1.5, 0.6, 3.8, 0.12], [1.3, 0.6, 3.8, 0.12], [-3.9, 0.1, -3.2, 0.2], [3.85, 0.1, 1.6, 0.2], [1.2, 1, 0.8, 0.22]]) {
    const bulb = new Mesh(new SphereGeometry(r, 16, 12), lamp);
    bulb.position.set(x, y, z);
    scene.add(bulb);
  }
  return scene;
}
