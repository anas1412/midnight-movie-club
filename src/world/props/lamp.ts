import { BackSide, BufferGeometry, CatmullRomCurve3, CylinderGeometry, Float32BufferAttribute, Group, MeshBasicMaterial, MeshStandardMaterial, SpotLight, TubeGeometry, Vector3 } from 'three';
import { add, turned } from '../../render/geometry';
import { seeShapes } from '../../render/layers';
import type { Materials } from '../../render/materials/library';
import { PALETTE, type Prop } from '../prop';

export interface LampProp extends Prop {
  /** Sets the lamp's brightness, 0 (off) to 1 (full). */
  setLevel(level: number): void;
  /** Sets the size of the shadow map, in pixels a side. */
  setShadowSize(pixels: number): void;
}

/** The warm colour of every bulb in the house. */
export const AMBER = 0xffb868;
/** A lamp's light at full level (setLevel(1)): what the baked lamplight is drawn at (render/lightmap.ts). */
export const LAMP_INTENSITY = 30;

/**
 * The pool of light under a lamp's shade, which casts the shadows. It is made before the lamp
 * itself, with the house's other lights: every light there will ever be is in the scene from
 * the first picture on, so no surface ever needs its shader built again for a new count of lights.
 */
export function lampLight(shadowSize: number): SpotLight {
  const pool = new SpotLight(AMBER, 0, 9, 1.15, 0.9, 1.6);
  pool.castShadow = true;
  pool.shadow.mapSize.set(shadowSize, shadowSize);
  pool.shadow.bias = -0.0008;
  pool.shadow.normalBias = 0.03;
  pool.shadow.camera.near = 0.2;
  // Everything the room's camera sees casts a shadow if it is marked to, and the guests' stand-ins for the guests.
  seeShapes(pool.shadow.camera.layers);
  // Drawn once a frame, when asked (HouseLights.castShadows). Left to itself, three draws a light's shadow
  // again for each camera that sees it: the mirror's reflection had both lamps' drawn a second time.
  pool.shadow.autoUpdate = false;
  pool.shadow.needsUpdate = true;
  return pool;
}

/** The shade's silk panels. */
const PANELS = 8;
/** A place on the shade: round it, from its lower edge (0) to its upper (1), and how far off the silk. Panels sag between their wires, and dip at the hem. */
function onBell(a: number, v: number, off: number): Vector3 {
  const p = Math.abs(Math.sin((a * PANELS) / 2)), r = (0.135 + 0.2 * (1 - v) ** 1.75 + 0.012 * v) * (1 - 0.045 * p) + off;
  return new Vector3(Math.cos(a) * r, 1.375 + 0.35 * v - 0.028 * p * (1 - v) ** 3, Math.sin(a) * r);
}
function bell(): BufferGeometry {
  const round = PANELS * 6, up = 10, pos: number[] = [], uv: number[] = [], idx: number[] = [];
  for (let j = 0; j <= up; j++) for (let i = 0; i <= round; i++) { const p = onBell((i / round) * Math.PI * 2, j / up, 0); pos.push(p.x, p.y, p.z); uv.push(i / round, j / up); }
  for (let j = 0; j < up; j++) for (let i = 0; i < round; i++) { const a = j * (round + 1) + i, b = a + 1, c = a + round + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

/** A brass floor lamp with a fringed silk shade, round the light `pool` from lampLight(). */
export function lamp(mats: Materials, pool: SpotLight): LampProp {
  const g = new Group();
  // Dull, aged brass. Polished brass threw the lamp's own light straight back off the foot as a white spot.
  const stand = new MeshStandardMaterial({ color: 0xb08a3c, metalness: 1, roughness: 0.62, envMapIntensity: 2 });
  // A stepped foot on three claws, and a column turned with two knops, reeded between them.
  add(g, turned([[0, 0.03], [0.15, 0.03], [0.158, 0.036], [0.158, 0.046], [0.146, 0.052], [0.118, 0.056], [0.108, 0.066], [0.07, 0.076], [0.042, 0.1], [0.03, 0.13], [0.034, 0.14], [0.034, 0.15], [0.02, 0.158],
    [0.018, 0.2], [0.032, 0.235], [0.036, 0.262], [0.026, 0.295], [0.019, 0.31], [0.0145, 0.32], [0.0145, 0.8], [0.02, 0.81], [0.03, 0.835], [0.03, 0.85], [0.02, 0.875], [0.0125, 0.885], [0.0125, 1.3], [0.024, 1.31], [0.028, 1.33], [0.02, 1.352], [0.012, 1.365], [0.012, 1.42], [0, 1.42]], 24), stand);
  for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2 + 0.4; add(g, turned([[0, 0], [0.018, 0.002], [0.026, 0.014], [0.022, 0.03], [0, 0.036]], 12), stand, { x: Math.cos(a) * 0.132, z: Math.sin(a) * 0.132 }); }
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; add(g, new CylinderGeometry(0.0034, 0.0034, 0.48, 5), stand, { x: Math.cos(a) * 0.0145, y: 0.56, z: Math.sin(a) * 0.0145, cast: false }); }

  const shadeMat = new MeshStandardMaterial({ color: 0xe9cf9a, roughness: 0.9, emissive: AMBER, emissiveIntensity: 1 });
  const shade = bell();
  add(g, shade, shadeMat, { cast: false });
  // The inside of the shade is a hand's width from the bulb. Lit like everything else it burned
  // to a white disc seen from above, so its brightness is set directly: warm cloth, never white.
  const lining = new MeshBasicMaterial({ color: 0xe9cf9a, side: BackSide });
  add(g, shade, lining, { cast: false });
  // Braid along both edges and down every seam, and a long silk fringe that follows the scallops.
  const braid = mats.felt(PALETTE.oxblood), loop = (v: number, n: number): Vector3[] => Array.from({ length: n }, (_, i) => onBell((i / n) * Math.PI * 2, v, 0.003));
  for (const [v, r] of [[0, 0.007], [1, 0.0055]]) add(g, new TubeGeometry(new CatmullRomCurve3(loop(v, 48), true), 96, r, 5, true), braid, { cast: false });
  for (let i = 0; i < PANELS; i++) add(g, new TubeGeometry(new CatmullRomCurve3([0, 0.25, 0.5, 0.75, 1].map((v) => onBell((i / PANELS) * Math.PI * 2, v, 0.002))), 10, 0.0035, 4), braid, { cast: false });
  const strand = new CylinderGeometry(0.0036, 0.0022, 0.085, 3, 1, true).translate(0, -0.0425, 0);
  for (let i = 0; i < 120; i++) { const p = onBell((i / 120) * Math.PI * 2, 0, 0); add(g, strand, braid, { x: p.x, y: p.y, z: p.z, cast: false }); }
  // The pull chain, and the finial the shade is held by.
  add(g, new CylinderGeometry(0.0014, 0.0014, 0.17, 4), stand, { x: 0.05, y: 1.36, z: 0.02, cast: false });
  add(g, turned([[0, 0], [0.006, 0.004], [0.007, 0.014], [0, 0.022]], 8), stand, { x: 0.05, y: 1.258, z: 0.02, cast: false });
  const bulb = mats.glow(AMBER, 1.3);
  add(g, turned([[0, 0], [0.03, 0.01], [0.045, 0.05], [0.03, 0.1], [0, 0.11]], 12), bulb, { y: 1.44, cast: false });

  // The pool of light under the shade casts the shadows. The shade glows by its own emissive cloth, with no light
  // thrown round the room: a glow light washed the walls flat, cost a light in every lit pixel, and looked worse without.
  pool.position.set(0, 1.5, 0);
  pool.target.position.set(0, 0, 0);
  g.add(pool, pool.target);

  return {
    object: g,
    setShadowSize(pixels: number) {
      if (pool.shadow.mapSize.x === pixels) return;
      pool.shadow.mapSize.set(pixels, pixels);
      // The renderer makes a new map of the new size the next time it draws the shadow.
      pool.shadow.map?.dispose();
      pool.shadow.map = null;
      pool.shadow.needsUpdate = true;
    },
    boxes: [{ x: 0, z: 0, w: 0.4, d: 0.4, h: 1.75 }],
    seats: [],
    setLevel(level: number) {
      pool.intensity = LAMP_INTENSITY * level;
      // Kept under the level where the shade blooms to white: a dim bulb behind cloth.
      shadeMat.emissiveIntensity = 0.1 + 0.5 * level;
      lining.color.set(0xf2c98a).multiplyScalar(0.12 + 0.62 * level);
      // Seen through the open top of the shade: bright, but not a white disc.
      bulb.color.set(AMBER).multiplyScalar(0.3 + 1.0 * level);
    },
  };
}
