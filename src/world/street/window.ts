import { MeshBasicNodeMaterial, type Texture } from 'three/webgpu';
import { cameraPosition, clamp, max, min, normalize, positionWorld, texture, vec2, vec3, vec4 } from 'three/tsl';
import type { View } from '../../render/photograph';
import { CINEMA_WINDOW } from '../layout';
import { GROUND } from './weather';

const EYE = { x: -5.5, y: CINEMA_WINDOW.y, z: CINEMA_WINDOW.z };
const SIDE = 2, DOWN = 1.9, UPWARD = 0.75, FINE = 640;
const FRONTS = -20.3;

export const STREET_VIEW: View = { eye: EYE, toward: { x: -1, y: 0, z: 0 }, side: SIDE, down: DOWN, up: UPWARD, fine: FINE, far: 160 };

export function streetView(photo: Texture): MeshBasicNodeMaterial {
  const m = new MeshBasicNodeMaterial({ fog: false });
  const way = normalize(positionWorld.sub(cameraPosition));
  const across = positionWorld.x.sub(FRONTS).div(max(way.x.negate(), 0.02));
  const down = positionWorld.y.sub(GROUND).div(max(way.y.negate(), 0.0001));
  const seen = positionWorld.add(way.mul(min(across, down))).sub(vec3(EYE.x, EYE.y, EYE.z));
  const depth = max(seen.x.negate(), 0.05);
  const at = vec2(seen.z.negate().div(depth).add(SIDE).div(SIDE * 2), seen.y.div(depth).add(DOWN).div(DOWN + UPWARD));
  const v = texture(photo, clamp(at, 0.001, 0.999)).rgb;
  m.colorNode = vec4(v.div(max(v.oneMinus(), 0.02)), 1);
  return m;
}
