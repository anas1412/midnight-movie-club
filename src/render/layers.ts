import type { Layers, Object3D } from 'three';

export const LAYER = { SOLID: 0, STAND_IN: 2, SIGHT: 3, REFLECTED: 4, OWN: 5 } as const;

export function seeShapes(layers: Layers): void {
  layers.enable(LAYER.STAND_IN);
}

export function reflectedOnly(object: Object3D, on: boolean): void {
  const [from, to] = on ? [LAYER.SOLID, LAYER.REFLECTED] : [LAYER.REFLECTED, LAYER.SOLID];
  object.traverse(({ layers }) => { if (layers.isEnabled(from)) { layers.disable(from); layers.enable(to); } });
}

export function markNoSolid(object: Object3D): void {
  object.userData.noSolid = true;
}
