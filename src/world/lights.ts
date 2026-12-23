import { AmbientLight, DirectionalLight, PointLight, type Object3D, type SpotLight } from 'three';
import { placeFill } from '../render/ambience';
import { LAYOUT } from './layout';
import { lampLight } from './props/lamp';

/**
 * Every light the house will ever have, made before anything else and kept in the scene
 * throughout, dimmed to nothing where it is not wanted. Each surface's shader is built for one
 * count of lights; a light arriving later, or one switched off by hiding it, would have every
 * surface's shader built again mid-game, which is a stutter, or every shader built twice in
 * advance. The screen's spill (show/screen.ts) keeps to the same rule.
 */
export interface HouseLights {
  /** Soft light from all round: warm lamplight indoors, cool moonlight out (render/ambience.ts). */
  fill: AmbientLight;
  /** The floor lamps' pools of light, in the order lampA, lampB of the layout. The lamps are built round them later. */
  lamps: SpotLight[];
  /** The lamp in the porch over the front door. */
  porch: PointLight;
  /** The moon over the street. */
  moon: DirectionalLight;
  /** The lantern hanging in the hall. It casts no shadow. */
  hall: PointLight;
  /**
   * Has the lamps' shadows drawn afresh in the next picture. Call once a frame while anyone is up in the
   * cinema: nothing else there that casts a shadow moves, so with everyone downstairs the last ones still hold.
   */
  castShadows(): void;
}

export function houseLights(scene: Object3D, shadowSize: number): HouseLights {
  const fill = new AmbientLight(0xffffff, 1);
  placeFill(fill);
  const lamps = ['lampA', 'lampB'].map((name) => {
    const at = LAYOUT.find((p) => p.prop === name)!;
    const pool = lampLight(shadowSize);
    // Where the lamp will hold it: over its foot, at the height of the bulb.
    pool.position.set(at.x, 1.5, at.z);
    pool.target.position.set(at.x, 0, at.z);
    return pool;
  });
  const porch = new PointLight(0xffc27a, 0, 7, 2);
  const hall = new PointLight(0xffc98a, 0, 9, 2);
  const moon = new DirectionalLight(0x9fb4ff, 0);
  moon.position.set(-7, 11, 16);
  moon.target.position.set(0, 2, 4);
  // These three cast shadows only while the house's light is baked (render/lightmap.ts): in play,
  // what they light of the house is read from the bake, and the guests go without their shadows.
  moon.shadow.mapSize.set(2048, 2048);
  Object.assign(moon.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14, near: 1, far: 50 });
  moon.shadow.bias = -0.0005;
  for (const lantern of [porch, hall]) {
    lantern.shadow.mapSize.set(1024, 1024);
    lantern.shadow.camera.near = 0.05;
    lantern.shadow.bias = -0.002;
  }
  scene.add(fill, porch, hall, moon, moon.target);
  for (const pool of lamps) scene.add(pool, pool.target);
  return {
    fill, lamps, porch, moon, hall,
    castShadows() { for (const pool of lamps) if (pool.intensity > 0) pool.shadow.needsUpdate = true; },
  };
}
