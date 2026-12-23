import { Layers, MeshBasicNodeMaterial, RedFormat, RenderPipeline, UnsignedByteType, type Node, PerspectiveCamera, type PassNode, type RTTNode, type Scene, type TextureNode, type WebGPURenderer } from 'three/webgpu';
import { abs, builtinAOContext, dot, float, floor, Fn, int, Loop, max, mix, normalView, pass, perspectiveDepthToViewZ, reference, rtt, screenUV, smoothstep, textureSize, uniform, uv, vec2, vec3, vec4 } from 'three/tsl';
import { ao } from 'three/addons/tsl/display/GTAONode.js';
import type GTAONode from 'three/addons/tsl/display/GTAONode.js';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import type BloomNode from 'three/addons/tsl/display/BloomNode.js';
import { seeShapes } from './layers';
import type { Quality } from './quality';
import { windowIn } from './window';

/**
 * The post-processing chain, as three's WebGPU renderer runs it: a node graph drawn by one
 * RenderPipeline. A pre-pass draws the room's solid surfaces (depth and normals, half size), the
 * ambient occlusion is worked out from it, and the scene pass then darkens only its indirect light
 * by it (builtinAOContext), as occlusion does in the world. Bloom, then the film grade, then tone
 * mapping and colour space, which the pipeline does last.
 */
export class Post {
  readonly pipeline: RenderPipeline;
  private bloom: BloomNode | null = null;
  private glowStrength = 0.32;
  private scenePass: PassNode;
  private prePass: PassNode | null = null;
  private occlusion: GTAONode | null = null;
  private smoothed: RTTNode | null = null;
  private normals: MeshBasicNodeMaterial | null = null;
  private occlusionCamera: PerspectiveCamera | null = null;
  private readonly scene: Scene;
  private readonly amount = uniform(1);
  private readonly fade = uniform(1);

  constructor(renderer: WebGPURenderer, scene: Scene, private readonly camera: PerspectiveCamera, quality: Quality) {
    this.scene = scene;
    this.pipeline = new RenderPipeline(renderer);
    // Only the scene itself is anti-aliased; every effect after it is one plain full-screen draw.
    const scenePass = pass(scene, camera, { samples: quality.msaa });
    this.scenePass = scenePass;
    if (quality.ambientOcclusion) {
      // Solid surfaces only: light beams, dust, fur and the sky have no surface and must not darken
      // what is behind them (render/layers.ts). Half size: occlusion is soft, and costs a quarter.
      const solid = new Layers();
      solid.disableAll();
      seeShapes(solid);
      // The pre-pass has a camera of its own, kept on the player's every frame. The occlusion is
      // first asked for by a material inside the scene pass, so the pre-pass runs nested in that
      // pass: with the same camera it would share (and empty) the list the pass is drawing from,
      // and its layer mask would be set on the camera the pass is drawing with.
      const view = new PerspectiveCamera().copy(camera, false);
      this.occlusionCamera = view;
      const prePass = pass(scene, view, { samples: 0 });
      prePass.setLayers(solid);
      prePass.transparent = false;
      prePass.setResolutionScale(0.5);
      // Every surface is drawn with one material that writes its view-space normal, so the pass
      // needs one shader (and its skinned and instanced variants), not a second one per material.
      const normals = new MeshBasicNodeMaterial();
      normals.fragmentNode = vec4(normalView, 1);
      prePass.overrideMaterial = normals;
      this.normals = normals;
      const occlusion = ao(prePass.getTextureNode('depth'), prePass.getTextureNode(), view);
      occlusion.radius.value = 0.42;
      occlusion.distanceExponent.value = 1.6;
      occlusion.thickness.value = 1.2;
      occlusion.scale.value = 1.25;
      occlusion.samples.value = 8;
      const smoothed = smooth(occlusion.getTextureNode(), prePass.getTextureNode('depth'), view);
      scenePass.contextNode = builtinAOContext(smoothed.sample(screenUV).r);
      this.smoothed = smoothed;
      this.prePass = prePass;
      this.occlusion = occlusion;
    }
    const lit = scenePass.getTextureNode('output');
    // Where the scene leaves a window onto the film playing behind the canvas: the television's tube.
    const window = windowIn(lit);
    let colour: Node<'vec4'> = lit;
    if (quality.bloom) {
      this.bloom = bloom(lit, this.glowStrength, 0.7, 1.0);
      // Glow is added to the colour only. Left as it comes, it would also fill in the window
      // the television's picture is seen through.
      colour = vec4(lit.rgb.add(this.bloom.rgb), 1);
    }
    this.pipeline.outputNode = this.grade(colour, window);
  }

  /** The film grade: warm highlights, cool shadows and a vignette, as old print stock. No grain: it crawled over everything. */
  private grade(source: Node<'vec4'>, window: Node<'float'>): Node<'vec4'> {
    const { amount, fade } = this;
    return Fn(() => {
      const src = source.toVar();
      const col = src.rgb.toVar();
      const c = screenUV.sub(0.5);
      const r2 = dot(c, c);
      const l = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col.assign(mix(col, col.mul(vec3(1.06, 1.0, 0.9)), smoothstep(0.1, 0.9, l).mul(0.6).mul(amount)));
      col.assign(mix(col, col.mul(vec3(0.94, 0.98, 1.06)), float(1).sub(smoothstep(0.0, 0.25, l)).mul(0.5).mul(amount)));
      col.mulAssign(float(1).sub(smoothstep(0.18, 0.8, r2).mul(0.42).mul(amount)));
      // Where the scene left a window (the television's screen) nothing is drawn.
      const solid = float(1).sub(window);
      return vec4(col.mul(fade).mul(solid), float(1).sub(float(1).sub(solid).mul(fade)));
    })();
  }

  /**
   * Builds the shaders and pipelines of everything in the scene for each pass that draws it, as
   * those passes will draw it (their buffers, edge smoothing and occlusion), in the background.
   * One pass at a time: the renderer prepares one compile at a time.
   */
  async compileAsync(renderer: WebGPURenderer): Promise<void> {
    this.followCamera();
    if (this.prePass && this.occlusionCamera && this.normals) {
      // three's PassNode.compileAsync leaves out what the pass draws with (PassNode.updateBefore):
      // its one material, its layers, no see-through surfaces. Without them it builds every
      // material's shader for nothing, and the normals' own are built mid-frame instead.
      const view = this.occlusionCamera, scene = this.scene;
      const override = scene.overrideMaterial, mask = view.layers.mask, transparent = renderer.transparent;
      scene.overrideMaterial = this.normals;
      view.layers.disableAll();
      seeShapes(view.layers);
      renderer.transparent = false;
      try {
        await this.prePass.compileAsync(renderer);
      } finally {
        scene.overrideMaterial = override;
        view.layers.mask = mask;
        renderer.transparent = transparent;
      }
    }
    // The scene pass asks for the occlusion's picture, and three's compile runs what makes it
    // (GTAONode.updateBefore): a real draw of the scene through the occlusion's quad, mid-compile,
    // building shaders on the spot for a picture nobody sees. The compile needs only its shader.
    if (this.occlusion) this.occlusion.updateBeforeType = 'none';
    if (this.smoothed) this.smoothed.updateBeforeType = 'none';
    try {
      await this.scenePass.compileAsync(renderer);
    } finally {
      if (this.occlusion) this.occlusion.updateBeforeType = 'frame';
      if (this.smoothed) this.smoothed.updateBeforeType = 'frame';
    }
  }

  /** Puts the occlusion's camera where the player's is, with the same lens. */
  private followCamera(): void {
    if (!this.occlusionCamera) return;
    this.camera.updateMatrixWorld();
    this.occlusionCamera.copy(this.camera, false);
  }

  /** Frees every buffer and shader the chain holds. */
  dispose(): void {
    this.pipeline.dispose();
    this.scenePass.dispose();
    this.prePass?.dispose();
    this.occlusion?.dispose();
    this.smoothed?.renderTarget?.dispose();
    this.normals?.dispose();
    this.bloom?.dispose();
  }

  /** Glow belongs to the room's lamps, not to a film being watched full-window. */
  setGlow(on: boolean): void {
    if (this.bloom) this.bloom.strength.value = on ? this.glowStrength : 0;
  }

  /** `amount` scales vignette and grade: 1 in the room, less while watching the film. */
  render(amount: number, fade: number): void {
    this.amount.value = amount;
    this.fade.value = fade;
    this.followCamera();
    this.pipeline.render();
  }
}

/**
 * The occlusion, smoothed. It is worked out from a few rays a pixel, turned a different way in each
 * pixel of a 5 by 5 tile (three's GTAONode): left as it comes, the tile shows as a weave over
 * everything, crawling as the camera moves. The mean over one tile takes it out. Texels at another
 * depth are left out of it, so a corner's shade does not spill onto what stands in front of it.
 */
function smooth(shade: TextureNode, depth: TextureNode, camera: PerspectiveCamera): RTTNode {
  const near = reference('near', 'float', camera), far = reference('far', 'float', camera);
  const away = (at: Node<'vec2'>): Node<'float'> => perspectiveDepthToViewZ(depth.sample(at).r, near, far).negate();
  const mean = Fn(() => {
    const at = uv(), texel = vec2(1).div(vec2(textureSize(shade, int(0)) as unknown as Node<'ivec2'>)), here = away(at).toVar();
    const sum = float(0).toVar(), weight = float(0).toVar();
    Loop({ start: int(0), end: int(25), type: 'int', condition: '<' }, ({ i }) => {
      const n = float(i as Node<'int'>), row = floor(n.div(5));
      const to = at.add(vec2(n.sub(row.mul(5)).sub(2), row.sub(2)).mul(texel)).toVar();
      const w = max(0.0001, float(1).sub(abs(away(to).sub(here)).div(here.mul(0.04)))).toVar();
      sum.addAssign(shade.sample(to).r.mul(w));
      weight.addAssign(w);
    });
    return vec4(sum.div(weight), 0, 0, 1);
  })();
  return rtt(mean, null, null, { resolutionScale: 0.5, format: RedFormat, type: UnsignedByteType, depthBuffer: false });
}
