import { Color, type AmbientLight, type Light, type Node, type Scene } from 'three/webgpu';
import { color, float, Fn, max, mix, normalWorld, pmremTexture, positionWorld, smoothstep, uniform, vec3 } from 'three/tsl';
import { HALL, UP, WELL } from '../world/layout';

const HALF = 4.5, FRONT_WALL = 4, CEILING = UP + 3.1;
const HALL_CEILING = 3.1;

const { x, y, z } = positionWorld;

const outside = smoothstep(0.03, 0.28, max(max(x.abs().sub(HALF), z.sub(FRONT_WALL)), y.sub(CEILING)));
const inside = outside.oneMinus();
export const outdoors = outside;
const well = smoothstep(-0.5, 0, x.sub(WELL.x0)).mul(smoothstep(-0.5, 0, z.sub(WELL.z0)));
const upstairs = mix(smoothstep(HALL_CEILING, UP, y), smoothstep(UP - 1.3, UP + 1.1, y), well);

const nook = smoothstep(HALL.x0 - 0.16, HALL.x0 - 0.02, x).oneMinus().mul(smoothstep(-0.8, 0.6, z));

const house = uniform(1);
const door = uniform(0);
const shop = uniform(0);
export const setAmbience = (now: { house: number; door: number; shop: number }): void => { house.value = now.house; door.value = now.door; shop.value = now.shop; };

const strength = (light: Light): Node<'vec3'> => {
  const own = uniform(new Color());
  own.onRenderUpdate(() => { own.value.copy(light.color).multiplyScalar(light.intensity); });
  return own as unknown as Node<'vec3'>;
};
const shine = (light: Light, where: Node<'float'>): void => {
  const lit = light as Light & { colorNode?: unknown; isSpotLight?: boolean };
  lit.colorNode = lit.isSpotLight ? Fn(() => vec3(where)) : strength(light).mul(where);
};

export function placeFill(fill: AmbientLight): void {
  const over = normalWorld.y.mul(0.5).add(0.5);
  const moon = mix(color(0x15130f), color(0x7c86a0), over).mul(0.24);
  const warm = mix(color(0x3a261a), color(0xffe2bd), over).mul(0.87);
  (fill as AmbientLight & { colorNode?: Node }).colorNode = strength(fill).mul(mix(warm.mul(mix(float(1), house, upstairs)), moon, vec3(outside)));
}

export function placeLights(at: { hall: Light; porch: Light; moon: Light; lamps: Light[]; spill: Light }): void {
  const step = door.mul(smoothstep(FRONT_WALL, FRONT_WALL + 2.5, z).oneMinus());
  const doorway = smoothstep(FRONT_WALL - 0.8, FRONT_WALL + 0.3, z);
  shine(at.hall, mix(upstairs.oneMinus(), step, outside));
  shine(at.porch, mix(max(outside, door.mul(doorway)), inside.mul(upstairs.oneMinus()).mul(nook), shop));
  shine(at.moon, max(outside, door.mul(doorway).mul(0.5)));
  for (const lamp of at.lamps) shine(lamp, inside);
  shine(at.spill, inside.mul(upstairs));
}

const NIGHT = vec3(0.7, 1.15, 1.7);

export function placeEnvironment(scene: Scene): void {
  const indoors = mix(float(0.3), house.mul(0.28).add(0.02), upstairs);
  scene.environmentNode = pmremTexture(scene.environment!).mul(mix(vec3(indoors), NIGHT.mul(0.14), vec3(outside))) as unknown as Node<'vec3'>;
  scene.environmentIntensity = 1;
}
