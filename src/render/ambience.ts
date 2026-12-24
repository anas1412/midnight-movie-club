import { Color, type AmbientLight, type Light, type Node, type Scene } from 'three/webgpu';
import { color, float, Fn, max, mix, normalWorld, pmremTexture, positionWorld, smoothstep, uniform, vec3 } from 'three/tsl';
import { UP, WELL } from '../world/layout';

/**
 * Which light falls where. The house holds three places, each with a light of its own: the street
 * under the moon, the hall under its lantern, and the cinema, whose lamps go down for a show. A point
 * is lit by the place it is in, worked out from where the point is and from nothing else. It must never
 * go by the camera: it once went by how high the camera was, and looking up, which swings the camera
 * down behind the guest, lit a darkened cinema as brightly as the hall.
 */

/** The inside faces of the house: half its width, the front wall, and the cinema's ceiling. Metres. */
const HALF = 4.5, FRONT_WALL = 4, CEILING = UP + 3.1;
/** The hall's ceiling. The floor between it and the cinema is where one place's light turns into the other's. */
const HALL_CEILING = 3.1;

const { x, y, z } = positionWorld;

/** 0 inside the house, 1 outside it, turning within the thickness of its walls. */
const outside = smoothstep(0.03, 0.28, max(max(x.abs().sub(HALF), z.sub(FRONT_WALL)), y.sub(CEILING)));
const inside = outside.oneMinus();
/** 1 out of doors, 0 in the house: where the fog lies (world/street/weather.ts). */
export const outdoors = outside;
/** 1 in and just over the stairwell, falling to 0 half a metre from its edge. */
const well = smoothstep(-0.5, 0, x.sub(WELL.x0)).mul(smoothstep(-0.5, 0, z.sub(WELL.z0)));
/**
 * 0 in the hall, 1 in the cinema. Through the floor it turns at once; in the open stairwell the hall's
 * light reaches up and fades over the height of a guest, as light up a staircase does.
 */
const upstairs = mix(smoothstep(HALL_CEILING, UP, y), smoothstep(UP - 1.3, UP + 1.1, y), well);

/** How much of its light the cinema has now: 1 with the lamps up, less during a show. */
const house = uniform(1);
/** How far open the front door is, 0..1. */
const door = uniform(0);
/** Set every frame, before drawing. */
export const setAmbience = (now: { house: number; door: number }): void => { house.value = now.house; door.value = now.door; };

/** A light's colour times its strength as they are at each drawing, for a colour node of its own. */
const strength = (light: Light): Node<'vec3'> => {
  const own = uniform(new Color());
  own.onRenderUpdate(() => { own.value.copy(light.color).multiplyScalar(light.intensity); });
  return own as unknown as Node<'vec3'>;
};
/** Lets a light shine only where `where` is above 0. A spot takes what its beam is multiplied by; any other light, its whole colour. */
const shine = (light: Light, where: Node<'float'>): void => {
  const lit = light as Light & { colorNode?: unknown; isSpotLight?: boolean };
  lit.colorNode = lit.isSpotLight ? Fn(() => vec3(where)) : strength(light).mul(where);
};

/**
 * The soft light from all round, in each place its own: cool from the sky at night, warm from the
 * walls and ceiling indoors. `fill` is an ambient light, whose colour is worked out here.
 */
export function placeFill(fill: AmbientLight): void {
  const over = normalWorld.y.mul(0.5).add(0.5);
  const moon = mix(color(0x15130f), color(0x7c86a0), over).mul(0.24);
  const warm = mix(color(0x3a261a), color(0xffe2bd), over).mul(0.87);
  (fill as AmbientLight & { colorNode?: Node }).colorNode = strength(fill).mul(mix(warm.mul(mix(float(1), house, upstairs)), moon, vec3(outside)));
}

/**
 * Keeps the lamps that cast no shadow in play from shining through walls and floors on the guests (the
 * rooms themselves read their light from the bake). The hall's lantern lights the hall, its stairs
 * and, through the open door, the step; the porch's and the moon light the street and the doorway;
 * the cinema's lamps, which do cast shadows, only need keeping indoors.
 */
export function placeLights(at: { hall: Light; porch: Light; moon: Light; lamps: Light[]; spill: Light }): void {
  const step = door.mul(smoothstep(FRONT_WALL, FRONT_WALL + 2.5, z).oneMinus());
  const doorway = smoothstep(FRONT_WALL - 0.8, FRONT_WALL + 0.3, z);
  shine(at.hall, mix(upstairs.oneMinus(), step, outside));
  shine(at.porch, max(outside, door.mul(doorway)));
  shine(at.moon, max(outside, door.mul(doorway).mul(0.5)));
  for (const lamp of at.lamps) shine(lamp, inside);
  shine(at.spill, inside.mul(upstairs));
}

/** Takes the lamps' warmth out of what is reflected outdoors: there it stands for the night sky. */
const NIGHT = vec3(0.7, 1.15, 1.7);

/** The reflections and soft light of `scene.environment`, as strong as they are in each place. */
export function placeEnvironment(scene: Scene): void {
  const indoors = mix(float(0.3), house.mul(0.28).add(0.02), upstairs);
  scene.environmentNode = pmremTexture(scene.environment!).mul(mix(vec3(indoors), NIGHT.mul(0.14), vec3(outside))) as unknown as Node<'vec3'>;
  scene.environmentIntensity = 1;
}
