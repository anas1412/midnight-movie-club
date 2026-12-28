import { MeshPhysicalNodeMaterial, MeshStandardNodeMaterial, type Node, type NodeBuilder } from 'three/webgpu';
import { context, diffuseColor, materialReference } from 'three/tsl';

export const own = <T extends 'float' | 'vec3' | 'color'>(name: string, type: T): Node<T> => materialReference(name, type) as unknown as Node<T>;
export const ownTexture = (name: string, at: Node<'vec2'>): Node<'vec4'> => context(materialReference(name, 'texture') as unknown as Node, { getUV: () => at }) as unknown as Node<'vec4'>;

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
