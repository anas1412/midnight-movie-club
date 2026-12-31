import { RenderPipeline, RenderTarget, Vector2, type Node, type RTTNode, type PassNode, type PerspectiveCamera, type Scene, type WebGPURenderer } from 'three/webgpu';
import { dot, float, Fn, min, mix, pass, renderOutput, rtt, screenSize, screenUV, smoothstep, uniform, vec2, vec3, vec4 } from 'three/tsl';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import type BloomNode from 'three/addons/tsl/display/BloomNode.js';
import { smaa } from 'three/addons/tsl/display/SMAANode.js';
import type { SMAANode } from 'three/addons/tsl/display/SMAANode.js';
import type { Quality } from './quality';
import { screenIn, windowIn } from './window';

const size = new Vector2();

export class Post {
  private wings: RenderTarget | null = null;
  readonly pipeline: RenderPipeline;
  private bloom: BloomNode | null = null;
  private glowStrength = 0.32;
  private scenePass: PassNode;
  private finished: RTTNode | null = null;
  private smooth: SMAANode | null = null;
  private readonly amount = uniform(1);
  private readonly fade = uniform(1);

  constructor(private renderer: WebGPURenderer, scene: Scene, camera: PerspectiveCamera, quality: Quality) {
    this.pipeline = new RenderPipeline(renderer);
    const scenePass = pass(scene, camera, { samples: 0 });
    this.scenePass = scenePass;
    const lit = scenePass.getTextureNode('output');
    const window = windowIn(lit);
    const screen = screenIn(lit);
    const clear = float(1).sub(screen);
    let colour: Node<'vec4'> = lit;
    if (quality.bloom) {
      this.bloom = bloom(vec4(lit.rgb.mul(clear), 1), this.glowStrength, 0.7, 1.0);
      colour = vec4(lit.rgb.add(this.bloom.rgb.mul(clear)), 1);
    }
    const graded = this.grade(colour, window);
    if (!quality.smaa) { this.pipeline.outputNode = graded; return; }
    this.pipeline.outputColorTransform = false;
    const finished = this.finished = rtt(renderOutput(graded)), smooth = this.smooth = smaa(finished);
    const near = (x: number, y: number): Node<'float'> => screenIn(lit.sample(screenUV.add(vec2(x, y).div(screenSize))));
    const film = min(screen, min(min(near(1, 0), near(-1, 0)), min(near(0, 1), near(0, -1))));
    this.pipeline.outputNode = mix(smooth.getTextureNode().sample(screenUV), finished.sample(screenUV), film);
  }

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
      const solid = float(1).sub(window);
      return vec4(col.mul(fade).mul(solid), float(1).sub(float(1).sub(solid).mul(fade)));
    })();
  }

  compileAsync(renderer: WebGPURenderer): Promise<void> {
    const target = renderer.getRenderTarget(), mrt = renderer.getMRT(), { contextNode } = renderer;
    const compiled = this.scenePass.compileAsync(renderer);
    renderer.setRenderTarget(target); renderer.setMRT(mrt); renderer.contextNode = contextNode;
    return compiled;
  }

  dispose(): void {
    this.pipeline.dispose();
    this.scenePass.dispose();
    this.bloom?.dispose();
    this.finished?.dispose();
    this.smooth?.dispose();
  }

  setGlow(on: boolean): void {
    if (this.bloom) this.bloom.strength.value = on ? this.glowStrength : 0;
  }

  render(amount: number, fade: number): void {
    this.amount.value = amount;
    this.fade.value = fade;
    this.renderer.setRenderTarget(null); this.renderer.setMRT(null);
    this.pipeline.render();
  }

  rehearse(): void {
    const { width, height } = this.renderer.getDrawingBufferSize(size);
    this.wings ??= new RenderTarget(width, height, { depthBuffer: false });
    this.wings.setSize(width, height);
    this.amount.value = this.fade.value = 1;
    this.renderer.setRenderTarget(this.wings); this.renderer.setMRT(null);
    this.pipeline.render();
    this.renderer.setRenderTarget(null);
    (this.renderer as unknown as { _nodes: { nodeFrame: { update(): void } } })._nodes.nodeFrame.update();
  }

  endRehearsals(): void {
    this.wings?.dispose();
    this.wings = null;
  }
}
