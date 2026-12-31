import { AmbientLight, DirectionalLight, PointLight, type Object3D, type SpotLight } from 'three';
import { placeFill } from '../render/ambience';
import { LAYOUT, UP } from './layout';
import { lampLight } from './props/lamp';

export interface HouseLights {
  fill: AmbientLight;
  lamps: SpotLight[];
  porch: PointLight;
  moon: DirectionalLight;
  hall: PointLight;
  castShadows(): void;
}

export function houseLights(scene: Object3D, shadowSize: number): HouseLights {
  const fill = new AmbientLight(0xffffff, 1);
  placeFill(fill);
  const lamps = ['lampA', 'lampB'].map((name) => {
    const at = LAYOUT.find((p) => p.prop === name)!;
    const pool = lampLight(shadowSize);
    pool.position.set(at.x, UP + 1.5, at.z);
    pool.target.position.set(at.x, UP, at.z);
    return pool;
  });
  const porch = new PointLight(0xffc27a, 0, 7, 2);
  const hall = new PointLight(0xffc98a, 0, 9, 2);
  const moon = new DirectionalLight(0x9fb4ff, 0);
  moon.position.set(-7, 11, 16);
  moon.target.position.set(0, 2, 4);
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
