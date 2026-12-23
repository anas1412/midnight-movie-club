// three ships this file of meshoptimizer's, and its types leave it out.
declare module 'three/addons/libs/meshopt_simplifier.module.js' {
  export const MeshoptSimplifier: {
    ready: Promise<void>;
    simplifyWithAttributes(indices: Uint32Array, positions: Float32Array, positionStride: number, attributes: Float32Array, attributeStride: number, weights: number[], lock: Uint8Array | null, targetCount: number, targetError: number, flags?: string[]): [Uint32Array, number];
  };
}
