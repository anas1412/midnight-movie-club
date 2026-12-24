import type { Layers, Object3D } from 'three';

/**
 * The camera layers the house is drawn in. Everything the room's camera draws is on SOLID, the
 * default layer. A guest's stand-in (characters/merge.ts), its whole solid shape in one mesh, is on
 * STAND_IN, which only the lamps' shadows see; the guest as drawn is on SOLID, so no view draws both.
 * The cinema's furniture has one there too (castAsOne in merge.ts).
 * REFLECTED is for the mirror alone: the player's own guest while the camera is at their eyes.
 * SIGHT holds the unseen dots of sightlines.ts, for the player's own camera alone.
 */
export const LAYER = { SOLID: 0, STAND_IN: 2, SIGHT: 3, REFLECTED: 4 } as const;

/** Lets a shadow camera see the guests' stand-ins too. */
export function seeShapes(layers: Layers): void {
  layers.enable(LAYER.STAND_IN);
}

/** Leaves what is drawn in `object` to the mirror, or gives it back to every view. Its shadow stays either way. */
export function reflectedOnly(object: Object3D, on: boolean): void {
  const [from, to] = on ? [LAYER.SOLID, LAYER.REFLECTED] : [LAYER.REFLECTED, LAYER.SOLID];
  object.traverse(({ layers }) => { if (layers.isEnabled(from)) { layers.disable(from); layers.enable(to); } });
}

/** Marks an object that is not part of any solid shape: left unmerged and unbaked, and left out of a guest's stand-in. */
export function markNoSolid(object: Object3D): void {
  object.userData.noSolid = true;
}
