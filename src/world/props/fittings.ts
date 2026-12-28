import { BoxGeometry, CubicBezierCurve3, CylinderGeometry, Group, Object3D, SpotLight, TubeGeometry, Vector3 } from 'three';
import { MeshBasicNodeMaterial, MeshStandardNodeMaterial, type Node } from 'three/webgpu';
import { color } from 'three/tsl';
import { add, turned } from '../../render/geometry';
import type { Materials } from '../../render/materials/library';
import { PALETTE } from '../prop';
import { AMBER } from './lamp';

export interface Bulb {
  light: SpotLight;
  intensity: number;
}

export interface Fittings {
  bulbs: Bulb[];
  attachBulbs(): void;
}

const BULB = 6;
const PICTURE = 1.5;
const REACH = 6;
const CANDLES = 6;
const DROP = 0.9;

const opening = (radius: number, distance: number): number => Math.atan2(radius, distance);

export interface Hung { x: number; y: number; z: number; yaw: number; w: number; h: number }

export interface FittingPlaces {
  sconces: [x: number, z: number, yaw: number][];
  chandelier?: [x: number, z: number, ceiling: number];
  paintings: Hung[];
}

export function fittings(mats: Materials, parent: Group, places: FittingPlaces, level: Node<'float'>): Fittings {
  const brass = mats.brass;
  const shade = new MeshStandardNodeMaterial({ color: 0xe9cf9a, roughness: 0.9 });
  shade.emissiveNode = color(AMBER).mul(level.mul(0.5).add(0.1));
  const flame = new MeshBasicNodeMaterial();
  flame.colorNode = color(AMBER).mul(level.add(0.3).mul(1.3));
  const bulbs: Bulb[] = [];
  const hang: { light: SpotLight; parent: Object3D }[] = [];

  const spot = (g: Object3D, at: Vector3, dir: Vector3, angle: number, penumbra: number, intensity: number): void => {
    const light = new SpotLight(AMBER, 0, REACH, Math.min(angle, Math.PI / 2), penumbra, 2);
    light.position.copy(at);
    light.target.position.copy(at).add(dir);
    bulbs.push({ light, intensity });
    hang.push({ light, parent: g });
  };
  type Rim = { r: number; h: number };
  const shadedBulb = (g: Object3D, at: Vector3, top: Rim, bottom: Rim): void => {
    add(g, turned([[0, 0], [0.012, 0.01], [0.016, 0.03], [0.01, 0.05], [0, 0.06]], 10), flame, { x: at.x, y: at.y - 0.05, z: at.z, cast: false });
    spot(g, at, new Vector3(0, 1, 0), opening(top.r, top.h), 1, BULB);
    spot(g, at, new Vector3(0, -1, 0), opening(bottom.r, bottom.h), 0.5, BULB);
  };
  const group = (x: number, y: number, z: number, yaw = 0): Group => {
    const g = new Group();
    g.position.set(x, y, z);
    g.rotation.y = yaw;
    parent.add(g);
    return g;
  };

  for (const [x, z, yaw] of places.sconces) {
    const g = group(x, 2.05, z, yaw);
    add(g, turned([[0, 0], [0.06, 0], [0.065, 0.012], [0.05, 0.02], [0, 0.022]], 20), brass, { rx: Math.PI / 2, cast: false });
    add(g, new CylinderGeometry(0.008, 0.008, 0.2, 8), brass, { z: 0.1, y: -0.02, rx: Math.PI / 2 - 0.35, cast: false });
    add(g, new CylinderGeometry(0.018, 0.024, 0.06, 12), brass, { z: 0.19, y: 0.04, cast: false });
    add(g, new CylinderGeometry(0.065, 0.1, 0.13, 24, 1, true), shade, { z: 0.19, y: 0.13, cast: false });
    add(g, new CylinderGeometry(0.1, 0.1, 0.008, 24, 1, true), mats.velvet(PALETTE.oxblood), { z: 0.19, y: 0.066, cast: false });
    shadedBulb(g, new Vector3(0, 0.12, 0.19), { r: 0.065, h: 0.075 }, { r: 0.1, h: 0.055 });
  }

  if (places.chandelier) {
    const [x, z, ceiling] = places.chandelier;
    const c = group(x, ceiling, z);
    add(c, new CylinderGeometry(0.012, 0.012, DROP - 0.2, 8), brass, { y: -(DROP - 0.2) / 2, cast: false });
    add(c, turned([[0, 0], [0.05, 0.02], [0.11, 0.1], [0.13, 0.17], [0.08, 0.22], [0.03, 0.26], [0, 0.27]], 24), brass, { y: -DROP, cast: false });
    for (let i = 0; i < CANDLES; i++) {
      const a = (i / CANDLES) * Math.PI * 2;
      const cx = Math.cos(a), cz = Math.sin(a);
      const out = (r: number, y: number): Vector3 => new Vector3(cx * r, -DROP + y, cz * r);
      const arm = new CubicBezierCurve3(out(0.06, 0.06), out(0.2, 0.0), out(0.28, -0.07), out(0.28, 0.13));
      add(c, new TubeGeometry(arm, 24, 0.008, 8, false), brass, { cast: false });
      add(c, new CylinderGeometry(0.016, 0.02, 0.05, 10), brass, { x: cx * 0.28, y: -DROP + 0.145, z: cz * 0.28, cast: false });
      add(c, new CylinderGeometry(0.028, 0.012, 0.012, 14), brass, { x: cx * 0.28, y: -DROP + 0.118, z: cz * 0.28, cast: false });
      const at = new Vector3(cx * 0.28, -DROP + 0.22, cz * 0.28);
      add(c, new CylinderGeometry(0.035, 0.06, 0.085, 20, 1, true), shade, { x: at.x, y: at.y + 0.01, z: at.z, cast: false });
      shadedBulb(c, at, { r: 0.035, h: 0.0525 }, { r: 0.06, h: 0.0325 });
    }
  }

  for (const p of places.paintings) {
    const g = group(p.x, p.y, p.z, p.yaw);
    const top = p.h / 2, hood = Math.min(0.6, p.w * 0.7);
    add(g, turned([[0, 0], [0.03, 0], [0.032, 0.008], [0, 0.012]], 16), brass, { y: top + 0.075, rx: Math.PI / 2, cast: false });
    add(g, new CylinderGeometry(0.007, 0.007, 0.16, 8), brass, { y: top + 0.095, z: 0.075, rx: Math.PI / 2 - 0.25, cast: false });
    add(g, new CylinderGeometry(0.032, 0.032, hood, 18), brass, { y: top + 0.115, z: 0.15, rz: Math.PI / 2, cast: false });
    add(g, new BoxGeometry(hood - 0.02, 0.006, 0.026), flame, { y: top + 0.083, z: 0.15, cast: false });
    const at = new Vector3(0, top + 0.085, 0.15);
    spot(g, at, new Vector3(0, 0.012, 0).sub(at).normalize(), Math.PI * 0.475, 1, PICTURE);
  }

  return {
    bulbs,
    attachBulbs() {
      for (const { light, parent: g } of hang) g.add(light, light.target);
    },
  };
}
