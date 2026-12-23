import type { Layers, Object3D } from 'three';

/**
 * The camera layers the house is drawn in. Solid surfaces are on SOLID, the only layer the
 * ambient occlusion's pre-pass sees (render/post.ts); things with no surface of their own (light
 * beams, dust, fur, the sky dome) are on SURFACELESS only. Every camera that draws the house sees
 * both (seeAll): the player's, and the mirror's reflection. A guest's stand-in (characters/merge.ts),
 * its whole solid shape in one mesh, is on STAND_IN, which only the pre-pass and the lamps' shadows see;
 * the guest as drawn is on SURFACELESS, so no pass draws both.
 */
export const LAYER = { SOLID: 0, SURFACELESS: 1, STAND_IN: 2 } as const;

/** Lets a pass that draws only shapes (the occlusion's, a shadow's) see the house's and the guests'. */
export function seeShapes(layers: Layers): void {
  layers.enable(LAYER.SOLID);
  layers.enable(LAYER.STAND_IN);
}

/** Keeps `object` out of the ambient occlusion: it darkens nothing behind it. */
export function skipOcclusion(object: Object3D): void {
  object.userData.noAO = true;
  object.layers.set(LAYER.SURFACELESS);
}

/** Lets a camera draw every layer of the house. */
export function seeAll(camera: { layers: Object3D['layers'] }): void {
  camera.layers.enable(LAYER.SOLID);
  camera.layers.enable(LAYER.SURFACELESS);
}
