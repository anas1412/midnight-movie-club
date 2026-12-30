import { Group, MeshBasicNodeMaterial, SphereGeometry, TorusGeometry, type Texture } from 'three/webgpu';
import { abs, cameraPosition, clamp, color, max, min, normalize, normalWorld, positionWorld, reflect, texture, vec2, vec3, vec4 } from 'three/tsl';
import { add } from '../../render/geometry';
import type { Materials } from '../../render/materials/library';
import type { View } from '../../render/photograph';
import { GROUND_FLOOR, HALL, PARTITION } from '../layout';

const EYE = { x: 0.9, y: 1.6, z: GROUND_FLOOR.z0 + 0.3 };
const SIDE = 2.2, DOWN = 1, UPWARD = 0.8;
const ACROSS = HALL.z0 - PARTITION;

export const PARLOUR_VIEW: View = { eye: EYE, toward: { x: 0, y: 0, z: 1 }, side: SIDE, down: DOWN, up: UPWARD, fine: 400, far: 20 };

export function reflection(photo: Texture): MeshBasicNodeMaterial {
  const m = new MeshBasicNodeMaterial({ fog: false });
  const way = reflect(normalize(positionWorld.sub(cameraPosition)), normalize(normalWorld));
  const wall = positionWorld.z.sub(ACROSS).negate().div(max(way.z, 0.02));
  const floor = positionWorld.y.div(max(way.y.negate(), 0.0001)), ceiling = positionWorld.y.sub(HALL.height).negate().div(max(way.y, 0.0001));
  const left = positionWorld.x.sub(GROUND_FLOOR.x0).div(max(way.x.negate(), 0.0001)), right = positionWorld.x.sub(GROUND_FLOOR.x1).negate().div(max(way.x, 0.0001));
  const seen = positionWorld.add(way.mul(min(min(wall, min(floor, ceiling)), min(left, right)))).sub(vec3(EYE.x, EYE.y, EYE.z));
  const depth = max(abs(seen.z), 0.05);
  const at = vec2(seen.x.negate().div(depth).add(SIDE).div(SIDE * 2), seen.y.div(depth).add(DOWN).div(DOWN + UPWARD));
  const v = texture(photo, clamp(at, 0.001, 0.999)).rgb;
  m.colorNode = vec4(v.div(max(v.oneMinus(), 0.02)).mul(color(0xd8cfc0)), 1);
  return m;
}

export function roundMirror(mats: Materials, glass: MeshBasicNodeMaterial): Group {
  const g = new Group(), CURVE = 0.62, REACH = 0.42;
  add(g, new SphereGeometry(CURVE, 40, 16, 0, Math.PI * 2, 0, REACH).rotateX(Math.PI / 2), glass, { z: 0.05 - CURVE * Math.cos(REACH), cast: false, receive: false });
  add(g, new TorusGeometry(0.285, 0.036, 14, 56), mats.brass, { z: 0.03 });
  for (let i = 0; i < 20; i++) { const a = (i / 20) * Math.PI * 2; add(g, new SphereGeometry(0.013, 10, 8), mats.brass, { x: Math.cos(a) * 0.335, y: Math.sin(a) * 0.335, z: 0.025, cast: false }); }
  return g;
}
