import { MeshBasicNodeMaterial, QuadMesh, RenderTarget, type Node, type Texture, type WebGPURenderer } from 'three/webgpu';
import { sRGBTransferOETF, texture, vec4 } from 'three/tsl';

const ACROSS = 16, DOWN = 9;
const EVERY = 0.2;

export function meanColour(px: ArrayLike<number>): { r: number; g: number; b: number } {
  let r = 0, g = 0, b = 0;
  for (let i = 0; i < px.length; i += 4) { r += px[i]; g += px[i + 1]; b += px[i + 2]; }
  const n = (px.length / 4) * 255 || 1;
  return { r: r / n, g: g / n, b: b / n };
}

export class FilmColour {
  readonly value = { r: 1, g: 1, b: 1 };
  private next = 0;
  private reading = false;
  private source: { value: Texture } | null = null;
  private small = new RenderTarget(ACROSS, DOWN, { depthBuffer: false });
  private quad: QuadMesh | null = null;

  constructor(private renderer: WebGPURenderer) {}

  update(film: Texture, time: number): void {
    if (this.reading || time < this.next) return;
    this.next = time + EVERY;
    if (this.source) this.source.value = film;
    if (!this.quad) {
      const material = new MeshBasicNodeMaterial({ depthTest: false, depthWrite: false }), look = texture(film);
      material.fragmentNode = vec4(sRGBTransferOETF(look.rgb) as Node<'vec3'>, 1);
      this.source = look;
      this.quad = new QuadMesh(material);
    }
    const { renderer, small } = this, was = renderer.getRenderTarget(), mrt = renderer.getMRT();
    renderer.setMRT(null);
    renderer.setRenderTarget(small);
    this.quad.render(renderer);
    renderer.setRenderTarget(was);
    renderer.setMRT(mrt);
    this.reading = true;
    renderer.readRenderTargetPixelsAsync(small, 0, 0, ACROSS, DOWN)
      .then((px) => { Object.assign(this.value, meanColour(px)); })
      .catch(() => {})
      .finally(() => { this.reading = false; });
  }
}
