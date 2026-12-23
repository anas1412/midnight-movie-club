import { MeshPhysicalNodeMaterial, MeshStandardNodeMaterial, type Node, type NodeBuilder } from 'three/webgpu';
import { context, diffuseColor, materialReference } from 'three/tsl';

/**
 * The property `name` of whichever material is being drawn. three writes a shader once for all materials
 * made of the very same nodes, and once more for each that has a node of its own, `uniform()` included,
 * though the text comes out the same: guests' clothes once took 180 where one does. So what differs from
 * one material to the next is kept on the material and read through this, by nodes they all share.
 */
export const own = <T extends 'float' | 'vec3' | 'color'>(name: string, type: T): Node<T> => materialReference(name, type) as unknown as Node<T>;
/** The texture in the property `name` of the material being drawn, looked up at `at`. */
export const ownTexture = (name: string, at: Node<'vec2'>): Node<'vec4'> => context(materialReference(name, 'texture') as unknown as Node, { getUV: () => at }) as unknown as Node<'vec4'>;

// Opaque materials whose pattern is given as `tintNode`, multiplied into their colour, rather than
// as `colorNode`. three works a `colorNode` out again in every pass that draws only depth, for the
// alpha it might hold, so each pattern had shadow and occlusion shaders of its own, some of the
// slowest to build, all drawing the same solid shape. With no `colorNode` they share one.
// (A property ending in "Node" is part of the material's cache key: NodeMaterial.customProgramCacheKey.)

const tint = (node: Node<'vec3'> | null): void => { if (node) diffuseColor.rgb.mulAssign(node); };

export class TintedStandardMaterial extends MeshStandardNodeMaterial {
  tintNode: Node<'vec3'> | null = null;
  override setupDiffuseColor(builder: NodeBuilder): void {
    super.setupDiffuseColor(builder);
    tint(this.tintNode);
  }
}

export class TintedPhysicalMaterial extends MeshPhysicalNodeMaterial {
  tintNode: Node<'vec3'> | null = null;
  override setupDiffuseColor(builder: NodeBuilder): void {
    super.setupDiffuseColor(builder);
    tint(this.tintNode);
  }
}
