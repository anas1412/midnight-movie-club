import { MeshPhysicalNodeMaterial, MeshStandardNodeMaterial, type Node, type NodeBuilder } from 'three/webgpu';
import { diffuseColor } from 'three/tsl';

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
