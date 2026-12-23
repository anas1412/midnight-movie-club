import { type BufferGeometry } from 'three';
import { MeshoptSimplifier } from 'three/addons/libs/meshopt_simplifier.module.js';

/** The simplifier is a small WebAssembly program: wait for this before the first lighter(). */
export const lighterReady: Promise<void> = MeshoptSimplifier.ready;

/** How far a lighter surface may lie from the full one, in metres. From FAR metres away (character.ts) it is under a pixel. */
const OFF = 0.0015;

/**
 * What the simplifier has to keep besides the shape, and what a difference of one is worth in metres:
 * a colour's edge, how long the fur is, where the weave lies (already in metres along the cloth), the seams, the shading in a fold.
 */
const KEEP: Record<string, number[]> = { normal: [0.004, 0.004, 0.004], color: [0.01, 0.01, 0.01], fur: [0.01], uv: [0.6, 0.6], sew: [0.2, 0.2, 0.01] };
/**
 * What a whole bone's pull is worth, in metres. Cloth needs the most: a seated guest's trousers fold sharply
 * at the hip and knee, and with less the light ones came 2 cm away from the full ones there (tests/merge.test.ts).
 */
const PULL = { cloth: 2.4, body: 0.6 };

/** A direction of its own for each bone, so that a blend of bones is a blend of directions. */
const way = (bone: number): [number, number, number] => {
  const y = 1 - 2 * ((bone * 0.61803) % 1), r = Math.sqrt(1 - y * y), a = bone * 2.39996;
  return [r * Math.cos(a), y, r * Math.sin(a)];
};

/**
 * Fewer triangles over the same points, for a guest across the room: the full ones there are smaller
 * than a pixel, and each costs the graphics card as much as a big one. The points
 * round a joint are kept close, though the limb is straight as built: it has to bend.
 */
export function lighter(g: BufferGeometry): Uint32Array {
  const position = g.getAttribute('position'), si = g.getAttribute('skinIndex'), sw = g.getAttribute('skinWeight'), count = position.count;
  const pull = g.getAttribute('fur') ? PULL.body : PULL.cloth;
  const names = Object.keys(KEEP).filter((n) => g.getAttribute(n)), weights = [...names.flatMap((n) => KEEP[n]), pull, pull, pull];
  const values = new Float32Array(count * weights.length);
  for (let i = 0, o = 0; i < count; i++) {
    for (const n of names) { const a = g.getAttribute(n); for (let k = 0; k < KEEP[n].length; k++) values[o++] = a.getComponent(i, k); }
    for (let k = 0; k < 4; k++) { const w = sw.getComponent(i, k); if (w) way(si.getComponent(i, k)).forEach((v, j) => { values[o + j] += v * w; }); }
    o += 3;
  }
  return MeshoptSimplifier.simplifyWithAttributes(new Uint32Array(g.index!.array), new Float32Array(position.array), 3, values, weights.length, weights, null, 0, OFF, ['ErrorAbsolute'])[0];
}
