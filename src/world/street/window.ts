import { HalfFloatType, MeshBasicNodeMaterial, PerspectiveCamera, RenderTarget, RGBAFormat, WebGPUCoordinateSystem, type Scene, type Texture, type WebGPURenderer } from 'three/webgpu';
import { cameraPosition, clamp, max, min, normalize, positionWorld, texture, vec2, vec3, vec4 } from 'three/tsl';
import { CINEMA_WINDOW } from '../layout';
import { GROUND } from './weather';

/**
 * What the cinema's window looks out on: the street itself, photographed once from where the window is,
 * when the light is baked, and shipped as a picture (public/lightmaps/window.webp). In play the pane
 * lays the picture back over the road and the fronts of the houses opposite, where it was taken from,
 * and looks at it from wherever the guest stands: near things pass far ones as you walk by the window,
 * at the price of one look into a picture.
 */

/** Where the picture is taken from: just outside the glass, looking square across the side street (-x). */
const EYE = { x: -5.5, y: CINEMA_WINDOW.y, z: CINEMA_WINDOW.z };
/** How far the picture reaches to each side, down and up, as slopes from straight ahead; and its pixels per 1 of slope. */
const SIDE = 2, DOWN = 1.9, UPWARD = 0.75, FINE = 640;
/** The house fronts over the side street (exterior.ts). */
const FRONTS = -20.3;

/** Photographs the street, as light squeezed into 0..1 by c / (1 + c), so that a lamp keeps its brightness. For the bake only. */
export async function photographStreet(renderer: WebGPURenderer, scene: Scene): Promise<Blob> {
  const width = SIDE * 2 * FINE, full = DOWN * 2 * FINE, height = Math.round((DOWN + UPWARD) * FINE);
  const camera = new PerspectiveCamera((2 * Math.atan(DOWN) * 180) / Math.PI, SIDE / DOWN, 0.05, 160);
  camera.setViewOffset(width, full, 0, full - height, width, height);
  camera.position.set(EYE.x, EYE.y, EYE.z);
  camera.lookAt(EYE.x - 1, EYE.y, EYE.z);
  camera.updateMatrixWorld();
  const target = new RenderTarget(width, height, { type: HalfFloatType, format: RGBAFormat, samples: 4 });
  renderer.setRenderTarget(target);
  // Twice: the first drawing builds the pipelines.
  renderer.render(scene, camera);
  renderer.render(scene, camera);
  renderer.setRenderTarget(null);
  const px = await renderer.readRenderTargetPixelsAsync(target, 0, 0, width, height) as Uint16Array;
  target.dispose();
  const { DataUtils } = await import('three');
  const canvas = new OffscreenCanvas(width, height), g = canvas.getContext('2d')!, out = g.createImageData(width, height);
  const stride = px.length / height, topFirst = renderer.coordinateSystem === WebGPUCoordinateSystem;
  for (let y = 0; y < height; y++) {
    const row = (topFirst ? y : height - 1 - y) * stride;
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      for (let c = 0; c < 3; c++) {
        const light = Math.max(0, DataUtils.fromHalfFloat(px[row + x * 4 + c])), v = light / (1 + light);
        const s = v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055;
        // A little noise, so the fog's slow shades do not come out in steps.
        out.data[i + c] = s * 255 + Math.random();
      }
      out.data[i + 3] = 255;
    }
  }
  g.putImageData(out, 0, 0);
  return canvas.convertToBlob({ type: 'image/webp', quality: 0.92 });
}

/** The window's glass, with the photographed street behind it. */
export function streetView(photo: Texture): MeshBasicNodeMaterial {
  const m = new MeshBasicNodeMaterial({ fog: false });
  const way = normalize(positionWorld.sub(cameraPosition));
  // Where this line of sight lands: on the fronts opposite, or on the ground before it gets there.
  const across = positionWorld.x.sub(FRONTS).div(max(way.x.negate(), 0.02));
  const down = positionWorld.y.sub(GROUND).div(max(way.y.negate(), 0.0001));
  const seen = positionWorld.add(way.mul(min(across, down))).sub(vec3(EYE.x, EYE.y, EYE.z));
  const depth = max(seen.x.negate(), 0.05);
  const at = vec2(seen.z.negate().div(depth).add(SIDE).div(SIDE * 2), seen.y.div(depth).add(DOWN).div(DOWN + UPWARD));
  const v = texture(photo, clamp(at, 0.001, 0.999)).rgb;
  m.colorNode = vec4(v.div(max(v.oneMinus(), 0.02)), 1);
  return m;
}
